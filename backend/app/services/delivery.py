"""Daily delivery register service.

Business rules enforced here:

* A register is unique per ``(date, shift)``.
* Temporary quantities live on :class:`DeliveryItem`, never on the profile.
* Confirming snapshots the usual quantity and the product price.
* Corrections are admin-only, require a reason and are written to the audit log.
"""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.db.types import money, qty
from app.models.customer import Customer
from app.models.delivery import CustomerDeliveryProfile, DeliveryItem, DeliveryRegister
from app.models.enums import Shift, Unit
from app.models.product import Product
from app.models.user import User
from app.schemas.delivery import (
    DeliveryConfirmIn,
    DeliveryCorrectionIn,
    DeliveryItemInput,
    DeliveryPreviewRow,
    DeliveryProfileCreate,
    DeliveryProfileUpdate,
)
from app.services import audit


def _now() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


def _amount(quantity: Decimal, unit_price: Decimal) -> Decimal:
    return money(quantity * unit_price)


def profile_or_404(db: Session, profile_id: int) -> CustomerDeliveryProfile:
    profile = db.get(CustomerDeliveryProfile, profile_id)
    if profile is None:
        raise NotFoundError(f"delivery profile {profile_id} not found")
    return profile


def register_or_404(db: Session, register_id: int) -> DeliveryRegister:
    register = db.get(DeliveryRegister, register_id)
    if register is None:
        raise NotFoundError(f"delivery register {register_id} not found")
    return register


def _profile_row(profile: CustomerDeliveryProfile) -> DeliveryPreviewRow:
    price = money(profile.product.unit_price)
    usual = qty(profile.default_quantity)
    return DeliveryPreviewRow(
        profile_id=profile.id,
        customer_id=profile.customer_id,
        customer_name=profile.customer.name,
        customer_code=profile.customer.code,
        phone=profile.customer.phone,
        product_id=profile.product_id,
        product_name=profile.product.name,
        product_unit=profile.product.unit,
        usual_quantity=usual,
        quantity=usual,
        unit_price=price,
        amount=_amount(usual, price),
        is_skipped=False,
        notes=None,
    )


def _item_row(item: DeliveryItem) -> DeliveryPreviewRow:
    product = item.product
    return DeliveryPreviewRow(
        profile_id=item.profile_id,
        customer_id=item.customer_id,
        customer_name=item.customer.name,
        customer_code=item.customer.code,
        phone=item.customer.phone,
        product_id=product.id if product else (item.product_id or 0),
        product_name=product.name if product else "Unknown product",
        product_unit=product.unit if product else Unit.PIECE,
        usual_quantity=qty(item.usual_quantity),
        quantity=qty(item.quantity),
        unit_price=money(item.unit_price),
        amount=money(item.amount),
        is_skipped=item.is_skipped,
        notes=item.notes,
    )


def preview(
    db: Session, *, on: dt.date, shift: Shift
) -> tuple[DeliveryRegister | None, list[DeliveryPreviewRow]]:
    """Return the saved register, or the rows that *would* make one."""
    register = db.scalar(
        select(DeliveryRegister).where(
            DeliveryRegister.register_date == on, DeliveryRegister.shift == shift
        )
    )
    if register is not None:
        return register, [_item_row(item) for item in register.items]

    profiles = db.scalars(
        select(CustomerDeliveryProfile)
        .join(CustomerDeliveryProfile.customer)
        .join(CustomerDeliveryProfile.product)
        .where(
            CustomerDeliveryProfile.shift == shift,
            CustomerDeliveryProfile.is_active.is_(True),
            Customer.is_active.is_(True),
        )
        .order_by(Customer.name, Product.name, Customer.id)
    )
    return None, [_profile_row(profile) for profile in profiles]


