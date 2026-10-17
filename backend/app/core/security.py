"""Password hashing and JWT helpers."""
from __future__ import annotations

import datetime as dt
from typing import Any

import bcrypt
import jwt

from app.core.config import settings

_BCRYPT_MAX_BYTES = 72


def hash_password(password: str) -> str:
    raw = password.encode("utf-8")[:_BCRYPT_MAX_BYTES]
    return bcrypt.hashpw(raw, bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    if not hashed:
        return False
    try:
        raw = password.encode("utf-8")[:_BCRYPT_MAX_BYTES]
        return bcrypt.checkpw(raw, hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def _encode(payload: dict[str, Any], expires_minutes: int, token_type: str) -> str:
    now = dt.datetime.now(dt.UTC)
    to_encode = {
        **payload,
        "iat": int(now.timestamp()),
        "exp": int((now + dt.timedelta(minutes=expires_minutes)).timestamp()),
        "type": token_type,
    }
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.jwt_algorithm)


def create_access_token(subject: str | int, role: str, extra: dict[str, Any] | None = None) -> str:
    payload: dict[str, Any] = {"sub": str(subject), "role": role}
    if extra:
        payload.update(extra)
    return _encode(payload, settings.access_token_expire_minutes, "access")


def create_refresh_token(subject: str | int) -> str:
    return _encode({"sub": str(subject)}, settings.refresh_token_expire_minutes, "refresh")


def decode_token(token: str, expected_type: str = "access") -> dict[str, Any]:
    """Decode a JWT. Raises ``jwt.PyJWTError`` on any problem."""
    payload = jwt.decode(token, settings.secret_key, algorithms=[settings.jwt_algorithm])
    if payload.get("type") != expected_type:
        raise jwt.InvalidTokenError(f"expected {expected_type} token")
    return payload
