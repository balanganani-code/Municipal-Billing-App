"""Initialise schema and create an explicit administrator; no default passwords."""
import argparse,getpass,json
from models import initialize,Session,Record,LedgerEntry
from security import create_user
from services import BillingService,record_data
parser=argparse.ArgumentParser();parser.add_argument('command',choices=['init','create-user','sample']);parser.add_argument('--username');parser.add_argument('--role',default='Citizen');args=parser.parse_args()
initialize()
if args.command=='init':print('Application tables initialized.')
elif args.command=='create-user':
    password=getpass.getpass('Password (12–128 characters): ')
    with Session() as db:
        user=create_user(db,args.username or input('Username: '),password,args.role);db.commit();print('Created user',user.id,user.username,user.role)
else:
    username=args.username or input('Sample citizen username: ');password=getpass.getpass('Sample password: ')
    with Session() as db:
        user=create_user(db,username,password);svc=BillingService(db,user)
        prop=svc.create('property',{'street_address':'12 Project Street','suburb':'Sandton','city':'Johannesburg','postal_code':2196,'zoning':'residential','prepaid_electricity':False},user.id)
        inv=svc.create('invoice',{'period':'2026-10','total':1000,'status':'Issued','lines':[{'service':'Project sample charges','amount':1000}]},user.id,prop.id)
        db.add(LedgerEntry(invoice_id=inv.id,amount_minor=100000,actor_id=user.id,entry_type='Invoice',idempotency_key='invoice-'+str(inv.id)));db.commit();print('Created fictional sample account:',user.id,'property:',prop.id,'invoice:',inv.id)
