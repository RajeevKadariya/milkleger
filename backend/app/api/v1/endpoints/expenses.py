"""Expense tracking with categories and optional attachments."""
from __future__ import annotations

import datetime as dt
import uuid
from pathlib import Path

from fastapi import APIRouter, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select

from app.api.deps import CurrentUser, DbSession, PaginationDep
from app.core.config import settings
from app.core.exceptions import ConflictError, NotFoundError, PermissionError_, ValidationError
from app.db.types import money
from app.models.enums import UserRole
from app.models.expense import Expense, ExpenseCategory
from app.schemas.common import Page
from app.schemas.expense import (
    ExpenseCategoryCreate,
    ExpenseCategoryOut,
    ExpenseCreate,
    ExpenseOut,
    ExpenseUpdate,
)
from app.schemas.sales import ReversalRequest
from app.services import audit
from app.services import expenses as expense_service

router = APIRouter(prefix="/expenses", tags=["expenses"])

ALLOWED_UPLOAD_SUFFIXES = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".csv"}


def decorate(expense: Expense) -> ExpenseOut:
    out = ExpenseOut.model_validate(expense)
    out.category_name = expense.category.name if expense.category else None
    return out


def _require_admin(user) -> None:
    if user.role != UserRole.ADMIN:
        raise PermissionError_("Only administrators may perform this action.")


# --------------------------------------------------------------------------- #
# Categories
# --------------------------------------------------------------------------- #
@router.get("/categories", response_model=list[ExpenseCategoryOut], summary="List expense categories")
def list_categories(db: DbSession, _: CurrentUser, include_inactive: bool = False):
    stmt = select(ExpenseCategory)
    if not include_inactive:
        stmt = stmt.where(ExpenseCategory.is_active.is_(True))
    return list(db.scalars(stmt.order_by(ExpenseCategory.name)))


@router.post(
    "/categories",
    response_model=ExpenseCategoryOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create an expense category (admin only)",
)
def create_category(
    payload: ExpenseCategoryCreate, db: DbSession, actor: CurrentUser
) -> ExpenseCategory:
    _require_admin(actor)
    if db.scalar(select(ExpenseCategory).where(func.lower(ExpenseCategory.name) == payload.name.lower())):
        raise ConflictError(f"category '{payload.name}' already exists")
    category = ExpenseCategory(**payload.model_dump())
    db.add(category)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="expense_category.create",
        entity_type="expense_category",
        entity_id=category.id,
        summary=f"Created expense category {category.name}",
    )
    return category


# --------------------------------------------------------------------------- #
# Expenses
# --------------------------------------------------------------------------- #
@router.get("", response_model=Page[ExpenseOut], summary="List expenses")
def list_expenses(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    category_id: int | None = None,
    q: str | None = Query(default=None, description="Search description or vendor"),
    include_reversed: bool = False,
) -> Page[ExpenseOut]:
    stmt = select(Expense)
    if date_from:
        stmt = stmt.where(Expense.expense_date >= date_from)
    if date_to:
        stmt = stmt.where(Expense.expense_date <= date_to)
    if category_id:
        stmt = stmt.where(Expense.category_id == category_id)
    if not include_reversed:
        stmt = stmt.where(Expense.is_reversed.is_(False))
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Expense.description).like(like),
                func.lower(func.coalesce(Expense.vendor, "")).like(like),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(Expense.expense_date.desc(), Expense.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    return Page.build([decorate(e) for e in rows], total, pagination.page, pagination.page_size)


@router.post(
    "", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED, summary="Record an expense"
)
def create_expense(payload: ExpenseCreate, db: DbSession, actor: CurrentUser) -> ExpenseOut:
    expense = expense_service.create_expense(db, actor=actor, data=payload)
    return decorate(expense)


@router.get("/{expense_id}", response_model=ExpenseOut, summary="Get an expense")
def get_expense(expense_id: int, db: DbSession, _: CurrentUser) -> ExpenseOut:
    expense = db.get(Expense, expense_id)
    if expense is None:
        raise NotFoundError(f"expense {expense_id} not found")
    return decorate(expense)


@router.patch("/{expense_id}", response_model=ExpenseOut, summary="Correct an expense")
def update_expense(
    expense_id: int, payload: ExpenseUpdate, db: DbSession, actor: CurrentUser
) -> ExpenseOut:
    expense = db.get(Expense, expense_id)
    if expense is None:
        raise NotFoundError(f"expense {expense_id} not found")
    if expense.is_reversed:
        raise ConflictError("a reversed expense cannot be edited")
    changes = payload.model_dump(exclude_unset=True)
    before = {k: getattr(expense, k) for k in changes}
    for field, value in changes.items():
        setattr(expense, field, value)
    if "category_id" in changes:
        category = db.get(ExpenseCategory, expense.category_id)
        if category is None:
            raise NotFoundError(f"expense category {expense.category_id} not found")
    expense.amount = money(expense.amount)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="expense.update",
        entity_type="expense",
        entity_id=expense.id,
        summary=f"Corrected expense #{expense.id}",
        changes={
            "before": before,
            "after": {
                "amount": expense.amount,
                "description": expense.description,
                "category_id": expense.category_id,
            },
        },
    )
    db.refresh(expense)
    return decorate(expense)


