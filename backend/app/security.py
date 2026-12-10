import hashlib
import secrets
from datetime import timedelta

from fastapi import Depends, HTTPException, Request, Response
from pwdlib import PasswordHash
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import LoginSession, User, utc_now

password_hasher = PasswordHash.recommended()
COOKIE_NAME = "recallai_session"
# A dummy hash keeps invalid-account and wrong-password checks similar in cost.
DUMMY_HASH = password_hasher.hash("not-a-real-account-password")


def hash_token(token: str):
    return hashlib.sha256(token.encode()).hexdigest()


def create_login_session(db: Session, user: User, response: Response):
    token = secrets.token_urlsafe(32)
    db.execute(delete(LoginSession).where(
        LoginSession.user_id == user.id, LoginSession.expires_at <= utc_now()
    ))
    db.add(LoginSession(
        token_hash=hash_token(token), user_id=user.id,
        expires_at=utc_now() + timedelta(days=settings.session_days),
    ))
    db.commit()
    # JavaScript cannot read this cookie. Only a hash of the token is stored in DB.
    response.set_cookie(
        COOKIE_NAME, token, httponly=True, samesite="lax",
        secure=settings.cookie_secure, max_age=settings.session_days * 86400, path="/",
    )


def get_current_user(request: Request, db: Session = Depends(get_db)):
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(401, "Please log in to continue.")
    user = db.scalar(select(User).join(LoginSession).where(
        LoginSession.token_hash == hash_token(token), LoginSession.expires_at > utc_now()
    ))
    if user is None:
        raise HTTPException(401, "Your session has expired. Please log in again.")
    return user
