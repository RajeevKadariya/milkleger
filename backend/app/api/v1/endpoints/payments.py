"""Customer receipts (payments against invoices or on account)."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Query, status
from sqlalchemy import func, or_, select

from app.api.deps import CurrentUser, DbSession, PaginationDep
from app.core.exceptions import NotFoundError, PermissionError_
from app.models.customer import Customer
from app.models.enums import UserRole
from app.models.sales import Payment
from app.schemas.common import Page
from app.schemas.sales import PaymentCreate, PaymentOut, ReversalRequest
from app.services import sales as sales_service

router = APIRouter(prefix="/payments", tags=["payments"])


def decorate(payment: Payment) -> PaymentOut:
    out = PaymentOut.model_validate(payment)
    out.customer_name = payment.customer.name if payment.customer else None
    out.invoice_number = payment.sale.invoice_number if payment.sale else None
    return out


@router.get("", response_model=Page[PaymentOut], summary="List receipts")
def list_payments(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    customer_id: int | None = None,
    include_reversed: bool = False,
    q: str | None = Query(default=None, description="Search receipt number or customer"),
) -> Page[PaymentOut]:
    stmt = select(Payment).join(Customer, Customer.id == Payment.customer_id)
    if date_from:
        stmt = stmt.where(Payment.payment_date >= date_from)
    if date_to:
        stmt = stmt.where(Payment.payment_date <= date_to)
    if customer_id:
        stmt = stmt.where(Payment.customer_id == customer_id)
    if not include_reversed:
        stmt = stmt.where(Payment.is_reversed.is_(False))
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            or_(func.lower(Payment.receipt_number).like(like), func.lower(Customer.name).like(like))
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(Payment.payment_date.desc(), Payment.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    return Page.build([decorate(p) for p in rows], total, pagination.page, pagination.page_size)


@router.post(
    "", response_model=PaymentOut, status_code=status.HTTP_201_CREATED, summary="Record a receipt"
)
def create_payment(payload: PaymentCreate, db: DbSession, actor: CurrentUser) -> PaymentOut:
    payment = sales_service.create_payment(db, actor=actor, data=payload)
    return decorate(payment)


@router.get("/{payment_id}", response_model=PaymentOut, summary="Get a receipt")
def get_payment(payment_id: int, db: DbSession, _: CurrentUser) -> PaymentOut:
    payment = db.get(Payment, payment_id)
    if payment is None:
        raise NotFoundError(f"receipt {payment_id} not found")
    return decorate(payment)


@router.post(
    "/{payment_id}/reverse", response_model=PaymentOut, summary="Reverse a receipt (admin only)"
)
def reverse_payment(
    payment_id: int, payload: ReversalRequest, db: DbSession, actor: CurrentUser
) -> PaymentOut:
    if actor.role != UserRole.ADMIN:
        raise PermissionError_("Only administrators may reverse receipts.")
    payment = db.get(Payment, payment_id)
    if payment is None:
        raise NotFoundError(f"receipt {payment_id} not found")
    sales_service.reverse_payment(db, actor=actor, payment=payment, reason=payload.reason)
    return decorate(payment)
