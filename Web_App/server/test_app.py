import os,tempfile
os.environ['DATABASE_URL']='sqlite:///'+tempfile.mktemp(suffix='.db')
from fastapi.testclient import TestClient
from models import initialize,Session,Record,LedgerEntry,User
from security import create_user
from main import app
initialize()
with Session() as db:
    for name,role in [('citizen','Citizen'),('other','Citizen'),('clerk','Billing Clerk'),('manager','Municipal Manager'),('admin','System Administrator'),('auditor','Auditor')]:create_user(db,name,'TestPassword2026!',role)
    db.flush();citizen=db.query(User).filter_by(username='citizen').one()
    prop=Record(kind='property',owner_id=citizen.id,data={'street_address':'Test address'});db.add(prop);db.flush()
    inv=Record(kind='invoice',owner_id=citizen.id,property_id=prop.id,data={'total':1000,'period':'2026-10'});db.add(inv);db.flush()
    db.add(LedgerEntry(invoice_id=inv.id,amount_minor=100000,actor_id=citizen.id,entry_type='Invoice',idempotency_key='initial'))
    db.commit();PID=prop.id;IID=inv.id

def client(name):
    c=TestClient(app);r=c.post('/api/auth/login',json={'username':name,'password':'TestPassword2026!'});assert r.status_code==200,r.text;c.headers['X-CoJ-Request']='1';return c

def test_login_logout():
    c=client('citizen');assert c.get('/api/me').json()['username']=='citizen';assert c.post('/api/auth/logout').status_code==200;assert c.get('/api/me').status_code==401

def test_password_roles_ownership():
    assert TestClient(app).post('/api/auth/login',json={'username':'citizen','password':'wrong'}).status_code==401
    assert client('citizen').get('/api/admin/users').status_code==403
    c=client('other');assert c.get(f'/api/me/invoices/{IID}').status_code==404;assert c.post(f'/api/me/invoices/{IID}/payments',json={'amount':10}).status_code==404

def test_pending_confirmation_idempotency():
    c=client('citizen');before=c.get(f'/api/me/invoices/{IID}').json()['balance']
    r=c.post(f'/api/me/invoices/{IID}/payments',json={'amount':100},headers={'Idempotency-Key':'payment-test'});assert r.status_code==200,r.text;p=r.json();assert p['status']=='Pending';assert c.get(f'/api/me/invoices/{IID}').json()['balance']==before
    assert c.post(f'/api/me/invoices/{IID}/payments',json={'amount':100},headers={'Idempotency-Key':'payment-test'}).json()['id']==p['id']
    staff=client('clerk')
    for _ in range(2):assert staff.post(f"/api/admin/payments/{p['id']}/confirm",json={'confirmation_reference':'Verified-test-reference'}).status_code==200
    assert c.get(f'/api/me/invoices/{IID}').json()['balance']==before-100;assert c.get(f"/api/me/payments/{p['id']}/receipt").status_code==200

def test_query_persistence_private_notes_status():
    c=client('citizen');r=c.post('/api/me/queries',json={'invoice_id':IID,'category':'Billing','description':'Explain charges'});assert r.status_code==200,r.text;q=r.json()['id']
    staff=client('clerk');assert staff.post(f'/api/queries/{q}/messages',json={'message':'Internal','internal':True}).status_code==200;assert c.get(f'/api/queries/{q}/messages').json()==[]
    assert c.post(f'/api/queries/{q}/messages',json={'message':'Fake note','internal':True}).status_code==403
    assert staff.put(f'/api/admin/queries/{q}/status',json={'status':'Resolved'}).status_code==200
    assert client('citizen').get('/api/me/queries').json()[0]['status']=='Resolved'

def test_reading_validation():
    c=client('citizen');assert c.post(f'/api/me/properties/{PID}/readings',json={'service_type':'water','reading':100}).status_code==200;assert c.post(f'/api/me/properties/{PID}/readings',json={'service_type':'water','reading':99}).status_code==422

