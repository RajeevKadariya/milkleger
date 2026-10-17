"""Inventory positions and the global movement ledger."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Query
from sqlalchemy import case, func, or_, select

from app.api.deps import CurrentUser, DbSession, PaginationDep
from app.db.types import money, qty
from app.models.enums import MovementType, ProductCategory
from app.models.inventory import InventoryMovement
from app.models.product import InventoryItem, Product
from app.schemas.common import Page
from app.schemas.product import InventoryRow, MovementOut

router = APIRouter(prefix="/inventory", tags=["inventory"])


@router.get("", response_model=Page[InventoryRow], summary="Current stock by product")
def list_inventory(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    q: str | None = Query(default=None, description="Search SKU or name"),
    category: ProductCategory | None = None,
    low_stock_only: bool = False,
    include_zero: bool = True,
) -> Page[InventoryRow]:
    stmt = select(Product, InventoryItem).join(
        InventoryItem, InventoryItem.product_id == Product.id
    )
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Product.name).like(like), func.lower(Product.sku).like(like)))
    if category:
        stmt = stmt.where(Product.category == category)
    if low_stock_only:
        stmt = stmt.where(
            Product.reorder_level > 0,
            InventoryItem.quantity_on_hand <= Product.reorder_level,
        )
    if not include_zero:
        stmt = stmt.where(InventoryItem.quantity_on_hand > 0)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.execute(
        stmt.order_by(Product.name).offset(pagination.offset).limit(pagination.page_size)
    ).all()

    items = [
        InventoryRow(
            product_id=p.id,
            sku=p.sku,
            name=p.name,
            category=p.category,
            unit=p.unit,
            quantity_on_hand=qty(i.quantity_on_hand),
            average_cost=money(i.average_cost),
            stock_value=i.stock_value,
            reorder_level=qty(p.reorder_level),
            is_low_stock=bool(
                qty(p.reorder_level) > 0 and qty(i.quantity_on_hand) <= qty(p.reorder_level)
            ),
            unit_price=money(p.unit_price),
        )
        for p, i in rows
    ]
    return Page.build(items, total, pagination.page, pagination.page_size)


@router.get("/summary", summary="Inventory valuation summary")
def inventory_summary(db: DbSession, _: CurrentUser) -> dict:
    totals = db.execute(
        select(
            func.coalesce(func.sum(InventoryItem.quantity_on_hand * InventoryItem.average_cost), 0),
            func.count(InventoryItem.id),
            func.coalesce(
                func.sum(
                    case(
                        (
                            (Product.reorder_level > 0)
                            & (InventoryItem.quantity_on_hand <= Product.reorder_level),
                            1,
                        ),
                        else_=0,
                    )
                ),
                0,
            ),
        )
        .select_from(InventoryItem)
        .join(Product, Product.id == InventoryItem.product_id)
    ).one()
    by_category = db.execute(
        select(
            Product.category,
            func.coalesce(func.sum(InventoryItem.quantity_on_hand), 0),
            func.coalesce(
                func.sum(InventoryItem.quantity_on_hand * InventoryItem.average_cost), 0
            ),
        )
        .select_from(InventoryItem)
        .join(Product, Product.id == InventoryItem.product_id)
        .group_by(Product.category)
    ).all()
    return {
        "stock_value": money(totals[0]),
        "product_count": int(totals[1]),
        "low_stock_count": int(totals[2]),
        "by_category": [
            {
                "category": row[0].value if hasattr(row[0], "value") else str(row[0]),
                "quantity": qty(row[1]),
                "value": money(row[2]),
            }
            for row in by_category
        ],
    }


@router.get("/movements", response_model=Page[MovementOut], summary="Stock movement ledger")
def list_movements(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    product_id: int | None = None,
    movement_type: MovementType | None = None,
    q: str | None = Query(default=None, description="Search product name or SKU"),
    reference_type: str | None = None,
) -> Page[MovementOut]:
    stmt = select(InventoryMovement).join(Product, Product.id == InventoryMovement.product_id)
    if date_from:
        stmt = stmt.where(InventoryMovement.occurred_on >= date_from)
    if date_to:
        stmt = stmt.where(InventoryMovement.occurred_on <= date_to)
    if product_id:
        stmt = stmt.where(InventoryMovement.product_id == product_id)
    if movement_type:
        stmt = stmt.where(InventoryMovement.movement_type == movement_type)
    if reference_type:
        stmt = stmt.where(InventoryMovement.reference_type == reference_type)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Product.name).like(like), func.lower(Product.sku).like(like)))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(InventoryMovement.occurred_on.desc(), InventoryMovement.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    items = []
    for m in rows:
        out = MovementOut.model_validate(m)
        out.product_name = m.product.name if m.product else None
        items.append(out)
    return Page.build(items, total, pagination.page, pagination.page_size)
