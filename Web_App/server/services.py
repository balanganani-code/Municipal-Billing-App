"""Billing domain rules and transactional repositories."""
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import uuid, hashlib
from fastapi import HTTPException
from sqlalchemy import select, func
from models import Record, LedgerEntry, User, now
from security import require, STAFF, public_user

def money(value):
    try:
        amount=Decimal(str(value))
        if not amount.is_finite() or amount<0: raise ValueError()
        return int((amount*100).quantize(Decimal('1'),rounding=ROUND_HALF_UP))
    except (ValueError,InvalidOperation):raise HTTPException(422,'Use a nonnegative monetary amount.')

def record_data(record):return {'id':record.id,record.kind+'_id':record.id,'account_owner':record.owner_id,'property_id':record.id if record.kind=='property' else record.property_id,'created_at':record.created,**record.data}
class BillingService:
    def __init__(self,db,actor):self.db=db;self.actor=actor
    def audit(self,action,target):
        self.db.add(Record(kind='audit',owner_id=self.actor.id,data={'action':action,'target':str(target),'actor':self.actor.username}))
    def get(self,kind,id,write=False):
        row=self.db.get(Record,int(id))
        if not row or row.kind!=kind:raise HTTPException(404,'Record not found.')
        if self.actor.role=='Citizen' and row.owner_id!=self.actor.id:raise HTTPException(404,'Record not found.')
        if write and self.actor.role=='Auditor':raise HTTPException(403,'Auditor access is read-only.')
        return row
    def list(self,kind,property_id=None):
        q=select(Record).where(Record.kind==kind).order_by(Record.id.desc())
        if self.actor.role=='Citizen':q=q.where(Record.owner_id==self.actor.id)
        if property_id is not None:q=q.where(Record.property_id==int(property_id))
        return [record_data(x) for x in self.db.scalars(q.limit(200)).all()]
    def create(self,kind,payload,owner=None,property_id=None):
        row=Record(kind=kind,owner_id=self.actor.id if owner is None else owner,property_id=property_id,data=dict(payload))
        self.db.add(row);self.db.flush();self.audit('Create '+kind,row.id);return row
    def update(self,row,payload):
        row.data={**row.data,**payload};self.audit('Update '+row.kind,row.id);return row
    def balance(self,invoice):
        delta=self.db.scalar(select(func.coalesce(func.sum(LedgerEntry.amount_minor),0)).where(LedgerEntry.invoice_id==invoice.id))
        return int(delta or 0)
    def invoice(self,row):return {**record_data(row),'balance':self.balance(row)/100}
    def generate_invoice(self,property_id):
        require(self.actor,{'Billing Clerk','Municipal Manager','System Administrator'})
        prop=self.get('property',property_id)
        self.db.scalar(select(Record).where(Record.id==prop.id).with_for_update())
        period=now()[:7]
        existing=self.db.scalars(select(Record).where(Record.kind=='invoice',Record.property_id==prop.id)).all()
        if any(x.data.get('period')==period for x in existing):raise HTTPException(409,'This property already has an invoice for this period.')
        lines=[]
        for tariff in self.list('tariff'):
            if tariff.get('current') is False:continue
            kind=tariff['service_type'];readings=self.db.scalars(select(Record).where(Record.kind=='reading',Record.property_id==prop.id).order_by(Record.id.desc())).all()
            values=[r for r in readings if r.data.get('service_type')==kind]
            if len(values)<2:continue
            consumption=Decimal(str(values[0].data['reading']))-Decimal(str(values[1].data['reading']))
            amount=money(consumption*Decimal(str(tariff['rate'])))
            lines.append({'service':kind,'units':float(consumption),'rate':tariff['rate'],'amount':amount/100,'reading_ids':[values[0].id,values[1].id]})
        if not lines:raise HTTPException(422,'At least two validated service readings and a matching tariff are required. No charges were invented.')
        total=sum(money(x['amount']) for x in lines)
        row=self.create('invoice',{'period':period,'lines':lines,'total':total/100,'status':'Issued'},prop.owner_id,prop.id)
        for line in lines:
            for rid in line['reading_ids']:
                reading=self.db.get(Record,rid);reading.data={**reading.data,'billed':True}
        self.db.add(LedgerEntry(invoice_id=row.id,amount_minor=total,actor_id=self.actor.id,entry_type='Invoice',idempotency_key='invoice-'+str(row.id)))
        self.db.flush();return self.invoice(row)
    def payment(self,invoice_id,amount,key):
        invoice=self.get('invoice',invoice_id,True)
        cents=money(amount)
        if cents<=0:raise HTTPException(422,'Payment amount must be positive.')
        # Lock the invoice to serialize balance-dependent payment operations on PostgreSQL.
        self.db.scalar(select(Record).where(Record.id==invoice.id).with_for_update())
        if cents>self.balance(invoice):raise HTTPException(422,'Payment exceeds the outstanding invoice balance.')
        unique_key=hashlib.sha256((str(self.actor.id)+"|"+key).encode()).hexdigest() if key else None
        if unique_key:
            found=self.db.scalar(select(Record).where(Record.request_key==unique_key))
            if found:
                if found.data['invoice_id']!=invoice.id or money(found.data['amount'])!=cents:raise HTTPException(409,'Idempotency key was already used for a different payment.')
                return record_data(found)
        row=self.create('payment',{'invoice_id':invoice.id,'amount':cents/100,'status':'Pending','idempotency_key':key or str(uuid.uuid4()),'reference':'COJ-'+uuid.uuid4().hex[:12].upper()},invoice.owner_id,invoice.property_id)
        row.request_key=unique_key
        self.db.flush()
        return record_data(row)
    def confirm_payment(self,payment_id,key):
        require(self.actor,{'Billing Clerk','Municipal Manager','System Administrator'})
        row=self.get('payment',payment_id,True)
        self.db.scalar(select(Record).where(Record.id==row.id).with_for_update())
        if row.data['status']=='Confirmed':return record_data(row)
        invoice=self.get('invoice',row.data['invoice_id'])
        self.db.scalar(select(Record).where(Record.id==invoice.id).with_for_update())
        if money(row.data['amount'])>self.balance(invoice):raise HTTPException(409,'Payment would exceed the current balance. Reconcile this payment before posting.')
        self.db.add(LedgerEntry(invoice_id=invoice.id,amount_minor=-money(row.data['amount']),actor_id=self.actor.id,entry_type='Payment',idempotency_key='confirmed-reference-'+hashlib.sha256(key.strip().encode()).hexdigest(),payment_id=row.id))
        self.update(row,{'status':'Confirmed','confirmation_reference':key,'confirmed_at':now()})
        self.create('notification',{'message':'Payment confirmed: '+row.data['reference'],'read':False},row.owner_id,row.property_id)
        self.db.flush();return record_data(row)
    def reading(self,property_id,payload):
        prop=self.get('property',property_id,True)
        readings=self.db.scalars(select(Record).where(Record.kind=='reading',Record.property_id==prop.id).order_by(Record.id.desc())).all()
        previous=next((x for x in readings if x.data['service_type']==payload['service_type']),None)
        if previous and Decimal(str(payload['reading']))<Decimal(str(previous.data['reading'])):raise HTTPException(422,'Reading cannot decrease. Request a meter replacement review.')
        return self.create('reading',payload,prop.owner_id,prop.id)
    def application(self,kind,payload):
        prop=self.get('property',payload['property_id'],True)
        if kind=='arrangement':
            if money(payload.get('monthly_amount',0))<=0:raise HTTPException(422,'Monthly amount must be positive.')
        if kind in {'refund','adjustment'}:
            if money(payload.get('amount',0))<=0:raise HTTPException(422,'Amount must be positive.')
            invoice=self.get('invoice',payload['invoice_id'],True)
            if invoice.property_id!=prop.id:raise HTTPException(422,'Invoice does not belong to this property.')
            if kind=='refund' and (money(payload['amount'])<=0 or money(payload['amount'])>max(0,-self.balance(invoice))):raise HTTPException(422,'Refund requires an existing invoice credit balance.')
        return self.create(kind,{**payload,'status':'Pending','requestor_id':self.actor.id},prop.owner_id,prop.id)
    def decision(self,kind,id,payload):
        require(self.actor,{'Municipal Manager','System Administrator'})
        row=self.get(kind,id,True)
        if row.data.get('requestor_id')==self.actor.id:raise HTTPException(403,'You cannot approve your own request.')
        if row.data['status']!='Pending':raise HTTPException(409,'Request already decided.')
        if payload['status']=='Approved' and kind=='adjustment':
            invoice=self.get('invoice',row.data['invoice_id'])
            self.db.scalar(select(Record).where(Record.id==invoice.id).with_for_update())
            cents=money(row.data['amount']);direction=row.data.get('direction','Credit')
            self.db.add(LedgerEntry(invoice_id=invoice.id,amount_minor=-cents if direction=='Credit' else cents,actor_id=self.actor.id,entry_type='Adjustment',idempotency_key='adjustment-'+str(row.id)))
        if payload['status']=='Approved' and kind=='refund':
            invoice=self.get('invoice',row.data['invoice_id'])
            self.db.scalar(select(Record).where(Record.id==invoice.id).with_for_update())
            if money(row.data['amount'])>max(0,-self.balance(invoice)):raise HTTPException(409,'Credit balance changed. Reconcile before approving.')
            # Approval reserves credit; this does not execute a bank payout.
            self.db.add(LedgerEntry(invoice_id=invoice.id,amount_minor=money(row.data['amount']),actor_id=self.actor.id,entry_type='Refund reservation',idempotency_key='refund-'+str(row.id)))
        self.update(row,{**payload,'decided_by':self.actor.id,'decided_at':now()});self.db.flush();return record_data(row)
