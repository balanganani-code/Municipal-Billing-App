"""CoJ backend: supplied routes plus missing project workflows."""
import os,json,time,secrets,hashlib,base64
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, Request, Response, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import select, delete, text
from sqlalchemy.exc import IntegrityError
from jsonschema import Draft202012Validator, FormatChecker
from models import initialize,database,User,LoginSession,Record,LedgerEntry,now
from security import authenticate,require,STAFF,login,create_user,public_user,digest_token,hash_password,verify_password
from services import BillingService,record_data,money

@asynccontextmanager
async def lifespan(app):
    initialize();yield
app=FastAPI(title='CoJ Billing Application API',version='2.0',lifespan=lifespan)
app.add_middleware(CORSMiddleware,allow_origins=[x.strip() for x in os.getenv('CORS_ORIGINS','http://localhost:5173,http://127.0.0.1:5173').split(',') if x.strip()],allow_credentials=True,allow_methods=['GET','POST','PUT','PATCH','OPTIONS'],allow_headers=['Authorization','Content-Type','X-CoJ-Request','Idempotency-Key'])

@app.exception_handler(IntegrityError)
async def conflicts(request,exc):return __import__('starlette.responses',fromlist=['JSONResponse']).JSONResponse({'detail':'Duplicate or conflicting operation. Reload and try again.'},status_code=409)

@app.get('/health')
def health():return {'status':'ok','service':'coj-billing-application'}
@app.get('/health/database')
def database_health(db=Depends(database)):
    db.execute(text('SELECT 1'));return {'status':'ok','database':'connected','mode':'PostgreSQL' if not str(db.bind.url).startswith('sqlite') else 'Local SQLite'}

async def body(request):
    try:value=await request.json()
    except Exception:raise HTTPException(422,'Expected a JSON request body.')
    if not isinstance(value,dict):raise HTTPException(422,'Expected an object.')
    return value

@app.post('/api/auth/login')
async def sign_in(request:Request,response:Response,db=Depends(database)):
    p=await body(request)
    if not isinstance(p.get('username'),str) or not isinstance(p.get('password'),str) or len(p['password'])>128:raise HTTPException(422,'Enter a username and password.')
    token,user=login(db,p['username'],p['password'],request.client.host if request.client else 'unknown')
    response.set_cookie('coj_session',token,max_age=3600,httponly=True,secure=os.getenv('APP_ENV')=='production',samesite='lax',path='/')
    # Opaque token for non-browser clients; browser uses the HttpOnly cookie.
    return {'access_token':token,'token_type':'bearer','expires_in':3600,'user':public_user(user)}
@app.post('/api/auth/logout')
def sign_out(request:Request,response:Response,user=Depends(authenticate),db=Depends(database)):
    header=request.headers.get('Authorization','');token=header[7:] if header.lower().startswith('bearer ') else request.cookies.get('coj_session','')
    db.execute(delete(LoginSession).where(LoginSession.token_hash==digest_token(token)));db.commit();response.delete_cookie('coj_session',path='/');return {'message':'Signed out.'}
@app.post('/api/auth/register')
async def register(request:Request,db=Depends(database)):
    p=await body(request)
    user=create_user(db,str(p.get('username','')),str(p.get('password','')),profile={k:p[k] for k in ['email','first_name','last_name','cellphone_number'] if k in p})
    db.commit();return public_user(user)
@app.post('/api/auth/change-password')
async def change_password(request:Request,user=Depends(authenticate),db=Depends(database)):
    p=await body(request)
    if not verify_password(str(p.get('current_password','')),user.password_hash):raise HTTPException(401,'Incorrect current password.')
    try:user.password_hash=hash_password(str(p.get('new_password','')))
    except ValueError as e:raise HTTPException(422,str(e))
    db.execute(delete(LoginSession).where(LoginSession.user_id==user.id));db.commit();return {'message':'Password changed. Sign in again.'}