# --------------------------------------------------------------------------- #
# Profiles
# --------------------------------------------------------------------------- #
def create_profile(
    db: Session, *, actor: User | None, data: DeliveryProfileCreate
) -> CustomerDeliveryProfile:
    customer = db.get(Customer, data.customer_id)
    if customer is None:
        raise NotFoundError(f"customer {data.customer_id} not found")
    if not customer.is_active:
        raise ValidationError(f"customer '{customer.name}' is inactive")
    if customer.is_walk_in:
        raise ValidationError("walk-in customers cannot have a daily delivery")

    product = db.get(Product, data.product_id)
    if product is None:
        raise NotFoundError(f"product {data.product_id} not found")
    if not product.is_active:
        raise ValidationError(f"product '{product.name}' is inactive")
    if not product.is_sellable:
        raise ValidationError(f"product '{product.name}' is not available for sale")

    existing = db.scalar(
        select(CustomerDeliveryProfile).where(
            CustomerDeliveryProfile.customer_id == customer.id,
            CustomerDeliveryProfile.product_id == product.id,
            CustomerDeliveryProfile.shift == data.shift,
        )
    )
    if existing is not None:
        if existing.is_active:
            raise ConflictError(
                f"{customer.name} already has a {data.shift.value} "
                f"{product.name} delivery profile"
            )
        # Removing a regular is a soft deactivation. Re-adding them should
        # restore the saved row (same id, new quantity) rather than dead-end
        # on the unique (customer, product, shift) key.
        previous = str(qty(existing.default_quantity))
        existing.default_quantity = qty(data.default_quantity)
        existing.notes = data.notes
        existing.is_active = True
        db.flush()
        audit.record(
            db,
            actor=actor,
            action="delivery_profile.create",
            entity_type="customer_delivery_profile",
            entity_id=existing.id,
            summary=(
                f"Added {customer.name} back to {data.shift.value} deliveries "
                f"for {product.name}"
            ),
            changes={
                "customer_id": customer.id,
                "shift": data.shift.value,
                "product_id": product.id,
                "default_quantity": str(qty(data.default_quantity)),
                "reactivated": True,
                "previous_default_quantity": previous,
            },
        )
        db.flush()
        return existing

    profile = CustomerDeliveryProfile(
        customer_id=customer.id,
        product_id=product.id,
        shift=data.shift,
        default_quantity=qty(data.default_quantity),
        notes=data.notes,
    )
    db.add(profile)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="delivery_profile.create",
        entity_type="customer_delivery_profile",
        entity_id=profile.id,
        summary=(
            f"Added {customer.name} to {data.shift.value} deliveries for {product.name}"
        ),
        changes={
            "customer_id": customer.id,
            "shift": data.shift.value,
            "product_id": product.id,
            "default_quantity": str(qty(data.default_quantity)),
        },
    )
    db.flush()
    return profile


def update_profile(
    db: Session, *, actor: User | None, profile: CustomerDeliveryProfile, data: DeliveryProfileUpdate
) -> CustomerDeliveryProfile:
    fields = data.model_fields_set
    before = {
        "shift": profile.shift.value,
        "product_id": profile.product_id,
        "default_quantity": str(qty(profile.default_quantity)),
        "is_active": profile.is_active,
        "notes": profile.notes,
    }
    changed: dict[str, object] = {}

    target_shift = (
        data.shift if "shift" in fields and data.shift is not None else profile.shift
    )
    target_product_id = profile.product_id
    if "product_id" in fields and data.product_id is not None:
        product = db.get(Product, data.product_id)
        if product is None:
            raise NotFoundError(f"product {data.product_id} not found")
        if not product.is_active:
            raise ValidationError(f"product '{product.name}' is inactive")
        if not product.is_sellable and product.id != profile.product_id:
            raise ValidationError(f"product '{product.name}' is not available for sale")
        target_product_id = product.id

    if (target_shift, target_product_id) != (profile.shift, profile.product_id):
        other = db.scalar(
            select(CustomerDeliveryProfile).where(
                CustomerDeliveryProfile.customer_id == profile.customer_id,
                CustomerDeliveryProfile.shift == target_shift,
                CustomerDeliveryProfile.product_id == target_product_id,
                CustomerDeliveryProfile.id != profile.id,
            )
        )
        if other is not None:
            raise ConflictError(
                f"{profile.customer.name} already has a {target_shift.value} "
                f"{other.product.name} delivery profile"
            )

    if target_shift != profile.shift:
        profile.shift = target_shift
        changed["shift"] = target_shift.value

    if target_product_id != profile.product_id:
        profile.product_id = target_product_id
        changed["product_id"] = target_product_id

    if "default_quantity" in fields and data.default_quantity is not None:
        new_quantity = qty(data.default_quantity)
        if new_quantity != qty(profile.default_quantity):
            profile.default_quantity = new_quantity
            changed["default_quantity"] = str(new_quantity)

    if "is_active" in fields and data.is_active is not None and data.is_active != profile.is_active:
        profile.is_active = data.is_active
        changed["is_active"] = data.is_active

    if "notes" in fields and data.notes != profile.notes:
        profile.notes = data.notes
        changed["notes"] = data.notes

    if not changed:
        return profile

    db.flush()
    audit.record(
        db,
        actor=actor,
        action="delivery_profile.update",
        entity_type="customer_delivery_profile",
        entity_id=profile.id,
        summary=f"Updated {profile.customer.name}'s {profile.shift.value} delivery profile",
        changes={"before": before, "after": changed},
    )
    db.flush()
    return profile


