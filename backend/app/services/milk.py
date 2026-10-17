"""Milk collection (procurement) service."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AlreadyReversedError, NotFoundError, ValidationError
from app.db.types import money, qty
from app.models.enums import MovementType
from app.models.milk import MilkCollection
from app.models.party import Farmer
from app.models.product import Product
from app.models.user import User
from app.services import app_settings, audit, inventory


def create_collection(db: Session, *, actor: User | None, data) -> MilkCollection:
    farmer = db.get(Farmer, data.farmer_id)
    if farmer is None:
        raise NotFoundError(f"farmer {data.farmer_id} not found")
    if not farmer.is_active:
        raise ValidationError(f"farmer '{farmer.name}' is inactive")

    if data.collection_date > dt.date.today():
        raise ValidationError("collection date cannot be in the future")

    quantity = qty(data.quantity_liters)
    rate = money(data.rate_per_liter if data.rate_per_liter is not None else farmer.default_rate_per_liter)
    if rate <= 0:
        raise ValidationError(
            "rate per liter is required (farmer has no default rate configured)"
        )

    collection = MilkCollection(
        farmer_id=farmer.id,
        collection_date=data.collection_date,
        shift=data.shift,
        quantity_liters=quantity,
        fat_percent=data.fat_percent,
        snf_percent=data.snf_percent,
        rate_per_liter=rate,
        amount=money(quantity * rate),
        notes=data.notes,
        created_by_id=actor.id if actor else None,
    )
    db.add(collection)
    db.flush()

    # Receive the litres into inventory so that raw-milk stock, production
    # yields and product costs all derive from the same procurement record.
    raw_sku = app_settings.get_value(db, "raw_milk_product_sku")
    if raw_sku:
        raw_product = db.scalar(select(Product).where(Product.sku == raw_sku))
        if raw_product is not None:
            inventory.receive_stock(
                db,
                raw_product.id,
                quantity,
                unit_cost=rate,
                movement_type=MovementType.PURCHASE,
                occurred_on=data.collection_date,
                reference_type="milk_collection",
                reference_id=collection.id,
                notes=f"{farmer.name} · {data.shift.value}",
                actor_id=actor.id if actor else None,
            )

    audit.record(
        db,
        actor=actor,
        action="milk_collection.create",
        entity_type="milk_collection",
        entity_id=collection.id,
        summary=(
            f"{farmer.name} {data.shift.value} {quantity} L @ {rate} = {collection.amount}"
        ),
        changes={
            "farmer_id": farmer.id,
            "collection_date": data.collection_date,
            "shift": data.shift.value,
            "quantity_liters": quantity,
            "rate_per_liter": rate,
            "amount": collection.amount,
        },
    )
    return collection


def reverse_collection(
    db: Session, *, actor: User | None, collection: MilkCollection, reason: str
) -> MilkCollection:
    if collection.is_reversed:
        raise AlreadyReversedError("this collection entry is already reversed")
    collection.is_reversed = True
    collection.reversal_reason = reason

    # Take the litres back out of stock; if they have already been processed
    # this correctly fails rather than silently corrupting inventory.
    raw_sku = app_settings.get_value(db, "raw_milk_product_sku")
    if raw_sku:
        raw_product = db.scalar(select(Product).where(Product.sku == raw_sku))
        if raw_product is not None:
            inventory.issue_stock(
                db,
                raw_product.id,
                collection.quantity_liters,
                movement_type=MovementType.REVERSAL,
                occurred_on=dt.date.today(),
                reference_type="milk_collection_reversal",
                reference_id=collection.id,
                notes=f"Reversal of collection #{collection.id}: {reason}",
                actor_id=actor.id if actor else None,
            )

    audit.record(
        db,
        actor=actor,
        action="milk_collection.reverse",
        entity_type="milk_collection",
        entity_id=collection.id,
        summary=(
            f"Reversed {collection.shift.value} collection of "
            f"{collection.quantity_liters} L from farmer #{collection.farmer_id}: {reason}"
        ),
        changes={"reason": reason, "amount": collection.amount},
    )
    db.flush()
    return collection


def summary(db: Session, date_from: dt.date, date_to: dt.date) -> dict:
    from app.models.enums import Shift

    base = [
        MilkCollection.collection_date >= date_from,
        MilkCollection.collection_date <= date_to,
        MilkCollection.is_reversed.is_(False),
    ]
    rows = list(db.scalars(select(MilkCollection).where(*base)))
    total_liters = qty(sum((r.quantity_liters for r in rows), Decimal("0")))
    total_amount = money(sum((r.amount for r in rows), Decimal("0")))
    by_shift = []
    for shift in Shift:
        subset = [r for r in rows if r.shift == shift]
        liters = qty(sum((r.quantity_liters for r in subset), Decimal("0")))
        amount = money(sum((r.amount for r in subset), Decimal("0")))
        by_shift.append(
            {"shift": shift, "entries": len(subset), "liters": liters, "amount": amount}
        )
    by_day: dict[dt.date, dict] = {}
    for r in rows:
        bucket = by_day.setdefault(
            r.collection_date,
            {"date": r.collection_date, "liters": Decimal("0"), "amount": Decimal("0")},
        )
        bucket["liters"] = qty(bucket["liters"] + r.quantity_liters)
        bucket["amount"] = money(bucket["amount"] + r.amount)
    return {
        "date_from": date_from,
        "date_to": date_to,
        "total_entries": len(rows),
        "total_liters": total_liters,
        "total_amount": total_amount,
        "average_rate": money(total_amount / total_liters) if total_liters > 0 else Decimal("0.00"),
        "by_shift": by_shift,
        "by_day": [by_day[d] for d in sorted(by_day)],
    }