contract=json.loads((Path(__file__).parents[1]/'docs/AZURE-SUPPLIED-OPENAPI.json').read_text())
contract['components']['schemas']['UserCreate']['properties'].update({'username':{'type':'string','minLength':3},'password':{'type':'string','minLength':12,'maxLength':128},'role':{'type':'string','enum':['Citizen','Billing Clerk','Municipal Manager','System Administrator','Auditor']}})
contract['components']['schemas']['UserCreate']['required']=['username','password','role','email','first_name','last_name']
def schema_for(operation):
    schema=operation.get('requestBody',{}).get('content',{}).get('application/json',{}).get('schema')
    if schema and '$ref' in schema:schema=contract['components']['schemas'][schema['$ref'].split('/')[-1]]
    return schema

def supplied_handler(path,method,operation):
    async def endpoint(request:Request,user=Depends(authenticate),db=Depends(database)):
        admin=path.startswith('/api/admin');writing=method!='GET'
        if admin:require(user,STAFF if not writing else {'Billing Clerk','Municipal Manager','System Administrator'})
        if writing and user.role=='Auditor':raise HTTPException(403,'Auditor access is read-only.')
        p=await body(request) if schema_for(operation) else {}
        schema=schema_for(operation)
        if schema:
            errors=sorted(Draft202012Validator(schema,format_checker=FormatChecker()).iter_errors(p),key=lambda e:str(e.path))
            if errors:raise HTTPException(422,[{'field':list(e.path),'message':e.message} for e in errors])
            if schema.get('properties'):p={k:v for k,v in p.items() if k in schema['properties'] and v is not None}
        try:ids={k:int(v) if k!='service_type' else v for k,v in request.path_params.items()}
        except ValueError:raise HTTPException(422,'Use a numeric record identifier.')
        if any(isinstance(v,int) and v<=0 for v in ids.values()):raise HTTPException(422,'Record identifiers must be positive.')
        svc=BillingService(db,user);result=None
        if path=='/api/me':return public_user(user)
        if path=='/api/me/profile':
            if writing:user.profile={**user.profile,**p};svc.audit('Update profile',user.id);db.commit()
            return public_user(user)
        if path=='/api/me/summary':
            invoices=svc.list('invoice');return {'properties':len(svc.list('property')),'invoices':len(invoices),'balance':sum(svc.balance(svc.get('invoice',x['id'])) for x in invoices)/100,'open_queries':sum(x.get('status')!='Resolved' for x in svc.list('query'))}
        if path=='/api/auth/validate-registration':return {'eligible':False,'message':'New registration does not establish municipal ownership. Staff must link a verified property.'}
        if '/users' in path:
            require(user,{'System Administrator'})
            uid=ids.get('account_id')
            if not uid and method=='GET':return [public_user(x) for x in db.scalars(select(User).limit(200))]
            if method=='POST':
                target=create_user(db,p['username'],p['password'],p['role'],{k:v for k,v in p.items() if k not in {'username','password','role'}})
                svc.audit('Create identity',target.id);db.commit();return public_user(target)
            target=db.get(User,uid)
            if not target:raise HTTPException(404,'User not found.')
            if writing:target.profile={**target.profile,**p};svc.audit('Update user',target.id);db.commit()
            return public_user(target)
        kind='property' if '/properties' in path else 'invoice' if '/invoices' in path else 'payment' if '/payments' in path else 'query' if '/queries' in path else 'tariff' if '/tariffs' in path else 'reading' if '/readings' in path else None
        if '/valuations' in path:kind='valuation'
        elif '/readings' in path:kind='reading'
        elif '/invoices' in path and '/payments' not in path:kind='invoice'
        elif '/payments' in path:kind='payment'
        if not kind:raise HTTPException(501,'Operation requires an explicit backend implementation.')
        pid=ids.get('property_id');invoice_id=ids.get('invoice_id');rid=ids.get(kind+'_id') or ids.get('service_reading_id')
        if kind=='property':rid=pid
        if kind=='payment' and not ids.get('payment_id'):rid=None
        if pid:svc.get('property',pid,writing)
        if invoice_id:svc.get('invoice',invoice_id,writing)
        if method=='GET':
            if rid:
                row=svc.get(kind,rid);return svc.invoice(row) if kind=='invoice' else record_data(row)
            result=svc.list(kind,pid)
            if invoice_id:result=[x for x in result if x.get('invoice_id')==invoice_id]
            if ids.get('service_type'):result=[x for x in result if x.get('service_type')==ids['service_type']]
            if kind=='invoice':result=[svc.invoice(svc.get('invoice',x['id'])) for x in result]
            return result
        if method=='PUT':
            row=svc.get(kind,rid,True)
            if kind=='property' and 'account_owner' in p:
                if not db.get(User,p['account_owner']):raise HTTPException(422,'Owner does not exist.')
                related=db.scalars(select(Record).where(Record.property_id==row.id)).all()
                if related:raise HTTPException(409,'Property with existing financial records requires an audited ownership-transfer workflow.')
                row.owner_id=p['account_owner']
            if kind=='reading':
                if row.data.get('billed'):raise HTTPException(409,'This reading is already billed. Use an adjustment rather than rewriting history.')
                candidate={**row.data,**p};siblings=db.scalars(select(Record).where(Record.kind=='reading',Record.property_id==row.property_id).order_by(Record.id)).all()
                for other in siblings:
                    if other.id==row.id or other.data.get('service_type')!=candidate['service_type']:continue
                    if other.id<row.id and candidate['reading']<other.data['reading'] or other.id>row.id and candidate['reading']>other.data['reading']:raise HTTPException(422,'Correction must preserve monotonic readings.')
            result=record_data(svc.update(row,p))
        elif kind=='property':
            if not db.get(User,p['account_owner']):raise HTTPException(422,'Owner does not exist.')
            result=record_data(svc.create(kind,p,p['account_owner']))
        elif kind=='invoice':result=svc.generate_invoice(pid)
        elif kind=='payment':result=svc.payment(invoice_id,p['amount'],request.headers.get('Idempotency-Key'))
        elif kind=='reading':result=record_data(svc.reading(pid,p))
        elif kind=='query':
            owner=user.id;property_id=None
            if p.get('invoice_id'):
                inv=svc.get('invoice',p['invoice_id']);owner=inv.owner_id;property_id=inv.property_id
            result=record_data(svc.create(kind,{**p,'status':'Open'},owner,property_id))
        elif kind=='valuation':result=record_data(svc.create(kind,p,svc.get('property',pid).owner_id,pid))
        else:result=record_data(svc.create(kind,{**p,'current':True}))
        db.commit();return result
    endpoint.__name__=operation['operationId']
    return endpoint
