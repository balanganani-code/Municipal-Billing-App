"""Persistent tables isolated from any existing municipal database schema."""
import os
from datetime import datetime, timezone
from sqlalchemy import create_engine, String, Integer, JSON, ForeignKey, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

def now(): return datetime.now(timezone.utc).isoformat()
class Base(DeclarativeBase): pass
class User(Base):
    __tablename__ = 'coj_app_users'
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(100), unique=True)
    password_hash: Mapped[str] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(40), default='Citizen')
    enabled: Mapped[int] = mapped_column(Integer, default=1)
    profile: Mapped[dict] = mapped_column(JSON, default=dict)
class LoginSession(Base):
    __tablename__ = 'coj_app_sessions'
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('coj_app_users.id'))
    expires: Mapped[int] = mapped_column(Integer)
class Record(Base):
    __tablename__ = 'coj_app_records'
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(40), index=True)
    owner_id: Mapped[int | None] = mapped_column(ForeignKey('coj_app_users.id'), nullable=True, index=True)
    property_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    request_key: Mapped[str | None] = mapped_column(String(100),unique=True,nullable=True)
    created: Mapped[str] = mapped_column(String(40), default=now)
class LedgerEntry(Base):
    __tablename__ = 'coj_app_ledger'
    id: Mapped[int] = mapped_column(primary_key=True)
    invoice_id: Mapped[int] = mapped_column(ForeignKey('coj_app_records.id'), index=True)
    amount_minor: Mapped[int] = mapped_column(Integer)
    actor_id: Mapped[int] = mapped_column(ForeignKey('coj_app_users.id'))
    entry_type: Mapped[str] = mapped_column(String(30))
    idempotency_key: Mapped[str] = mapped_column(String(100), unique=True)
    payment_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created: Mapped[str] = mapped_column(String(40), default=now)
class LoginAttempt(Base):
    __tablename__ = 'coj_app_login_attempts'
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64), index=True)
    created: Mapped[int] = mapped_column(Integer)

url=os.getenv('DATABASE_URL','sqlite:///./coj-local.db')
if url.startswith('postgres://'): url=url.replace('postgres://','postgresql+psycopg://',1)
elif url.startswith('postgresql://'): url=url.replace('postgresql://','postgresql+psycopg://',1)
if os.getenv('APP_ENV')=='production' and url.startswith('sqlite'): raise RuntimeError('Production requires PostgreSQL DATABASE_URL.')
engine=create_engine(url,connect_args={'check_same_thread':False} if url.startswith('sqlite') else {},pool_pre_ping=True)
if url.startswith('sqlite'):
    from sqlalchemy import event
    @event.listens_for(engine,'connect')
    def foreign_keys(connection, _): connection.execute('PRAGMA foreign_keys=ON')
Session=sessionmaker(engine,expire_on_commit=False)
def initialize(): Base.metadata.create_all(engine)
def database():
    with Session() as db:
        try: yield db
        except Exception: db.rollback(); raise
