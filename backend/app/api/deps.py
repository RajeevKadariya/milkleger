"""Shared FastAPI dependencies: auth, roles, pagination, request context."""
import datetime as dt
from typing import Annotated

import jwt
from fastapi import Depends, Header, Query, Request
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import AuthError, PermissionError_, ValidationError
from app.core.security import decode_token
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.api_v1_prefix}/auth/token", auto_error=False
)

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    token: Annotated[str | None, Depends(oauth2_scheme)] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    raw = token
    if not raw and authorization and authorization.lower().startswith("bearer "):
        raw = authorization[7:]
    if not raw:
        raise AuthError("Not authenticated")

    try:
        payload = decode_token(raw, expected_type="access")
    except jwt.ExpiredSignatureError as exc:
        raise AuthError("Session expired, please sign in again") from exc
    except jwt.PyJWTError as exc:
        raise AuthError("Invalid authentication token") from exc

    user = db.get(User, int(payload.get("sub", 0) or 0))
    if user is None:
        raise AuthError("User no longer exists")
    if not user.is_active:
        raise PermissionError_("This account has been deactivated")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_admin(user: CurrentUser) -> User:
    if user.role != UserRole.ADMIN:
        raise PermissionError_("Administrator privileges are required for this action")
    return user


AdminUser = Annotated[User, Depends(require_admin)]


def client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


class Pagination:
    def __init__(
        self,
        page: Annotated[int, Query(ge=1)] = 1,
        page_size: Annotated[int, Query(ge=1, le=200)] = 25,
    ) -> None:
        self.page = page
        self.page_size = page_size

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


PaginationDep = Annotated[Pagination, Depends(Pagination)]


class DateRange:
    def __init__(
        self,
        date_from: dt.date | None = None,
        date_to: dt.date | None = None,
    ) -> None:
        today = dt.date.today()
        self.date_to = date_to or today
        self.date_from = date_from or (self.date_to - dt.timedelta(days=29))
        if self.date_from > self.date_to:
            raise ValidationError("date_from must not be after date_to")


DateRangeDep = Annotated[DateRange, Depends(DateRange)]
