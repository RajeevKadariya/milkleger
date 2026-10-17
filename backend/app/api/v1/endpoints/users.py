"""User administration (admin only)."""
from __future__ import annotations

from fastapi import APIRouter, Query, status
from sqlalchemy import func, or_, select

from app.api.deps import AdminUser, DbSession, PaginationDep
from app.core.exceptions import ConflictError, NotFoundError
from app.core.security import hash_password
from app.models.user import User
from app.schemas.auth import UserCreate, UserOut, UserUpdate
from app.schemas.common import Message, Page
from app.services import audit

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=Page[UserOut], summary="List users")
def list_users(
    db: DbSession,
    _: AdminUser,
    pagination: PaginationDep,
    q: str | None = Query(default=None, description="Search name or email"),
    role: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
) -> Page[UserOut]:
    stmt = select(User)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(User.email).like(like), func.lower(User.full_name).like(like)))
    if role:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(stmt.order_by(User.id).offset(pagination.offset).limit(pagination.page_size))
    )
    return Page.build(
        [UserOut.model_validate(u) for u in rows], total, pagination.page, pagination.page_size
    )


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED, summary="Create a user")
def create_user(payload: UserCreate, db: DbSession, actor: AdminUser) -> User:
    email = payload.email.lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise ConflictError(f"a user with email {email} already exists")
    user = User(
        email=email,
        full_name=payload.full_name,
        role=payload.role,
        is_active=payload.is_active,
        hashed_password=hash_password(payload.password),
    )
    db.add(user)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="user.create",
        entity_type="user",
        entity_id=user.id,
        summary=f"Created {user.role.value} account {user.email}",
        changes={"email": user.email, "role": user.role.value},
    )
    return user


@router.patch("/{user_id}", response_model=UserOut, summary="Update a user")
def update_user(user_id: int, payload: UserUpdate, db: DbSession, actor: AdminUser) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError(f"user {user_id} not found")
    before = {"full_name": user.full_name, "role": user.role.value, "is_active": user.is_active}
    changes = payload.model_dump(exclude_unset=True)
    if "password" in changes and changes["password"]:
        user.hashed_password = hash_password(changes.pop("password"))
    changes.pop("password", None)
    for field, value in changes.items():
        setattr(user, field, value)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="user.update",
        entity_type="user",
        entity_id=user.id,
        summary=f"Updated account {user.email}",
        changes={
            "before": before,
            "after": {"full_name": user.full_name, "role": user.role.value, "is_active": user.is_active},
        },
    )
    return user


@router.delete("/{user_id}", response_model=Message, summary="Deactivate a user (never deleted)")
def deactivate_user(user_id: int, db: DbSession, actor: AdminUser) -> Message:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError(f"user {user_id} not found")
    if user.id == actor.id:
        raise ConflictError("you cannot deactivate your own account")
    user.is_active = False
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="user.deactivate",
        entity_type="user",
        entity_id=user.id,
        summary=f"Deactivated account {user.email}",
    )
    return Message(detail=f"{user.email} has been deactivated")
