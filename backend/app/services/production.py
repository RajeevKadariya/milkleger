"""Production batches: consume inputs, create finished inventory, record waste."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import (
    AlreadyReversedError,
    ConflictError,
    NotFoundError,
    ValidationError,
)
from app.db.types import money, qty
from app.models.enums import BatchStatus, MovementType
from app.models.product import Product
from app.models.production import ProductionBatch, ProductionBatchInput
from app.models.user import User
from app.services import audit, inventory
from app.services.numbering import assign_number, placeholder

ZERO = Decimal("0.00")


def create_batch(db: Session, *, actor: User | None, data, complete: bool = True) -> ProductionBatch:
    output_product = db.get(Product, data.output_product_id)
    if output_product is None:
        raise NotFoundError(f"product {data.output_product_id} not found")
    if not output_product.is_active:
        raise ValidationError(f"product '{output_product.name}' is inactive")

    input_ids = [i.product_id for i in data.inputs]
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(input_ids)))}
    missing = [pid for pid in input_ids if pid not in products]
    if missing:
        raise ValidationError(f"unknown input product id(s): {missing}")

    batch = ProductionBatch(
        batch_code=placeholder("BATCH"),
        production_date=data.production_date,
        output_product_id=output_product.id,
        output_quantity=qty(data.output_quantity),
        waste_quantity=qty(data.waste_quantity),
        overhead_cost=money(data.overhead_cost),
        status=BatchStatus.DRAFT,
        notes=data.notes,
        created_by_id=actor.id if actor else None,
    )
    db.add(batch)
    db.flush()
    assign_number(db, batch, "batch_code", "BATCH", when=data.production_date, width=4)

    for spec in data.inputs:
        product = products[spec.product_id]
        quantity = qty(spec.quantity)
        unit_cost = (
            money(spec.unit_cost)
            if spec.unit_cost is not None
            else inventory.average_cost_of(db, product.id)
        )
        db.add(
            ProductionBatchInput(
                batch_id=batch.id,
                product_id=product.id,
                quantity=quantity,
                unit_cost=unit_cost,
                line_cost=money(quantity * unit_cost),
            )
        )
    db.flush()
    db.refresh(batch)

    if complete:
        return complete_batch(db, actor=actor, batch=batch)

    audit.record(
        db,
        actor=actor,
        action="production.create",
        entity_type="production_batch",
        entity_id=batch.id,
        summary=f"Draft batch {batch.batch_code}",
        changes={"inputs": len(data.inputs), "output_quantity": batch.output_quantity},
    )
    return batch


def complete_batch(db: Session, *, actor: User | None, batch: ProductionBatch) -> ProductionBatch:
    if batch.status == BatchStatus.COMPLETED:
        raise ConflictError(f"batch {batch.batch_code} is already completed")
    if batch.status == BatchStatus.REVERSED:
        raise AlreadyReversedError(f"batch {batch.batch_code} was reversed")

    input_cost_total = ZERO
    for spec in batch.inputs:
        movement = inventory.issue_stock(
            db,
            spec.product_id,
            spec.quantity,
            movement_type=MovementType.PRODUCTION_OUT,
            occurred_on=batch.production_date,
            reference_type="production_batch",
            reference_id=batch.id,
            notes=f"Consumed by batch {batch.batch_code}",
            actor_id=actor.id if actor else None,
        )
        # Re-price the line at the actual average cost that left the warehouse.
        actual_unit_cost = money(movement.unit_cost)
        spec.unit_cost = actual_unit_cost
        spec.line_cost = money(qty(spec.quantity) * actual_unit_cost)
        input_cost_total = money(input_cost_total + spec.line_cost)

    total_cost = money(input_cost_total + money(batch.overhead_cost))
    output_quantity = qty(batch.output_quantity)
    unit_cost = money(total_cost / output_quantity) if output_quantity > 0 else ZERO

    if output_quantity > 0:
        inventory.receive_stock(
            db,
            batch.output_product_id,
            output_quantity,
            unit_cost=unit_cost,
            movement_type=MovementType.PRODUCTION_IN,
            occurred_on=batch.production_date,
            reference_type="production_batch",
            reference_id=batch.id,
            notes=f"Produced by batch {batch.batch_code}",
            actor_id=actor.id if actor else None,
        )

    batch.input_cost_total = input_cost_total
    batch.output_unit_cost = unit_cost
    batch.status = BatchStatus.COMPLETED
    batch.completed_at = dt.datetime.now(dt.UTC)

    audit.record(
        db,
        actor=actor,
        action="production.complete",
        entity_type="production_batch",
        entity_id=batch.id,
        summary=(
            f"Batch {batch.batch_code} produced {output_quantity} "
            f"{db.get(Product, batch.output_product_id).unit.value} at cost {unit_cost}/unit"
        ),
        changes={
            "batch_code": batch.batch_code,
            "input_cost_total": input_cost_total,
            "overhead_cost": batch.overhead_cost,
            "total_cost": total_cost,
            "output_quantity": output_quantity,
            "waste_quantity": batch.waste_quantity,
            "output_unit_cost": unit_cost,
            "yield_percent": batch.yield_percent,
        },
    )
    db.flush()
    return batch


def reverse_batch(db: Session, *, actor: User | None, batch: ProductionBatch, reason: str) -> ProductionBatch:
    if batch.status == BatchStatus.REVERSED:
        raise AlreadyReversedError(f"batch {batch.batch_code} is already reversed")

    if batch.status == BatchStatus.COMPLETED:
        # Remove the produced goods first: if they have already been sold this
        # raises InsufficientStockError, which is the correct outcome.
        if qty(batch.output_quantity) > 0:
            inventory.issue_stock(
                db,
                batch.output_product_id,
                batch.output_quantity,
                movement_type=MovementType.REVERSAL,
                occurred_on=dt.date.today(),
                reference_type="production_reversal",
                reference_id=batch.id,
                notes=f"Reversal of batch {batch.batch_code}",
                actor_id=actor.id if actor else None,
            )
        for spec in batch.inputs:
            inventory.receive_stock(
                db,
                spec.product_id,
                spec.quantity,
                unit_cost=spec.unit_cost,
                movement_type=MovementType.REVERSAL,
                occurred_on=dt.date.today(),
                reference_type="production_reversal",
                reference_id=batch.id,
                notes=f"Input returned by reversal of {batch.batch_code}",
                actor_id=actor.id if actor else None,
            )

    batch.status = BatchStatus.REVERSED
    batch.reversal_reason = reason
    audit.record(
        db,
        actor=actor,
        action="production.reverse",
        entity_type="production_batch",
        entity_id=batch.id,
        summary=f"Reversed batch {batch.batch_code}: {reason}",
        changes={"reason": reason, "output_quantity": batch.output_quantity},
    )
    db.flush()
    return batch
