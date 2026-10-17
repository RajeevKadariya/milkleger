"""Customer management, receivables and statements."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Query, Request, status
from sqlalchemy import func, or_, select

from app.api.deps import CurrentUser, DbSession, PaginationDep, client_ip
from app.core.exceptions import ConflictError, NotFoundError
from app.models.customer import Customer
from app.models.enums import DocumentStatus
from app.models.sales import Payment, Sale
from app.schemas.common import Message, Page
from app.schemas.party import (
    CustomerBalance,
    CustomerCreate,
    CustomerOut,
    CustomerStatement,
    CustomerStatementLine,
    CustomerUpdate,
)
from app.schemas.sales import PaymentOut, SaleOut
from app.services import audit, ledger
from app.services.numbering import format_number

router = APIRouter(prefix="/customers", tags=["customers"])


def get_customer_or_404(db, customer_id: int) -> Customer:
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise NotFoundError(f"customer {customer_id} not found")
    return customer


@router.get("", response_model=Page[CustomerOut], summary="List customers")
def list_customers(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    q: str | None = Query(default=None, description="Search code, name or phone"),
    is_active: bool | None = None,
    is_walk_in: bool | None = None,
    sort: str = Query(default="name", pattern="^(name|code|created_at)$"),
) -> Page[CustomerOut]:
    stmt = select(Customer)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Customer.name).like(like),
                func.lower(Customer.code).like(like),
                func.lower(func.coalesce(Customer.phone, "")).like(like),
            )
        )
    if is_active is not None:
        stmt = stmt.where(Customer.is_active.is_(is_active))
    if is_walk_in is not None:
        stmt = stmt.where(Customer.is_walk_in.is_(is_walk_in))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    order = (
        Customer.code
        if sort == "code"
        else (Customer.created_at.desc() if sort == "created_at" else Customer.name)
    )
    rows = list(db.scalars(stmt.order_by(order).offset(pagination.offset).limit(pagination.page_size)))
    return Page.build(
        [CustomerOut.model_validate(c) for c in rows], total, pagination.page, pagination.page_size
    )


@router.post(
    "", response_model=CustomerOut, status_code=status.HTTP_201_CREATED, summary="Create a customer"
)
def create_customer(
    payload: CustomerCreate, request: Request, db: DbSession, actor: CurrentUser
) -> Customer:
    data = payload.model_dump()
    code = data.pop("code", None)
    if code:
        code = code.strip().upper()
        if db.scalar(select(Customer).where(Customer.code == code)):
            raise ConflictError(f"customer code {code} is already in use")
    customer = Customer(**{**data, "code": code or "TMP"})
    db.add(customer)
    db.flush()
    if not code:
        customer.code = format_number("C", customer.id, width=4)
        db.flush()
    audit.record(
        db,
        actor=actor,
        action="customer.create",
        entity_type="customer",
        entity_id=customer.id,
        summary=f"Added customer {customer.name} ({customer.code})",
        changes={"code": customer.code, "credit_limit": customer.credit_limit},
        ip_address=client_ip(request),
    )
    return customer


@router.get("/{customer_id}", response_model=CustomerOut, summary="Get a customer")
def get_customer(customer_id: int, db: DbSession, _: CurrentUser) -> Customer:
    return get_customer_or_404(db, customer_id)


@router.patch("/{customer_id}", response_model=CustomerOut, summary="Update a customer")
def update_customer(
    customer_id: int, payload: CustomerUpdate, db: DbSession, actor: CurrentUser
) -> Customer:
    customer = get_customer_or_404(db, customer_id)
    changes = payload.model_dump(exclude_unset=True)
    before = {k: getattr(customer, k) for k in changes}
    for field, value in changes.items():
        setattr(customer, field, value)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="customer.update",
        entity_type="customer",
        entity_id=customer.id,
        summary=f"Updated customer {customer.name}",
        changes={"before": before, "after": changes},
    )
    return customer


@router.delete("/{customer_id}", response_model=Message, summary="Deactivate a customer")
def deactivate_customer(customer_id: int, db: DbSession, actor: CurrentUser) -> Message:
    customer = get_customer_or_404(db, customer_id)
    balances = ledger.customer_totals(db, customer_id)
    if balances["balance_due"] > 0:
        raise ConflictError(
            f"{customer.name} still owes {balances['balance_due']}; settle the balance first"
        )
    customer.is_active = False
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="customer.deactivate",
        entity_type="customer",
        entity_id=customer.id,
        summary=f"Deactivated customer {customer.name}",
    )
    return Message(detail=f"{customer.name} has been deactivated")


@router.get(
    "/{customer_id}/balance", response_model=CustomerBalance, summary="Outstanding balance"
)
def customer_balance(customer_id: int, db: DbSession, _: CurrentUser) -> CustomerBalance:
    get_customer_or_404(db, customer_id)
    totals = ledger.customer_totals(db, customer_id)
    return CustomerBalance(customer_id=customer_id, **totals)


@router.get("/{customer_id}/statement", response_model=CustomerStatement, summary="Ledger statement")
def customer_statement(
    customer_id: int,
    db: DbSession,
    _: CurrentUser,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
) -> CustomerStatement:
    customer = get_customer_or_404(db, customer_id)
    data = ledger.customer_statement(db, customer_id, date_from, date_to)
    return CustomerStatement(
        customer=CustomerOut.model_validate(customer),
        opening_balance=data["opening_balance"],
        closing_balance=data["closing_balance"],
        lines=[CustomerStatementLine(**line) for line in data["lines"]],
        totals=CustomerBalance(customer_id=customer_id, **data["totals"]),
    )


@router.get("/{customer_id}/sales", response_model=Page[SaleOut], summary="Invoices for a customer")
def customer_sales(
    customer_id: int, db: DbSession, _: CurrentUser, pagination: PaginationDep
) -> Page[SaleOut]:
    get_customer_or_404(db, customer_id)
    stmt = select(Sale).where(Sale.customer_id == customer_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(Sale.sale_date.desc(), Sale.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    items = []
    for sale in rows:
        out = SaleOut.model_validate(sale)
        out.customer_name = sale.customer.name if sale.customer else None
        out.gross_profit = sale.gross_profit
        out.items = []
        items.append(out)
    return Page.build(items, total, pagination.page, pagination.page_size)


@router.get(
    "/{customer_id}/payments",
    response_model=Page[PaymentOut],
    summary="Receipts from a customer",
)
def customer_payments(
    customer_id: int, db: DbSession, _: CurrentUser, pagination: PaginationDep
) -> Page[PaymentOut]:
    get_customer_or_404(db, customer_id)
    stmt = select(Payment).where(Payment.customer_id == customer_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(Payment.payment_date.desc(), Payment.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    items = []
    for p in rows:
        out = PaymentOut.model_validate(p)
        out.customer_name = p.customer.name if p.customer else None
        out.invoice_number = p.sale.invoice_number if p.sale else None
        items.append(out)
    return Page.build(items, total, pagination.page, pagination.page_size)


__all__ = ["router", "get_customer_or_404", "DocumentStatus"]