def deactivate_profile(
    db: Session, *, actor: User | None, profile: CustomerDeliveryProfile
) -> CustomerDeliveryProfile:
    if profile.is_active:
        profile.is_active = False
        db.flush()
        audit.record(
            db,
            actor=actor,
            action="delivery_profile.deactivate",
            entity_type="customer_delivery_profile",
            entity_id=profile.id,
            summary=(
                f"Removed {profile.customer.name}'s {profile.product.name} "
                f"from {profile.shift.value} daily deliveries"
            ),
            changes={"is_active": False},
        )
        db.flush()
    return profile


# --------------------------------------------------------------------------- #
# Registers
# --------------------------------------------------------------------------- #
def _resolve_new_line(
    db: Session, *, shift: Shift, row: DeliveryItemInput
) -> DeliveryItem:
    """Build a new item from a payload line.

    Standing products resolve through their profile. A line with a product but
    no matching profile is a one-off extra; the customer must still be an
    active regular on that shift so this endpoint cannot be used as a general
    sales channel.
    """
    customer = db.get(Customer, row.customer_id)
    if customer is None:
        raise NotFoundError(f"customer {row.customer_id} not found")
    if not customer.is_active:
        raise ValidationError(f"customer '{customer.name}' is inactive")
    if customer.is_walk_in:
        raise ValidationError("walk-in customers cannot be part of a delivery register")

    profile: CustomerDeliveryProfile | None = None
    if row.profile_id is not None:
        profile = profile_or_404(db, row.profile_id)
        if not profile.is_active:
            raise ValidationError(f"delivery profile {profile.id} is no longer active")
        if profile.shift != shift:
            raise ValidationError("the delivery profile belongs to a different shift")
        if profile.customer_id != customer.id:
            raise ValidationError("the delivery profile belongs to a different customer")
        if row.product_id is not None and row.product_id != profile.product_id:
            raise ValidationError("the product does not match the delivery profile")
    elif row.product_id is not None:
        profile = db.scalar(
            select(CustomerDeliveryProfile).where(
                CustomerDeliveryProfile.customer_id == customer.id,
                CustomerDeliveryProfile.product_id == row.product_id,
                CustomerDeliveryProfile.shift == shift,
                CustomerDeliveryProfile.is_active.is_(True),
            )
        )
        if profile is None:
            regular = db.scalar(
                select(CustomerDeliveryProfile.id).where(
                    CustomerDeliveryProfile.customer_id == customer.id,
                    CustomerDeliveryProfile.shift == shift,
                    CustomerDeliveryProfile.is_active.is_(True),
                )
            )
            if regular is None:
                raise ValidationError(
                    "one-off products can only be added for active regular customers",
                    details={"customer_id": customer.id},
                )
    else:
        profiles = list(
            db.scalars(
                select(CustomerDeliveryProfile).where(
                    CustomerDeliveryProfile.customer_id == customer.id,
                    CustomerDeliveryProfile.shift == shift,
                    CustomerDeliveryProfile.is_active.is_(True),
                )
            )
        )
        if not profiles:
            raise ValidationError(
                "Some customers are not active regular customers for this shift.",
                details={"customer_ids": [customer.id]},
            )
        if len(profiles) > 1:
            raise ValidationError(
                f"{customer.name} has several products on this shift; "
                "specify the product or profile",
                details={"customer_id": customer.id},
            )
        profile = profiles[0]

    if profile is not None:
        product = profile.product
        if not product.is_active:
            raise ValidationError(f"product '{product.name}' is inactive")
        usual = qty(profile.default_quantity)
        price = money(product.unit_price)
        quantity = Decimal("0.000") if row.is_skipped else qty(row.quantity)
    else:
        if row.product_id is None:  # defensive; the branch above always sets it
            raise ValidationError("a product is required for a one-off line")
        product = db.get(Product, row.product_id)
        if product is None:
            raise NotFoundError(f"product {row.product_id} not found")
        if not product.is_active:
            raise ValidationError(f"product '{product.name}' is inactive")
        if not product.is_sellable:
            raise ValidationError(f"product '{product.name}' is not available for sale")
        if row.is_skipped:
            raise ValidationError(
                "a one-off product cannot be skipped; remove it from the register instead"
            )
        # There is no standing quantity. The column is non-zero, so mirror the
        # order; the UI keys "extra" off the null profile_id, not this value.
        usual = qty(row.quantity)
        price = money(product.unit_price)
        quantity = qty(row.quantity)

    return DeliveryItem(
        customer_id=customer.id,
        product_id=product.id,
        profile_id=profile.id if profile is not None else None,
        usual_quantity=usual,
        quantity=quantity,
        unit_price=price,
        amount=_amount(quantity, price),
        is_skipped=row.is_skipped,
        notes=row.notes,
    )