def test_adjustment_separation_immutable_invoice():
    c=client('clerk');p=c.post('/api/admin/adjustments',json={'property_id':PID,'invoice_id':IID,'amount':20,'direction':'Credit','reason':'Correct test charge'});assert p.status_code==200,p.text
    assert c.post(f"/api/admin/adjustments/{p.json()['id']}/decision",json={'status':'Approved'}).status_code==403
    assert client('manager').post(f"/api/admin/adjustments/{p.json()['id']}/decision",json={'status':'Approved'}).status_code==200
    assert client('citizen').get(f'/api/me/invoices/{IID}').json()['total']==1000

def test_csrf_and_cors():
    c=client('citizen');del c.headers['X-CoJ-Request'];assert c.post('/api/me/queries',json={'description':'Test','category':'Billing'}).status_code==403
    r=TestClient(app).options('/api/me',headers={'Origin':'http://localhost:5173','Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'X-CoJ-Request'});assert r.status_code==200;assert r.headers['access-control-allow-origin']=='http://localhost:5173'

def test_upload_ownership():
    c=client('citizen');r=c.post('/api/documents',data={'property_id':str(PID)},files={'file':('test.pdf',b'%PDF-1.4 test','application/pdf')});assert r.status_code==200,r.text;id=r.json()['id'];assert c.get(f'/api/documents/{id}/download').content==b'%PDF-1.4 test';assert client('other').get(f'/api/documents/{id}/download').status_code==404

def test_refund_validation_auditor_gateway():
    c=client('citizen');assert c.post('/api/me/refunds',json={'property_id':PID,'invoice_id':IID,'amount':50,'reason':'Test'}).status_code==422;assert c.post('/api/payments/checkout').status_code==503
    assert client('auditor').post('/api/admin/tariffs',json={'service_type':'water','rate':1,'effective_from':0}).status_code==403

def test_registration_no_privilege_or_property():
    c=TestClient(app);r=c.post('/api/auth/register',json={'username':'newuser','password':'NewPassword2026!','role':'System Administrator'});assert r.status_code==200;assert r.json()['role']=='Citizen';c.post('/api/auth/login',json={'username':'newuser','password':'NewPassword2026!'});assert c.get('/api/me/properties').json()==[]

def test_numeric_paths_and_admin_creation():
    assert client('citizen').get('/api/me/invoices/not-a-number').status_code==422
    c=client('admin');r=c.post('/api/admin/users',json={'username':'staffcreated','password':'CreatedPassword2026!','role':'Citizen','email':'created@example.com','first_name':'Test','last_name':'User'});assert r.status_code==200,r.text
    assert 'password' not in r.json() and 'password_hash' not in r.json()

def test_invoice_generation_and_billed_reading_immutability():
    c=client('admin');owner=c.get('/api/admin/users').json()[0]['account_id']
    p=c.post('/api/admin/properties',json={'street_address':'Another','suburb':'Test','city':'Johannesburg','postal_code':2196,'zoning':'residential','prepaid_electricity':False,'account_owner':owner});assert p.status_code==200,p.text;pid=p.json()['id']
    for value in [100,110]:assert c.post(f'/api/admin/properties/{pid}/readings',json={'service_type':'electricity','reading':value}).status_code==200
    assert c.post('/api/admin/tariffs',json={'service_type':'electricity','rate':2,'effective_from':0}).status_code==200
    inv=c.post(f'/api/admin/properties/{pid}/invoices');assert inv.status_code==200,inv.text;assert inv.json()['total']==20
    assert c.post(f'/api/admin/properties/{pid}/invoices').status_code==409
    rid=c.get(f'/api/admin/properties/{pid}/readings').json()[0]['id'];assert c.put(f'/api/admin/readings/{rid}',json={'reading':111}).status_code==409

def test_no_self_approval():
    c=client('manager');r=c.post('/api/admin/adjustments',json={'property_id':PID,'invoice_id':IID,'amount':1,'direction':'Credit','reason':'Self approval test'});assert r.status_code==200
    assert c.post(f"/api/admin/adjustments/{r.json()['id']}/decision",json={'status':'Approved'}).status_code==403