@router.post(
    "/{expense_id}/reverse", response_model=ExpenseOut, summary="Reverse an expense (admin only)"
)
def reverse_expense(
    expense_id: int, payload: ReversalRequest, db: DbSession, actor: CurrentUser
) -> ExpenseOut:
    _require_admin(actor)
    expense = db.get(Expense, expense_id)
    if expense is None:
        raise NotFoundError(f"expense {expense_id} not found")
    expense_service.reverse_expense(db, actor=actor, expense=expense, reason=payload.reason)
    db.refresh(expense)
    return decorate(expense)


@router.post(
    "/{expense_id}/attachment",
    response_model=ExpenseOut,
    summary="Attach a receipt (PDF or image)",
)
def upload_attachment(
    expense_id: int,
    db: DbSession,
    actor: CurrentUser,
    file: UploadFile = File(...),
) -> ExpenseOut:
    expense = db.get(Expense, expense_id)
    if expense is None:
        raise NotFoundError(f"expense {expense_id} not found")

    original = file.filename or "attachment"
    suffix = Path(original).suffix.lower()
    if suffix not in ALLOWED_UPLOAD_SUFFIXES:
        raise ValidationError(
            f"unsupported file type '{suffix}'; allowed: {sorted(ALLOWED_UPLOAD_SUFFIXES)}"
        )

    upload_dir = Path(settings.upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"expense-{expense.id}-{uuid.uuid4().hex}{suffix}"
    destination = upload_dir / stored_name

    size = 0
    with destination.open("wb") as buffer:
        while chunk := file.file.read(64 * 1024):
            size += len(chunk)
            if size > settings.max_upload_bytes:
                buffer.close()
                destination.unlink(missing_ok=True)
                raise ValidationError(
                    f"attachment exceeds the {settings.max_upload_bytes // (1024 * 1024)} MB limit"
                )
            buffer.write(chunk)

    if size == 0:
        destination.unlink(missing_ok=True)
        raise ValidationError("the uploaded file is empty")

    old_path = Path(expense.attachment_path) if expense.attachment_path else None
    expense.attachment_path = str(destination)
    expense.attachment_name = original
    db.flush()
    if old_path and old_path.exists():
        old_path.unlink(missing_ok=True)

    audit.record(
        db,
        actor=actor,
        action="expense.attach",
        entity_type="expense",
        entity_id=expense.id,
        summary=f"Attached {original} ({size} bytes) to expense #{expense.id}",
        changes={"filename": original, "bytes": size},
    )
    db.refresh(expense)
    return decorate(expense)


@router.get("/{expense_id}/attachment", summary="Download the attachment")
def download_attachment(expense_id: int, db: DbSession, _: CurrentUser) -> FileResponse:
    expense = db.get(Expense, expense_id)
    if expense is None:
        raise NotFoundError(f"expense {expense_id} not found")
    if not expense.attachment_path:
        raise NotFoundError("this expense has no attachment")
    path = Path(expense.attachment_path)
    if not path.exists():
        raise NotFoundError("the stored attachment file is missing")
    return FileResponse(
        path,
        filename=expense.attachment_name or path.name,
        media_type="application/octet-stream",
    )
