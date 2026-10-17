"""Stock ledger.

The single invariant enforced here: **stock only moves through this module**,
and every movement writes an append-only :class:`InventoryMovement` row.

Concurrency strategy
--------------------
1. On PostgreSQL the inventory row is locked with ``SELECT ... FOR UPDATE``,
   so concurrent writers serialise.
2. Independently of that, the write is a compare-and-swap::

       UPDATE inventory_items
          SET quantity_on_hand = :new_qty, ...
        WHERE id = :id AND quantity_on_hand = :expected_qty

   If another transaction slipped in between, ``rowcount`` is 0 and the whole
   read-modify-write is retried from a fresh read.  On SQLite (which has no
   row locks) this single UPDATE is what prevents overselling, because SQLite
   serialises writers at the database level.
"""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.db.session import supports_row_locking
from app.db.types import money, qty
from app.models.enums import MovementType
from app.models.inventory import InventoryMovement
from app.models.product import InventoryItem, Product

_MAX_RETRIES = 5


def get_or_create_inventory(db: Session, product_id: int) -> InventoryItem:
    item = db.scalar(select(InventoryItem).where(InventoryItem.product_id == product_id))
    if item is None:
        if db.get(Product, product_id) is None:
            raise NotFoundError(f"product {product_id} not found")
        item = InventoryItem(
            product_id=product_id,
            quantity_on_hand=Decimal("0.000"),
            average_cost=Decimal("0.00"),
        )
        db.add(item)
        db.flush()
    return item


def lock_inventory(db: Session, product_id: int) -> InventoryItem:
    """Read the inventory row, taking a write lock where the dialect supports it."""
    stmt = select(InventoryItem).where(InventoryItem.product_id == product_id)
    if supports_row_locking():
        stmt = stmt.with_for_update()
    item = db.scalar(stmt)
    if item is None:
        item = get_or_create_inventory(db, product_id)
        if supports_row_locking():
            item = db.scalar(stmt)
    return item


def apply_movement(
    db: Session,
    *,
    product_id: int,
    movement_type: MovementType,
    quantity_delta: Decimal,
    unit_cost: Decimal | None = None,
    occurred_on: dt.date | None = None,
    reference_type: str | None = None,
    reference_id: int | None = None,
    notes: str | None = None,
    actor_id: int | None = None,
    allow_negative: bool = False,
) -> InventoryMovement:
    """Post one stock movement and return the ledger row."""
    delta = qty(quantity_delta)
    if delta == 0:
        raise ValueError("quantity_delta must not be zero")
    occurred_on = occurred_on or dt.date.today()

    for attempt in range(_MAX_RETRIES):
        item = lock_inventory(db, product_id)
        current_qty = qty(item.quantity_on_hand)
        current_avg = money(item.average_cost)
        new_qty = qty(current_qty + delta)

        if new_qty < 0 and not allow_negative:
            raise _insufficient(db, product_id, current_qty, delta)

        # --- moving average cost -------------------------------------------
        if delta > 0 and unit_cost is not None:
            inbound_cost = money(unit_cost)
            total_value = (current_qty * current_avg) + (delta * inbound_cost)
            new_avg = money(total_value / new_qty) if new_qty > 0 else inbound_cost
        else:
            inbound_cost = current_avg
            new_avg = current_avg

        # For outbound movements the ledger records the cost that left stock.
        movement_unit_cost = inbound_cost if delta > 0 else current_avg
        value = money(abs(delta) * movement_unit_cost)

        now = dt.datetime.now(dt.UTC)
        result = db.execute(
            update(InventoryItem)
            .where(
                InventoryItem.id == item.id,
                InventoryItem.quantity_on_hand == current_qty,
            )
            .values(
                quantity_on_hand=new_qty,
                average_cost=new_avg,
                last_movement_at=now,
            )
            .execution_options(synchronize_session=False)
        )

        if result.rowcount == 1:
            db.expire(item)
            movement = InventoryMovement(
                product_id=product_id,
                movement_type=movement_type,
                quantity=delta,
                unit_cost=movement_unit_cost,
                value=value,
                balance_after=new_qty,
                occurred_on=occurred_on,
                reference_type=reference_type,
                reference_id=reference_id,
                notes=notes,
                created_by_id=actor_id,
            )
            db.add(movement)
            db.flush()
            return movement

        # Lost the race — ditch the stale object and read again.
        db.expire_all()
        if attempt == _MAX_RETRIES - 1:
            raise _insufficient(db, product_id, current_qty, delta)

    raise RuntimeError("unreachable")  # pragma: no cover


def _insufficient(db: Session, product_id: int, available: Decimal, delta: Decimal):
    from app.core.exceptions import InsufficientStockError

    product = db.get(Product, product_id)
    name = product.name if product else f"product {product_id}"
    return InsufficientStockError(
        f"Insufficient stock for {name}: available {available}, requested {abs(delta)}",
        details={
            "product_id": product_id,
            "available": str(available),
            "requested": str(abs(delta)),
        },
    )


def receive_stock(
    db: Session,
    product_id: int,
    quantity: Decimal,
    *,
    unit_cost: Decimal | None = None,
    movement_type: MovementType = MovementType.PURCHASE,
    occurred_on: dt.date | None = None,
    reference_type: str | None = None,
    reference_id: int | None = None,
    notes: str | None = None,
    actor_id: int | None = None,
) -> InventoryMovement:
    if quantity <= 0:
        raise ValueError("quantity must be positive")
    return apply_movement(
        db,
        product_id=product_id,
        movement_type=movement_type,
        quantity_delta=qty(quantity),
        unit_cost=unit_cost,
        occurred_on=occurred_on,
        reference_type=reference_type,
        reference_id=reference_id,
        notes=notes,
        actor_id=actor_id,
    )


def issue_stock(
    db: Session,
    product_id: int,
    quantity: Decimal,
    *,
    movement_type: MovementType = MovementType.SALE,
    occurred_on: dt.date | None = None,
    reference_type: str | None = None,
    reference_id: int | None = None,
    notes: str | None = None,
    actor_id: int | None = None,
) -> InventoryMovement:
    """Remove stock, raising :class:`InsufficientStockError` if unavailable."""
    if quantity <= 0:
        raise ValueError("quantity must be positive")
    return apply_movement(
        db,
        product_id=product_id,
        movement_type=movement_type,
        quantity_delta=-qty(quantity),
        unit_cost=None,
        occurred_on=occurred_on,
        reference_type=reference_type,
        reference_id=reference_id,
        notes=notes,
        actor_id=actor_id,
    )


def average_cost_of(db: Session, product_id: int) -> Decimal:
    item = lock_inventory(db, product_id)
    return money(item.average_cost)
