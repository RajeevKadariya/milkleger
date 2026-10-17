"""Milk collection endpoints (morning / evening procurement)."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Query, status
from sqlalchemy import func, or_, select

from app.api.deps import CurrentUser, DbSession, PaginationDep
from app.core.exceptions import NotFoundError
from app.models.enums import Shift
from app.models.milk import MilkCollection
from app.models.party import Farmer
from app.schemas.common import Page
from app.schemas.milk import (
    MilkCollectionCreate,
    MilkCollectionOut,
    MilkCollectionUpdate,
    MilkSummary,
)
from app.schemas.sales import ReversalRequest
from app.services import milk as milk_service

router = APIRouter(prefix="/milk-collections", tags=["milk-collections"])


def _decorate(c: MilkCollection) -> MilkCollectionOut:
    out = MilkCollectionOut.model_validate(c)
    out.farmer_name = c.farmer.name if c.farmer else None
    out.farmer_code = c.farmer.code if c.farmer else None
    return out


@router.get("", response_model=Page[MilkCollectionOut], summary="List milk collections")
def list_collections(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    shift: Shift | None = None,
    farmer_id: int | None = None,
    q: str | None = Query(default=None, description="Search farmer name or code"),
    include_reversed: bool = False,
) -> Page[MilkCollectionOut]:
    stmt = select(MilkCollection).join(MilkCollection.farmer)
    if date_from:
        stmt = stmt.where(MilkCollection.collection_date >= date_from)
    if date_to:
        stmt = stmt.where(MilkCollection.collection_date <= date_to)
    if shift:
        stmt = stmt.where(MilkCollection.shift == shift)
    if farmer_id:
        stmt = stmt.where(MilkCollection.farmer_id == farmer_id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            or_(func.lower(Farmer.name).like(like), func.lower(Farmer.code).like(like))
        )
    if not include_reversed:
        stmt = stmt.where(MilkCollection.is_reversed.is_(False))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(MilkCollection.collection_date.desc(), MilkCollection.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    return Page.build(
        [_decorate(c) for c in rows], total, pagination.page, pagination.page_size
    )


@router.get("/summary", response_model=MilkSummary, summary="Procurement summary for a period")
def collection_summary(
    db: DbSession,
    _: CurrentUser,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
) -> MilkSummary:
    today = dt.date.today()
    date_to = date_to or today
    date_from = date_from or date_to
    return MilkSummary(**milk_service.summary(db, date_from, date_to))


@router.post(
    "",
    response_model=MilkCollectionOut,
    status_code=status.HTTP_201_CREATED,
    summary="Record a milk collection",
)
def create_collection(
    payload: MilkCollectionCreate, db: DbSession, actor: CurrentUser
) -> MilkCollectionOut:
    collection = milk_service.create_collection(db, actor=actor, data=payload)
    return _decorate(collection)


@router.get("/{collection_id}", response_model=MilkCollectionOut, summary="Get one entry")
def get_collection(collection_id: int, db: DbSession, _: CurrentUser) -> MilkCollectionOut:
    collection = db.get(MilkCollection, collection_id)
    if collection is None:
        raise NotFoundError(f"milk collection {collection_id} not found")
    return _decorate(collection)


@router.patch("/{collection_id}", response_model=MilkCollectionOut, summary="Correct an entry")
def update_collection(
    collection_id: int, payload: MilkCollectionUpdate, db: DbSession, actor: CurrentUser
) -> MilkCollectionOut:
    from app.core.exceptions import ConflictError
    from app.db.types import money, qty
    from app.services import audit

    collection = db.get(MilkCollection, collection_id)
    if collection is None:
        raise NotFoundError(f"milk collection {collection_id} not found")
    if collection.is_reversed:
        raise ConflictError("a reversed entry cannot be edited")

    changes = payload.model_dump(exclude_unset=True)
    before = {
        "quantity_liters": collection.quantity_liters,
        "rate_per_liter": collection.rate_per_liter,
        "amount": collection.amount,
        "collection_date": collection.collection_date,
        "shift": collection.shift.value,
    }
    for field, value in changes.items():
        if field == "shift" and value is not None:
            value = Shift(value) if not isinstance(value, Shift) else value
        setattr(collection, field, value)
    collection.quantity_liters = qty(collection.quantity_liters)
    collection.rate_per_liter = money(collection.rate_per_liter)
    collection.amount = money(collection.quantity_liters * collection.rate_per_liter)
    db.flush()

    audit.record(
        db,
        actor=actor,
        action="milk_collection.update",
        entity_type="milk_collection",
        entity_id=collection.id,
        summary=f"Corrected collection #{collection.id}",
        changes={
            "before": before,
            "after": {
                "quantity_liters": collection.quantity_liters,
                "rate_per_liter": collection.rate_per_liter,
                "amount": collection.amount,
                "collection_date": collection.collection_date,
                "shift": collection.shift.value,
            },
        },
    )
    return _decorate(collection)


@router.post(
    "/{collection_id}/reverse",
    response_model=MilkCollectionOut,
    summary="Reverse an entry (keeps the record)",
)
def reverse_collection(
    collection_id: int, payload: ReversalRequest, db: DbSession, actor: CurrentUser
) -> MilkCollectionOut:
    collection = db.get(MilkCollection, collection_id)
    if collection is None:
        raise NotFoundError(f"milk collection {collection_id} not found")
    milk_service.reverse_collection(db, actor=actor, collection=collection, reason=payload.reason)
    return _decorate(collection)


__all__ = ["router"]