for route,methods in contract['paths'].items():
    if route.startswith('/health'):continue
    for method,operation in methods.items():
        app.add_api_route(route,supplied_handler(route,method.upper(),operation),methods=[method.upper()],summary=operation['summary'])

@app.post('/api/admin/identities')
async def identity_create(request:Request,user=Depends(authenticate),db=Depends(database)):
    require(user,{'System Administrator'});p=await body(request)
    target=create_user(db,str(p.get('username','')),str(p.get('password','')),str(p.get('role','Citizen')),{k:p[k] for k in ['email','first_name','last_name','cellphone_number'] if k in p})
    BillingService(db,user).audit('Create identity',target.id);db.commit();return public_user(target)
@app.put('/api/admin/identities/{id}/role')
async def identity_role(id:int,request:Request,user=Depends(authenticate),db=Depends(database)):
    from security import ROLES
    require(user,{'System Administrator'});p=await body(request)
    if id==user.id:raise HTTPException(403,'Use another administrator to change your role.')
    target=db.get(User,id)
    if not target:raise HTTPException(404,'User not found.')
    if p.get('role') not in ROLES:raise HTTPException(422,'Invalid role.')
    target.role=p['role'];db.execute(delete(LoginSession).where(LoginSession.user_id==id));BillingService(db,user).audit('Change role',id);db.commit();return public_user(target)
@app.put('/api/admin/identities/{id}/enabled')
async def identity_enabled(id:int,request:Request,user=Depends(authenticate),db=Depends(database)):
    require(user,{'System Administrator'});p=await body(request)
    if id==user.id:raise HTTPException(403,'You cannot disable yourself.')
    target=db.get(User,id)
    if not target:raise HTTPException(404,'User not found.')
    if not isinstance(p.get('enabled'),bool):raise HTTPException(422,'enabled must be boolean.')
    target.enabled=int(p['enabled']);db.execute(delete(LoginSession).where(LoginSession.user_id==id));db.commit();return public_user(target)
