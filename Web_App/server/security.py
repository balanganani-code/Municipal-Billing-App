import hashlib, hmac, secrets, time, os
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, delete
from models import User, LoginSession, LoginAttempt, database
ROLES={'Citizen','Billing Clerk','Municipal Manager','System Administrator','Auditor'}
STAFF=ROLES-{'Citizen'}
def hash_password(password):
    if len(password)<12 or len(password)>128: raise ValueError('Use a password of 12–128 characters.')
    salt=secrets.token_hex(16)
    digest=hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),600000).hex()
    return 'pbkdf2_sha256$600000$'+salt+'$'+digest
def verify_password(password,record):
    try:
        _,iterations,salt,digest=record.split('$')
        actual=hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),int(iterations)).hex()
        return hmac.compare_digest(actual,digest)
    except (ValueError,TypeError): return False
def digest_token(token):return hashlib.sha256(token.encode()).hexdigest()
def public_user(user):return {'account_id':user.id,'username':user.username,'role':user.role,'enabled':bool(user.enabled),**user.profile}
def create_user(db,username,password,role='Citizen',profile=None):
    username=username.strip().lower()
    if not 3<=len(username)<=100:raise HTTPException(422,'Username must contain 3–100 characters.')
    if role not in ROLES:raise HTTPException(422,'Invalid role.')
    if db.scalar(select(User).where(User.username==username)):raise HTTPException(409,'Username already exists.')
    try: hashed=hash_password(password)
    except ValueError as e:raise HTTPException(422,str(e))
    user=User(username=username,password_hash=hashed,role=role,profile=profile or {})
    db.add(user);db.flush();return user

def authenticate(request:Request,db=Depends(database)):
    header=request.headers.get('Authorization','')
    token=header[7:] if header.lower().startswith('bearer ') else request.cookies.get('coj_session','')
    if not token:raise HTTPException(401,'Sign in with your username and password.')
    session=db.get(LoginSession,digest_token(token))
    if not session or session.expires<int(time.time()):raise HTTPException(401,'Your session expired. Sign in again.')
    user=db.get(User,session.user_id)
    if not user or not user.enabled:raise HTTPException(401,'Account disabled.')
    if request.method not in {'GET','HEAD','OPTIONS'} and not header:
        if request.headers.get('X-CoJ-Request')!='1':raise HTTPException(403,'Missing request protection header.')
        origin=request.headers.get('Origin')
        allowed=os.getenv('CORS_ORIGINS','http://localhost:5173,http://127.0.0.1:5173').split(',')
        if origin and origin not in allowed and origin!=str(request.base_url).rstrip('/'):raise HTTPException(403,'Untrusted request origin.')
    return user

def require(user,roles):
    if user.role not in roles:raise HTTPException(403,'Your role does not permit this operation.')

def login(db,username,password,address):
    stamp=int(time.time());key=digest_token(username.lower()+'|'+address)
    db.execute(delete(LoginAttempt).where(LoginAttempt.created<stamp-900))
    attempts=db.scalars(select(LoginAttempt).where(LoginAttempt.key==key)).all()
    if len(attempts)>=5:raise HTTPException(429,'Too many sign-in attempts. Try again in 15 minutes.')
    user=db.scalar(select(User).where(User.username==username.strip().lower()))
    # Perform the same expensive operation for unknown accounts.
    dummy='pbkdf2_sha256$600000$'+'00'*16+'$'+'00'*32
    valid=verify_password(password,user.password_hash if user else dummy)
    if not user or not valid or not user.enabled:
        db.add(LoginAttempt(key=key,created=stamp));db.commit();raise HTTPException(401,'Incorrect username or password.')
    db.execute(delete(LoginAttempt).where(LoginAttempt.key==key))
    token=secrets.token_urlsafe(48)
    db.add(LoginSession(token_hash=digest_token(token),user_id=user.id,expires=stamp+3600));db.commit()
    return token,user