def _check_unique_lines(items: list[DeliveryItem]) -> None:
    keys = [(item.customer_id, item.product_id) for item in items]
    if len(set(keys)) != len(keys):
        raise ValidationError(
            "each customer may only appear once per product in a register"
        )


def _audit_items(items: list[DeliveryItem]) -> dict[str, str]:
    return {
        f"{item.customer_id}:{item.product_id}": (
            "skipped" if item.is_skipped else str(qty(item.quantity))
        )
        for item in items
    }


def confirm(
    db: Session, *, actor: User | None, data: DeliveryConfirmIn
) -> DeliveryRegister:
    if data.delivery_date > dt.date.today():
        raise ValidationError("delivery date cannot be in the future")

    existing = db.scalar(
        select(DeliveryRegister).where(
            DeliveryRegister.register_date == data.delivery_date,
            DeliveryRegister.shift == data.shift,
        )
    )
    if existing is not None:
        raise ConflictError(
            f"A {data.shift.value} register for {data.delivery_date} already exists "
            f"(#{existing.id}). Open it to review or correct it."
        )

    items = [
        _resolve_new_line(db, shift=data.shift, row=row) for row in data.items
    ]
    _check_unique_lines(items)

    register = DeliveryRegister(
        register_date=data.delivery_date,
        shift=data.shift,
        notes=data.notes,
        confirmed_by=actor,
        confirmed_at=_now(),
        created_by_id=actor.id if actor else None,
    )
    register.items.extend(items)

    register.total_quantity = qty(
        sum((item.quantity for item in items), Decimal("0.000"))
    )
    register.total_amount = money(
        sum((item.amount for item in items), Decimal("0.00"))
    )
    register.item_count = len(items)
    db.add(register)
    try:
        db.flush()
    except IntegrityError as exc:  # concurrent confirm for the same date + shift
        db.rollback()
        raise ConflictError(
            f"A {data.shift.value} register for {data.delivery_date} already exists."
        ) from exc

    audit.record(
        db,
        actor=actor,
        action="delivery.confirm",
        entity_type="delivery_register",
        entity_id=register.id,
        summary=(
            f"Confirmed {data.shift.value} deliveries for {data.delivery_date} "
            f"({len(items)} items)"
        ),
        changes={
            "delivery_date": str(data.delivery_date),
            "shift": data.shift.value,
            "item_count": len(items),
            "total_quantity": str(register.total_quantity),
            "total_amount": str(register.total_amount),
            "skipped": [
                f"{item.customer_id}:{item.product_id}"
                for item in items
                if item.is_skipped
            ],
        },
    )
    db.flush()
    return register


