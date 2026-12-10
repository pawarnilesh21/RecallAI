from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


def create_database_engine(url: str):
    # Neon provides postgresql://; SQLAlchemy needs the psycopg driver name.
    database_url = make_url(url)
    if database_url.drivername in ("postgres", "postgresql"):
        database_url = database_url.set(drivername="postgresql+psycopg")
    connect_args = {"connect_timeout": 10}
    if database_url.get_backend_name() == "sqlite":
        # SQLite is used only by the automated tests, not as a hidden fallback.
        connect_args = {"check_same_thread": False}
    return create_engine(database_url, pool_pre_ping=True, connect_args=connect_args)


engine = create_database_engine(settings.database_url) if settings.database_url else None
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db():
    if engine is None:
        raise HTTPException(503, "Add DATABASE_URL to backend/.env and restart the backend.")
    # One database session per request. Closing rolls back uncommitted changes.
    with SessionLocal() as db:
        yield db