@app.post('/api/me/properties/{id}/readings')
async def citizen_reading(id:int,request:Request,user=Depends(authenticate),db=Depends(database)):
    p=await body(request);schema=contract['components']['schemas']['ReadingCreate']
    if list(Draft202012Validator(schema).iter_errors(p)):raise HTTPException(422,'Invalid service type or reading.')
    result=record_data(BillingService(db,user).reading(id,p));db.commit();return result
@app.get('/api/me/properties/{id}/readings')
def citizen_readings(id:int,user=Depends(authenticate),db=Depends(database)):
    svc=BillingService(db,user);svc.get('property',id);return svc.list('reading',id)
@app.get('/api/queries/{id}/messages')
def messages(id:int,user=Depends(authenticate),db=Depends(database)):
    svc=BillingService(db,user);svc.get('query',id);return [x for x in svc.list('message') if x['query_id']==id and (user.role!='Citizen' or not x.get('internal'))]
@app.post('/api/queries/{id}/messages')
async def message_create(id:int,request:Request,user=Depends(authenticate),db=Depends(database)):
    p=await body(request);svc=BillingService(db,user);q=svc.get('query',id,True)
    internal=bool(p.get('internal',False))
    if internal:require(user,{'Billing Clerk','Municipal Manager','System Administrator'})
    if not str(p.get('message','')).strip():raise HTTPException(422,'Message required.')
    r=svc.create('message',{'query_id':id,'message':str(p['message'])[:10000],'internal':internal,'author':user.username},q.owner_id,q.property_id);db.commit();return record_data(r)
@app.post('/api/admin/payments/{id}/confirm')
async def payment_confirm(id:int,request:Request,user=Depends(authenticate),db=Depends(database)):
    p=await body(request)
    if not str(p.get('confirmation_reference','')).strip():raise HTTPException(422,'Verified external payment reference required.')
    result=BillingService(db,user).confirm_payment(id,p['confirmation_reference']);db.commit();return result
@app.get('/api/me/payments/{id}/receipt')
def receipt(id:int,user=Depends(authenticate),db=Depends(database)):
    r=BillingService(db,user).get('payment',id)
    if r.data['status']!='Confirmed':raise HTTPException(409,'Receipt available only for a confirmed payment.')
    return {'receipt':r.data['reference'],'amount':r.data['amount'],'confirmed_at':r.data['confirmed_at'],'invoice_id':r.data['invoice_id']}
@app.get('/api/me/invoices/{id}/statement')
def statement(id:int,user=Depends(authenticate),db=Depends(database)):
    svc=BillingService(db,user);r=svc.get('invoice',id);entries=db.scalars(select(LedgerEntry).where(LedgerEntry.invoice_id==id).order_by(LedgerEntry.id)).all()
    return {'invoice':svc.invoice(r),'ledger':[{'type':e.entry_type,'amount':e.amount_minor/100,'created_at':e.created} for e in entries]}

# Explicitly separate applications from approval and external disbursement.
def application_routes(kind):
    async def create(request:Request,user=Depends(authenticate),db=Depends(database)):
        p=await body(request)
        if not isinstance(p.get('property_id'),int) or not str(p.get('reason','')).strip():raise HTTPException(422,'Property identifier and reason required.')
        if kind in {'refund','adjustment'} and (not isinstance(p.get('invoice_id'),int) or 'amount' not in p):raise HTTPException(422,'Invoice identifier and amount required.')
        if kind=='adjustment':require(user,{'Billing Clerk','Municipal Manager','System Administrator'})
        if kind=='adjustment' and p.get('direction') not in {'Credit','Debit'}:raise HTTPException(422,'Select Credit or Debit.')
        r=BillingService(db,user).application(kind,p);db.commit();return record_data(r)
    def list_records(user=Depends(authenticate),db=Depends(database)):return BillingService(db,user).list(kind)
    async def decide(id:int,request:Request,user=Depends(authenticate),db=Depends(database)):
        p=await body(request)
        if p.get('status') not in {'Approved','Rejected'}:raise HTTPException(422,'Select Approved or Rejected.')
        r=BillingService(db,user).decision(kind,id,p);db.commit();return r
    prefix='/api/admin' if kind=='adjustment' else '/api/me'
    app.add_api_route(prefix+'/'+kind+'s',create,methods=['POST'],summary='Create '+kind)
    app.add_api_route(prefix+'/'+kind+'s',list_records,methods=['GET'],summary='List '+kind+'s')
    if kind!='adjustment':
        def admin_list(user=Depends(authenticate),db=Depends(database)):
            require(user,STAFF);return BillingService(db,user).list(kind)
        app.add_api_route('/api/admin/'+kind+'s',admin_list,methods=['GET'],summary='Review '+kind+'s')
    app.add_api_route('/api/admin/'+kind+'s/{id}/decision',decide,methods=['POST'],summary='Decide '+kind)
