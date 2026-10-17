"""Production batches: raw materials in, finished goods out, waste recorded."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Query, status
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession, PaginationDep
from app.core.exceptions import NotFoundError, PermissionError_
from app.models.enums import BatchStatus, UserRole
from app.models.production import ProductionBatch
from app.schemas.common import Page
from app.schemas.production import ProductionBatchCreate, ProductionBatchOut
from app.schemas.sales import ReversalRequest
from app.services import production as production_service

router = APIRouter(prefix="/production-batches", tags=["production"])


def decorate(batch: ProductionBatch) -> ProductionBatchOut:
    out = ProductionBatchOut.model_validate(batch)
    out.output_product_name = batch.output_product.name if batch.output_product else None
    for item_out, item in zip(out.inputs, batch.inputs, strict=False):
        item_out.product_name = item.product.name if item.product else None
    return out


@router.get("", response_model=Page[ProductionBatchOut], summary="List production batches")
def list_batches(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    status_filter: BatchStatus | None = Query(default=None, alias="status"),
    output_product_id: int | None = None,
    q: str | None = Query(default=None, description="Search batch code"),
) -> Page[ProductionBatchOut]:
    stmt = select(ProductionBatch)
    if date_from:
        stmt = stmt.where(ProductionBatch.production_date >= date_from)
    if date_to:
        stmt = stmt.where(ProductionBatch.production_date <= date_to)
    if status_filter:
        stmt = stmt.where(ProductionBatch.status == status_filter)
    if output_product_id:
        stmt = stmt.where(ProductionBatch.output_product_id == output_product_id)
    if q:
        stmt = stmt.where(func.lower(ProductionBatch.batch_code).like(f"%{q.lower()}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(ProductionBatch.production_date.desc(), ProductionBatch.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    return Page.build([decorate(b) for b in rows], total, pagination.page, pagination.page_size)


@router.post(
    "",
    response_model=ProductionBatchOut,
    status_code=status.HTTP_201_CREATED,
    summary="Create a batch (optionally completing it immediately)",
)
def create_batch(
    payload: ProductionBatchCreate,
    db: DbSession,
    actor: CurrentUser,
    complete: bool = Query(default=True, description="Consume inputs and produce output now"),
) -> ProductionBatchOut:
    batch = production_service.create_batch(db, actor=actor, data=payload, complete=complete)
    return decorate(batch)


@router.get("/{batch_id}", response_model=ProductionBatchOut, summary="Get a batch")
def get_batch(batch_id: int, db: DbSession, _: CurrentUser) -> ProductionBatchOut:
    batch = db.get(ProductionBatch, batch_id)
    if batch is None:
        raise NotFoundError(f"production batch {batch_id} not found")
    return decorate(batch)


@router.post(
    "/{batch_id}/complete",
    response_model=ProductionBatchOut,
    summary="Consume inputs and create finished stock",
)
def complete_batch(batch_id: int, db: DbSession, actor: CurrentUser) -> ProductionBatchOut:
    batch = db.get(ProductionBatch, batch_id)
    if batch is None:
        raise NotFoundError(f"production batch {batch_id} not found")
    production_service.complete_batch(db, actor=actor, batch=batch)
    db.refresh(batch)
    return decorate(batch)


@router.post(
    "/{batch_id}/reverse",
    response_model=ProductionBatchOut,
    summary="Reverse a batch (admin only)",
)
def reverse_batch(
    batch_id: int, payload: ReversalRequest, db: DbSession, actor: CurrentUser
) -> ProductionBatchOut:
    if actor.role != UserRole.ADMIN:
        raise PermissionError_("Only administrators may reverse production batches.")
    batch = db.get(ProductionBatch, batch_id)
    if batch is None:
        raise NotFoundError(f"production batch {batch_id} not found")
    production_service.reverse_batch(db, actor=actor, batch=batch, reason=payload.reason)
    db.refresh(batch)
    return decorate(batch)
