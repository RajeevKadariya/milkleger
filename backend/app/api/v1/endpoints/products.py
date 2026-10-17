"""Product catalogue, inventory positions and stock movements."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from fastapi import APIRouter, Query, Request, status
from sqlalchemy import func, or_, select

from app.api.deps import CurrentUser, DbSession, PaginationDep, client_ip
from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.db.types import money, qty
from app.models.enums import MovementType, ProductCategory
from app.models.inventory import InventoryMovement
from app.models.product import InventoryItem, Product
from app.schemas.common import Message, Page
from app.schemas.product import (
    InventoryRow,
    MovementOut,
    ProductCreate,
    ProductOut,
    ProductUpdate,
    StockAdjustment,
)
from app.services import audit, inventory
from app.services.numbering import format_number

router = APIRouter(prefix="/products", tags=["products"])

ALLOWED_ADJUSTMENT_TYPES = {
    MovementType.ADJUSTMENT,
    MovementType.OPENING,
    MovementType.PURCHASE,
    MovementType.SPOILAGE,
}


def get_product_or_404(db, product_id: int) -> Product:
    product = db.get(Product, product_id)
    if product is None:
        raise NotFoundError(f"product {product_id} not found")
    return product


def _to_out(product: Product) -> ProductOut:
    out = ProductOut.model_validate(product)
    item = product.inventory
    if item is not None:
        out.quantity_on_hand = qty(item.quantity_on_hand)
        out.average_cost = money(item.average_cost)
        out.stock_value = item.stock_value
        out.is_low_stock = bool(
            qty(product.reorder_level) > 0
            and qty(item.quantity_on_hand) <= qty(product.reorder_level)
        )
    return out


@router.get("", response_model=Page[ProductOut], summary="List products")
def list_products(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    q: str | None = Query(default=None, description="Search SKU or name"),
    category: ProductCategory | None = None,
    is_active: bool | None = None,
    low_stock_only: bool = False,
    sellable_only: bool = False,
) -> Page[ProductOut]:
    stmt = select(Product).outerjoin(InventoryItem, InventoryItem.product_id == Product.id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Product.name).like(like), func.lower(Product.sku).like(like)))
    if category:
        stmt = stmt.where(Product.category == category)
    if is_active is not None:
        stmt = stmt.where(Product.is_active.is_(is_active))
    if sellable_only:
        stmt = stmt.where(Product.is_sellable.is_(True))
    if low_stock_only:
        stmt = stmt.where(
            Product.reorder_level > 0,
            func.coalesce(InventoryItem.quantity_on_hand, 0) <= Product.reorder_level,
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(stmt.order_by(Product.name).offset(pagination.offset).limit(pagination.page_size))
    )
    return Page.build([_to_out(p) for p in rows], total, pagination.page, pagination.page_size)


@router.post(
    "", response_model=ProductOut, status_code=status.HTTP_201_CREATED, summary="Create a product"
)
def create_product(
    payload: ProductCreate, request: Request, db: DbSession, actor: CurrentUser
) -> ProductOut:
    data = payload.model_dump()
    opening = qty(data.pop("opening_stock", Decimal("0")))
    sku = data.pop("sku", None)
    if sku:
        sku = sku.strip().upper()
        if db.scalar(select(Product).where(Product.sku == sku)):
            raise ConflictError(f"SKU {sku} is already in use")
    product = Product(**{**data, "sku": sku or "TMP"})
    db.add(product)
    db.flush()
    if not sku:
        product.sku = format_number("PRD", product.id, width=4)
        db.flush()

    inventory.get_or_create_inventory(db, product.id)

    if opening > 0:
        inventory.receive_stock(
            db,
            product.id,
            opening,
            unit_cost=product.cost_price,
            movement_type=MovementType.OPENING,
            occurred_on=dt.date.today(),
            reference_type="product",
            reference_id=product.id,
            notes="Opening stock",
            actor_id=actor.id,
        )

    audit.record(
        db,
        actor=actor,
        action="product.create",
        entity_type="product",
        entity_id=product.id,
        summary=f"Created product {product.name} ({product.sku})",
        changes={
            "sku": product.sku,
            "category": product.category.value,
            "unit_price": product.unit_price,
            "opening_stock": opening,
        },
        ip_address=client_ip(request),
    )
    db.refresh(product)
    return _to_out(product)


@router.get("/{product_id}", response_model=ProductOut, summary="Get a product")
def get_product(product_id: int, db: DbSession, _: CurrentUser) -> ProductOut:
    return _to_out(get_product_or_404(db, product_id))


@router.patch("/{product_id}", response_model=ProductOut, summary="Update a product")
def update_product(
    product_id: int, payload: ProductUpdate, db: DbSession, actor: CurrentUser
) -> ProductOut:
    product = get_product_or_404(db, product_id)
    changes = payload.model_dump(exclude_unset=True)
    before = {k: getattr(product, k) for k in changes}
    for field, value in changes.items():
        setattr(product, field, value)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="product.update",
        entity_type="product",
        entity_id=product.id,
        summary=f"Updated product {product.name}",
        changes={"before": before, "after": changes},
    )
    return _to_out(product)


@router.delete("/{product_id}", response_model=Message, summary="Deactivate a product")
def deactivate_product(product_id: int, db: DbSession, actor: CurrentUser) -> Message:
    product = get_product_or_404(db, product_id)
    item = product.inventory
    if item is not None and qty(item.quantity_on_hand) != 0:
        raise ConflictError(
            f"{product.name} still has {item.quantity_on_hand} in stock; "
            "adjust the stock to zero before deactivating"
        )
    product.is_active = False
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="product.deactivate",
        entity_type="product",
        entity_id=product.id,
        summary=f"Deactivated product {product.name}",
    )
    return Message(detail=f"{product.name} has been deactivated")


@router.post(
    "/{product_id}/adjust",
    response_model=MovementOut,
    status_code=status.HTTP_201_CREATED,
    summary="Adjust stock (count variance, spoilage, purchase)",
)
def adjust_stock(
    product_id: int, payload: StockAdjustment, db: DbSession, actor: CurrentUser
) -> MovementOut:
    product = get_product_or_404(db, product_id)
    if payload.movement_type not in ALLOWED_ADJUSTMENT_TYPES:
        raise ValidationError(
            f"movement type must be one of {sorted(t.value for t in ALLOWED_ADJUSTMENT_TYPES)}"
        )
    delta = qty(payload.quantity_delta)
    if delta == 0:
        raise ValidationError("quantity_delta must not be zero")
    if payload.movement_type not in {MovementType.ADJUSTMENT, MovementType.SPOILAGE} and delta < 0:
        raise ValidationError("use spoilage or a negative adjustment to reduce stock")

    occurred = payload.occurred_on or dt.date.today()
    movement = inventory.apply_movement(
        db,
        product_id=product.id,
        movement_type=payload.movement_type,
        quantity_delta=delta,
        unit_cost=payload.unit_cost if payload.unit_cost is not None else None,
        occurred_on=occurred,
        reference_type="manual",
        notes=payload.reason,
        actor_id=actor.id,
    )
    audit.record(
        db,
        actor=actor,
        action="inventory.adjust",
        entity_type="product",
        entity_id=product.id,
        summary=f"{payload.movement_type.value} {delta} {product.unit.value} of {product.name}: {payload.reason}",
        changes={
            "quantity_delta": delta,
            "balance_after": movement.balance_after,
            "reason": payload.reason,
            "movement_type": payload.movement_type.value,
        },
    )
    out = MovementOut.model_validate(movement)
    out.product_name = product.name
    return out


@router.get(
    "/{product_id}/movements",
    response_model=Page[MovementOut],
    summary="Stock movement history for a product",
)
def product_movements(
    product_id: int,
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    movement_type: MovementType | None = None,
) -> Page[MovementOut]:
    product = get_product_or_404(db, product_id)
    stmt = select(InventoryMovement).where(InventoryMovement.product_id == product_id)
    if date_from:
        stmt = stmt.where(InventoryMovement.occurred_on >= date_from)
    if date_to:
        stmt = stmt.where(InventoryMovement.occurred_on <= date_to)
    if movement_type:
        stmt = stmt.where(InventoryMovement.movement_type == movement_type)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(InventoryMovement.id.desc())
            .offset(pagination.offset)
            .limit(pagination.page_size)
        )
    )
    items = []
    for m in rows:
        out = MovementOut.model_validate(m)
        out.product_name = product.name
        items.append(out)
    return Page.build(items, total, pagination.page, pagination.page_size)


__all__ = ["router", "InventoryRow"]