for kind in ['arrangement','rebate','refund','adjustment']:application_routes(kind)
@app.get('/api/me/notifications')
def notifications(user=Depends(authenticate),db=Depends(database)):return BillingService(db,user).list('notification')
@app.put('/api/me/notifications/{id}/read')
def notification_read(id:int,user=Depends(authenticate),db=Depends(database)):
    svc=BillingService(db,user);row=svc.get('notification',id,True)
    if row.owner_id!=user.id:raise HTTPException(404,'Notification not found.')
    svc.update(row,{'read':True});db.commit();return record_data(row)
@app.put('/api/me/notification-preferences')
async def preferences(request:Request,user=Depends(authenticate),db=Depends(database)):
    p=await body(request)
    if any(not isinstance(v,bool) for v in p.values()):raise HTTPException(422,'Preferences must be boolean.')
    user.profile={**user.profile,'notification_preferences':p};db.commit();return p
@app.get('/api/admin/audit')
def audit(user=Depends(authenticate),db=Depends(database)):
    require(user,STAFF);return BillingService(db,user).list('audit')
@app.get('/api/admin/reports')
def reports(user=Depends(authenticate),db=Depends(database)):
    require(user,{'Municipal Manager','System Administrator','Auditor'});svc=BillingService(db,user)
    return {'invoices':len(svc.list('invoice')),'payments':len(svc.list('payment')),'balance':sum(svc.balance(svc.get('invoice',x['id'])) for x in svc.list('invoice'))/100,'limit':200,'note':'Summary covers the most recent 200 records per resource.'}
@app.get('/api/admin/health')
def admin_health(user=Depends(authenticate)):
    require(user,{'System Administrator'});return {'database_configured':bool(os.getenv('DATABASE_URL')),'payment_gateway':'Not connected','email_sms':'Not connected','storage':'Database-backed project documents'}

@app.post('/api/documents')
async def upload(property_id:int=Form(...),file:UploadFile=File(...),user=Depends(authenticate),db=Depends(database)):
    svc=BillingService(db,user);prop=svc.get('property',property_id,True);data=await file.read(5*1024*1024+1)
    if len(data)>5*1024*1024:raise HTTPException(413,'Maximum upload size is 5 MB.')
    kind='application/pdf' if data.startswith(b'%PDF-') else 'image/png' if data.startswith(b'\x89PNG\r\n\x1a\n') else 'image/jpeg' if data.startswith(b'\xff\xd8\xff') else None
    if not kind:raise HTTPException(422,'Only PDF, PNG and JPEG evidence is accepted.')
    # Download as attachment only. Malware scanning is an external production requirement.
    row=svc.create('document',{'name':Path(file.filename or 'evidence').name[:100],'content_type':kind,'size':len(data),'content':base64.b64encode(data).decode()},prop.owner_id,prop.id);db.commit();result=record_data(row);result.pop('content');return result
@app.get('/api/documents')
def documents(user=Depends(authenticate),db=Depends(database)):
    records=BillingService(db,user).list('document')
    for x in records:x.pop('content',None)
    return records
@app.get('/api/documents/{id}/download')
def download(id:int,user=Depends(authenticate),db=Depends(database)):
    row=BillingService(db,user).get('document',id);return Response(base64.b64decode(row.data['content']),media_type='application/octet-stream',headers={'Content-Disposition':'attachment; filename="evidence-'+str(id)+'"','X-Content-Type-Options':'nosniff'})