def correct(
    db: Session,
    *,
    actor: User | None,
    register: DeliveryRegister,
    data: DeliveryCorrectionIn,
) -> DeliveryRegister:
    """Amend a confirmed register without deleting its history."""
    before = {
        "delivery_date": str(register.register_date),
        "shift": register.shift.value,
        "total_quantity": str(qty(register.total_quantity)),
        "total_amount": str(money(register.total_amount)),
        "items": _audit_items(register.items),
    }

    new_date = data.delivery_date or register.register_date
    new_shift = data.shift or register.shift
    if new_date > dt.date.today():
        raise ValidationError("delivery date cannot be in the future")

    if (new_date, new_shift) != (register.register_date, register.shift):
        clash = db.scalar(
            select(DeliveryRegister).where(
                DeliveryRegister.register_date == new_date,
                DeliveryRegister.shift == new_shift,
                DeliveryRegister.id != register.id,
            )
        )
        if clash is not None:
            raise ConflictError(
                f"A {new_shift.value} register for {new_date} already exists (#{clash.id})."
            )
        register.register_date = new_date
        register.shift = new_shift

    if "notes" in data.model_fields_set:
        register.notes = data.notes

    if data.items is not None:
        existing_by_profile = {
            item.profile_id: item
            for item in register.items
            if item.profile_id is not None
        }
        existing_by_pair = {
            (item.customer_id, item.product_id): item for item in register.items
        }
        existing_by_customer: dict[int, list[DeliveryItem]] = {}
        for item in register.items:
            existing_by_customer.setdefault(item.customer_id, []).append(item)

        kept: list[DeliveryItem] = []
        for row in data.items:
            item: DeliveryItem | None = None
            if row.profile_id is not None:
                item = existing_by_profile.get(row.profile_id)
            if item is None and row.product_id is not None:
                item = existing_by_pair.get((row.customer_id, row.product_id))
            if item is None and row.profile_id is None and row.product_id is None:
                candidates = existing_by_customer.get(row.customer_id, [])
                if len(candidates) == 1:
                    item = candidates[0]
                elif len(candidates) > 1:
                    raise ValidationError(
                        "this customer has several products in the register; "
                        "specify the product in the correction"
                    )

            if item is None:
                item = _resolve_new_line(db, shift=new_shift, row=row)
                register.items.append(item)
                existing_by_pair[(item.customer_id, item.product_id)] = item
                if item.profile_id is not None:
                    existing_by_profile[item.profile_id] = item
                existing_by_customer.setdefault(item.customer_id, []).append(item)
            else:
                if item in kept:
                    raise ValidationError(
                        "each customer may only appear once per product in a register"
                    )
                if item.customer_id != row.customer_id:
                    raise ValidationError(
                        "the customer does not match the existing delivery line"
                    )
                if row.product_id is not None and item.product_id != row.product_id:
                    raise ValidationError(
                        "the product does not match the existing delivery line"
                    )
                if row.profile_id is not None and item.profile_id not in (
                    None,
                    row.profile_id,
                ):
                    raise ValidationError(
                        "the profile does not match the existing delivery line"
                    )
                if item.profile_id is None and row.is_skipped:
                    raise ValidationError(
                        "a one-off product cannot be skipped; "
                        "remove it from the register instead"
                    )

            quantity = Decimal("0.000") if row.is_skipped else qty(row.quantity)
            item.quantity = quantity
            item.is_skipped = row.is_skipped
            item.amount = _amount(quantity, money(item.unit_price))
            item.notes = row.notes
            kept.append(item)

        _check_unique_lines(kept)
        for item in list(register.items):
            if item not in kept:
                register.items.remove(item)

        register.total_quantity = qty(sum((i.quantity for i in kept), Decimal("0.000")))
        register.total_amount = money(sum((i.amount for i in kept), Decimal("0.00")))
        register.item_count = len(kept)

    register.correction_count += 1
    register.last_corrected_by = actor
    register.last_corrected_at = _now()
    register.last_correction_reason = data.reason
    db.flush()

    audit.record(
        db,
        actor=actor,
        action="delivery.correct",
        entity_type="delivery_register",
        entity_id=register.id,
        summary=f"Corrected {register.shift.value} deliveries for {register.register_date}",
        changes={
            "reason": data.reason,
            "before": before,
            "after": {
                "delivery_date": str(register.register_date),
                "shift": register.shift.value,
                "total_quantity": str(qty(register.total_quantity)),
                "total_amount": str(money(register.total_amount)),
                "items": _audit_items(register.items),
            },
        },
    )
    db.flush()
    return register
