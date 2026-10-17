"""Sales invoices and their lifecycle."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Query, status
from sqlalchemy import func, or_, select

from app.api.deps import CurrentUser, DbSession, PaginationDep
from app.core.exceptions import NotFoundError, PermissionError_
from app.models.enums import DocumentStatus, SaleType
from app.models.sales import Sale
from app.models.user import User
from app.schemas.common import Page
from app.schemas.sales import ReversalRequest, SaleCreate, SaleOut
from app.services import sales as sales_service

router = APIRouter(prefix="/sales", tags=["sales"])


def decorate(sale: Sale) -> SaleOut:
    out = SaleOut.model_validate(sale)
    out.customer_name = sale.customer.name if sale.customer else None
    out.gross_profit = sale.gross_profit
    # The ORM stores only product_id, so `model_validate` leaves these null.
    # Fill them from the eagerly-joined product (mirrors production.py).
    for item_out, item in zip(out.items, sale.items, strict=False):
        item_out.product_name = item.product.name if item.product else None
        item_out.product_unit = item.product.unit.value if item.product else None
    return out


@router.get("", response_model=Page[SaleOut], summary="List invoices")
def list_sales(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    customer_id: int | None = None,
    sale_type: SaleType | None = None,
    status_filter: DocumentStatus | None = Query(default=None, alias="status"),
    unpaid_only: bool = False,
    q: str | None = Query(default=None, description="Search invoice number or customer name"),
) -> Page[SaleOut]:
    from app.models.customer import Customer

    stmt = select(Sale).join(Customer, Customer.id == Sale.customer_id)
    if date_from:
        stmt = stmt.where(Sale.sale_date >= date_from)
    if date_to:
        stmt = stmt.where(Sale.sale_date <= date_to)
    if customer_id:
        stmt = stmt.where(Sale.customer_id == customer_id)
    if sale_type:
        stmt = stmt.where(Sale.sale_type == sale_type)
    if status_filter:
        stmt = stmt.where(Sale.status == status_filter)
    if unpaid_only:
        stmt = stmt.where(Sale.balance_due > 0, Sale.status == DocumentStatus.POSTED)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            or_(func.lower(Sale.invoice_number).like(like), func.lower(Customer.name).like(like))
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(Sale.sale_date.desc(), Sale.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    return Page.build([decorate(s) for s in rows], total, pagination.page, pagination.page_size)


@router.post(
    "", response_model=SaleOut, status_code=status.HTTP_201_CREATED, summary="Create an invoice"
)
def create_sale(payload: SaleCreate, db: DbSession, actor: CurrentUser) -> SaleOut:
    sale = sales_service.create_sale(db, actor=actor, data=payload)
    return decorate(sale)


@router.get("/{sale_id}", response_model=SaleOut, summary="Get an invoice (printable)")
def get_sale(sale_id: int, db: DbSession, _: CurrentUser) -> SaleOut:
    sale = db.get(Sale, sale_id)
    if sale is None:
        raise NotFoundError(f"invoice {sale_id} not found")
    return decorate(sale)


@router.get("/{sale_id}/print", response_model=SaleOut, summary="Invoice data for printing")
def print_sale(sale_id: int, db: DbSession, user: CurrentUser) -> SaleOut:
    return get_sale(sale_id, db, user)


def _require_financial_role(user: User) -> None:
    from app.models.enums import UserRole

    if user.role != UserRole.ADMIN:
        raise PermissionError_(
            "Only administrators may reverse financial documents. Ask an admin for a correction."
        )


@router.post("/{sale_id}/reverse", response_model=SaleOut, summary="Void an invoice (admin only)")
def reverse_sale(
    sale_id: int, payload: ReversalRequest, db: DbSession, actor: CurrentUser
) -> SaleOut:
    _require_financial_role(actor)
    sale = db.get(Sale, sale_id)
    if sale is None:
        raise NotFoundError(f"invoice {sale_id} not found")
    sales_service.reverse_sale(db, actor=actor, sale=sale, reason=payload.reason)
    return decorate(sale)
