"""Authentication: login, token refresh, current user, password change."""
from __future__ import annotations

import datetime as dt

import jwt
from fastapi import APIRouter, Depends, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession, client_ip
from app.core.config import settings
from app.core.exceptions import AuthError, ValidationError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    PasswordChange,
    RefreshRequest,
    Token,
    UserOut,
)
from app.services import audit

router = APIRouter(prefix="/auth", tags=["auth"])


def _authenticate(db, email: str, password: str) -> User:
    email = email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None or not verify_password(password, user.hashed_password):
        raise AuthError("Incorrect email or password")
    if not user.is_active:
        raise AuthError("This account has been deactivated")
    return user


def _issue(db, user: User, request: Request) -> Token:
    user.last_login_at = dt.datetime.now(dt.UTC)
    audit.record(
        db,
        actor=user,
        action="auth.login",
        entity_type="user",
        entity_id=user.id,
        summary=f"{user.email} signed in",
        ip_address=client_ip(request),
    )
    db.commit()
    return Token(
        access_token=create_access_token(user.id, user.role.value),
        refresh_token=create_refresh_token(user.id),
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.post("/login", response_model=Token, summary="Sign in with email and password")
def login(payload: LoginRequest, request: Request, db: DbSession) -> Token:
    user = _authenticate(db, payload.email, payload.password)
    return _issue(db, user, request)


@router.post(
    "/token",
    response_model=Token,
    summary="OAuth2 password flow (used by the interactive API docs)",
)
def login_form(
    request: Request,
    db: DbSession,
    form: OAuth2PasswordRequestForm = Depends(),
) -> Token:
    user = _authenticate(db, form.username, form.password)
    return _issue(db, user, request)


@router.post("/refresh", response_model=Token, summary="Exchange a refresh token")
def refresh(payload: RefreshRequest, request: Request, db: DbSession) -> Token:
    try:
        claims = decode_token(payload.refresh_token, expected_type="refresh")
    except jwt.PyJWTError as exc:
        raise AuthError("Invalid or expired refresh token") from exc
    user = db.get(User, int(claims.get("sub", 0) or 0))
    if user is None or not user.is_active:
        raise AuthError("Account is not available")
    return _issue(db, user, request)


@router.get("/me", response_model=UserOut, summary="Current signed-in user")
def me(user: CurrentUser) -> User:
    return user


@router.post(
    "/change-password",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Change your own password",
)
def change_password(payload: PasswordChange, user: CurrentUser, db: DbSession) -> None:
    if not verify_password(payload.current_password, user.hashed_password):
        raise ValidationError("Current password is incorrect")
    if payload.current_password == payload.new_password:
        raise ValidationError("New password must differ from the current password")
    user.hashed_password = hash_password(payload.new_password)
    audit.record(
        db,
        actor=user,
        action="auth.password_change",
        entity_type="user",
        entity_id=user.id,
        summary=f"{user.email} changed their password",
    )
    db.commit()
    return
