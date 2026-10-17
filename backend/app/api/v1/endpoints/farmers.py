"""Farmer (supplier) management and statements."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Query, Request, status
from sqlalchemy import func, or_, select

from app.api.deps import CurrentUser, DbSession, PaginationDep, client_ip
from app.core.exceptions import ConflictError, NotFoundError
from app.db.types import money
from app.models.milk import MilkCollection
from app.models.party import Farmer, FarmerPayment
from app.schemas.common import Message, Page
from app.schemas.milk import MilkCollectionOut
from app.schemas.party import (
    FarmerBalance,
    FarmerCreate,
    FarmerOut,
    FarmerPaymentCreate,
    FarmerPaymentOut,
    FarmerUpdate,
)
from app.services import audit, ledger
from app.services.numbering import format_number

router = APIRouter(prefix="/farmers", tags=["farmers"])


def get_farmer_or_404(db, farmer_id: int) -> Farmer:
    farmer = db.get(Farmer, farmer_id)
    if farmer is None:
        raise NotFoundError(f"farmer {farmer_id} not found")
    return farmer


@router.get("", response_model=Page[FarmerOut], summary="List farmers")
def list_farmers(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    q: str | None = Query(default=None, description="Search code, name, phone or village"),
    village: str | None = None,
    is_active: bool | None = None,
    sort: str = Query(default="name", pattern="^(name|code|created_at)$"),
) -> Page[FarmerOut]:
    stmt = select(Farmer)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Farmer.name).like(like),
                func.lower(Farmer.code).like(like),
                func.lower(func.coalesce(Farmer.phone, "")).like(like),
                func.lower(func.coalesce(Farmer.village, "")).like(like),
            )
        )
    if village:
        stmt = stmt.where(Farmer.village == village)
    if is_active is not None:
        stmt = stmt.where(Farmer.is_active.is_(is_active))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    order = Farmer.code if sort == "code" else (Farmer.created_at.desc() if sort == "created_at" else Farmer.name)
    rows = list(db.scalars(stmt.order_by(order).offset(pagination.offset).limit(pagination.page_size)))
    return Page.build(
        [FarmerOut.model_validate(f) for f in rows], total, pagination.page, pagination.page_size
    )


@router.post(
    "", response_model=FarmerOut, status_code=status.HTTP_201_CREATED, summary="Create a farmer"
)
def create_farmer(
    payload: FarmerCreate, request: Request, db: DbSession, actor: CurrentUser
) -> Farmer:
    data = payload.model_dump()
    code = data.pop("code", None)
    if code:
        code = code.strip().upper()
        if db.scalar(select(Farmer).where(Farmer.code == code)):
            raise ConflictError(f"farmer code {code} is already in use")
    farmer = Farmer(**{**data, "code": code or "TMP"})
    db.add(farmer)
    db.flush()
    if not code:
        farmer.code = format_number("F", farmer.id, width=4)
        db.flush()
    audit.record(
        db,
        actor=actor,
        action="farmer.create",
        entity_type="farmer",
        entity_id=farmer.id,
        summary=f"Added farmer {farmer.name} ({farmer.code})",
        changes={"code": farmer.code, "name": farmer.name, "village": farmer.village},
        ip_address=client_ip(request),
    )
    return farmer


@router.get("/{farmer_id}", response_model=FarmerOut, summary="Get a farmer")
def get_farmer(farmer_id: int, db: DbSession, _: CurrentUser) -> Farmer:
    return get_farmer_or_404(db, farmer_id)


@router.patch("/{farmer_id}", response_model=FarmerOut, summary="Update a farmer")
def update_farmer(
    farmer_id: int, payload: FarmerUpdate, db: DbSession, actor: CurrentUser
) -> Farmer:
    farmer = get_farmer_or_404(db, farmer_id)
    changes = payload.model_dump(exclude_unset=True)
    before = {k: getattr(farmer, k) for k in changes}
    for field, value in changes.items():
        setattr(farmer, field, value)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="farmer.update",
        entity_type="farmer",
        entity_id=farmer.id,
        summary=f"Updated farmer {farmer.name}",
        changes={"before": before, "after": changes},
    )
    return farmer


@router.delete("/{farmer_id}", response_model=Message, summary="Deactivate a farmer")
def deactivate_farmer(farmer_id: int, db: DbSession, actor: CurrentUser) -> Message:
    farmer = get_farmer_or_404(db, farmer_id)
    farmer.is_active = False
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="farmer.deactivate",
        entity_type="farmer",
        entity_id=farmer.id,
        summary=f"Deactivated farmer {farmer.name}",
    )
    return Message(detail=f"{farmer.name} has been deactivated")


@router.get(
    "/{farmer_id}/collections",
    response_model=Page[MilkCollectionOut],
    summary="Milk collection history for a farmer",
)
def farmer_collections(
    farmer_id: int,
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
) -> Page[MilkCollectionOut]:
    get_farmer_or_404(db, farmer_id)
    stmt = select(MilkCollection).where(MilkCollection.farmer_id == farmer_id)
    if date_from:
        stmt = stmt.where(MilkCollection.collection_date >= date_from)
    if date_to:
        stmt = stmt.where(MilkCollection.collection_date <= date_to)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(MilkCollection.collection_date.desc(), MilkCollection.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    items = []
    for c in rows:
        out = MilkCollectionOut.model_validate(c)
        out.farmer_name = c.farmer.name if c.farmer else None
        out.farmer_code = c.farmer.code if c.farmer else None
        items.append(out)
    return Page.build(items, total, pagination.page, pagination.page_size)


@router.get(
    "/{farmer_id}/balance", response_model=FarmerBalance, summary="Amount payable to a farmer"
)
def farmer_balance(farmer_id: int, db: DbSession, _: CurrentUser) -> FarmerBalance:
    get_farmer_or_404(db, farmer_id)
    totals = ledger.farmer_totals(db, farmer_id)
    return FarmerBalance(
        farmer_id=farmer_id,
        total_liters=totals["total_liters"],
        total_amount=totals["total_amount"],
        total_paid=totals["total_paid"],
        balance_payable=totals["balance_payable"],
    )


@router.get("/{farmer_id}/statement", summary="Farmer ledger statement")
def farmer_statement(
    farmer_id: int,
    db: DbSession,
    _: CurrentUser,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
) -> dict:
    farmer = get_farmer_or_404(db, farmer_id)
    data = ledger.farmer_statement(db, farmer_id, date_from, date_to)
    return {
        "farmer": FarmerOut.model_validate(farmer).model_dump(mode="json"),
        "lines": [dict(line) for line in data["lines"]],
        "closing_balance": data["closing_balance"],
    }


@router.get(
    "/{farmer_id}/payments",
    response_model=Page[FarmerPaymentOut],
    summary="Payments made to a farmer",
)
def farmer_payments(
    farmer_id: int, db: DbSession, _: CurrentUser, pagination: PaginationDep
) -> Page[FarmerPaymentOut]:
    get_farmer_or_404(db, farmer_id)
    stmt = select(FarmerPayment).where(FarmerPayment.farmer_id == farmer_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(FarmerPayment.payment_date.desc()).offset(pagination.offset).limit(pagination.page_size)
        )
    )
    items = []
    for p in rows:
        out = FarmerPaymentOut.model_validate(p)
        out.farmer_name = p.farmer.name if p.farmer else None
        items.append(out)
    return Page.build(items, total, pagination.page, pagination.page_size)


@router.post(
    "/{farmer_id}/payments",
    response_model=FarmerPaymentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Pay a farmer",
)
def pay_farmer(
    farmer_id: int,
    payload: FarmerPaymentCreate,
    db: DbSession,
    actor: CurrentUser,
) -> FarmerPaymentOut:
    farmer = get_farmer_or_404(db, farmer_id)
    if payload.farmer_id != farmer_id:
        raise ConflictError("farmer id in the request body does not match the URL")
    balances = ledger.farmer_totals(db, farmer_id)
    if money(payload.amount) > balances["balance_payable"]:
        raise ConflictError(
            f"payment exceeds the payable balance of {balances['balance_payable']}",
            details={"balance_payable": str(balances["balance_payable"])},
        )
    payment = FarmerPayment(
        farmer_id=farmer_id,
        amount=money(payload.amount),
        payment_date=payload.payment_date,
        method=payload.method,
        reference=payload.reference,
        notes=payload.notes,
        created_by_id=actor.id,
    )
    db.add(payment)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="farmer_payment.create",
        entity_type="farmer_payment",
        entity_id=payment.id,
        summary=f"Paid {payment.amount} to {farmer.name}",
        changes={
            "farmer_id": farmer_id,
            "amount": payment.amount,
            "method": payment.method.value,
            "payment_date": payment.payment_date,
        },
    )
    out = FarmerPaymentOut.model_validate(payment)
    out.farmer_name = farmer.name
    return out