# Real gateway issuance and deliveries require provider credentials, never pretend success.
@app.post('/api/payments/checkout')
def checkout(user=Depends(authenticate)):raise HTTPException(503,'Payment provider not configured. Use approved staff reconciliation for project payment records.')

static=Path(__file__).parents[1]/'htdocs'
@app.get('/{path:path}',include_in_schema=False)
def frontend(path:str):
    if path.startswith('api/') or path.startswith('health'):raise HTTPException(404,'API route not found.')
    file=(static/path).resolve()
    if static.resolve() not in file.parents and file!=static.resolve():raise HTTPException(404,'Not found.')
    if file.is_file():return FileResponse(file)
    if (static/'index.html').exists():return FileResponse(static/'index.html')
    raise HTTPException(503,'Build the frontend first with npm run build.')

# Publish concrete common response schemas and exact frontend request contracts.
_original_openapi=app.openapi

def documented_openapi():
    if app.openapi_schema:return app.openapi_schema
    spec=_original_openapi()
    components=spec.setdefault('components',{});schemas=components.setdefault('schemas',{})
    schemas['CoJRecord']={'type':'object','required':['id','created_at'],'properties':{'id':{'type':'integer'},'account_owner':{'type':['integer','null']},'property_id':{'type':['integer','null']},'created_at':{'type':'string'}},'additionalProperties':True,'description':'Persistent project record. Resource-specific fields are included alongside the common identifiers.'}
    schemas['CoJUser']={'type':'object','required':['account_id','username','role','enabled'],'properties':{'account_id':{'type':'integer'},'username':{'type':'string'},'role':{'type':'string'},'enabled':{'type':'boolean'}},'additionalProperties':True}
    schemas['CoJSummary']={'type':'object','required':['properties','invoices','balance','open_queries'],'properties':{'properties':{'type':'integer'},'invoices':{'type':'integer'},'balance':{'type':'number'},'open_queries':{'type':'integer'}}}
    components['securitySchemes']={'HTTPBearer':{'type':'http','scheme':'bearer'},'CookieSession':{'type':'apiKey','in':'cookie','name':'coj_session'}}
    ui_contract=json.loads((Path(__file__).parents[1]/'src/domain/azure-contract.json').read_text())
    for op in ui_contract:
        item=spec.get('paths',{}).get(op['path'],{}).get(op['method'].lower())
        if not item:continue
        if op['parameters']:item['parameters']=op['parameters']
        if op['schema'] and op['path']!='/api/documents':item['requestBody']={'required':True,'content':{'application/json':{'schema':op['schema']}}}
    for path,methods in spec['paths'].items():
        for method,op in methods.items():
            if method not in {'get','post','put','patch'}:continue
            if path.startswith('/api/') and path not in {'/api/auth/login','/api/auth/register'}:op['security']=[{'CookieSession':[]},{'HTTPBearer':[]}]
            response=op.setdefault('responses',{}).setdefault('200',{'description':'Successful response'})
            if path.endswith('/download'):continue
            schema={'type':'object','additionalProperties':True}
            if path=='/api/me/summary':schema={'$ref':'#/components/schemas/CoJSummary'}
            elif path in {'/api/me','/api/me/profile'}:schema={'$ref':'#/components/schemas/CoJUser'}
            elif method=='get' and path.endswith(('/properties','/invoices','/payments','/queries','/tariffs','/readings','/valuations','/messages','/documents','/notifications','/audit','/arrangements','/rebates','/refunds','/adjustments')):schema={'type':'array','items':{'$ref':'#/components/schemas/CoJRecord'}}
            elif method=='get' and path=='/api/admin/users':schema={'type':'array','items':{'$ref':'#/components/schemas/CoJUser'}}
            response['content']={'application/json':{'schema':schema}}
    spec['paths']['/api/auth/login']['post']['requestBody']={'required':True,'content':{'application/json':{'schema':{'type':'object','required':['username','password'],'properties':{'username':{'type':'string'},'password':{'type':'string','format':'password'}}}}}}
    app.openapi_schema=spec;return spec
app.openapi=documented_openapi
