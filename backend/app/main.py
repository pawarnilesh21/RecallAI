import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .config import settings
from .database import Base, engine, get_db
from .routers import auth, chats


@asynccontextmanager
async def lifespan(app: FastAPI):
    if engine is not None:
        try:
            # For this small project, create missing tables automatically.
            Base.metadata.create_all(bind=engine)
        except SQLAlchemyError:
            raise RuntimeError("Database connection failed. Check DATABASE_URL in backend/.env.") from None
    yield
    if engine is not None:
        engine.dispose()


app = FastAPI(title="RecallAI API", version="1.0.0", lifespan=lifespan)


@app.middleware("http")
async def protect_cookie_requests(request: Request, call_next):
    # React uses Vite's /api proxy, so browser requests stay on the same origin.
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        allowed = [item.strip() for item in settings.allowed_origins.split(",")]
        if (origin and origin not in allowed) or request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse(status_code=403, content={"detail": "Request origin is not allowed."})
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, error: SQLAlchemyError):
    # Do not expose connection strings, SQL values, or credentials to the browser.
    logging.getLogger(__name__).error("Database operation failed: %s", type(error).__name__)
    return JSONResponse(status_code=503, content={"detail": "Database unavailable. Please try again."})


@app.get("/api/health", tags=["Health"])
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "groq_configured": bool(settings.groq_api_key)}


app.include_router(auth.router)
app.include_router(chats.router)
