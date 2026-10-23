"""Daily delivery registers and the saved regular-customer profiles."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from fastapi import APIRouter, Query, status
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession, PaginationDep
from app.core.exceptions import PermissionError_
from app.db.types import money, qty
from app.models.customer import Customer
from app.models.delivery import CustomerDeliveryProfile, DeliveryItem, DeliveryRegister
from app.models.enums import Shift, Unit, UserRole
from app.models.product import Product
from app.schemas.common import Message, Page
from app.schemas.delivery import (
    DeliveryConfirmIn,
    DeliveryCorrectionIn,
    DeliveryItemOut,
    DeliveryPreview,
    DeliveryProfileCreate,
    DeliveryProfileOut,
    DeliveryProfileUpdate,
    DeliveryRegisterOut,
    DeliveryUnitTotal,
)
from app.services import delivery as delivery_service

router = APIRouter(prefix="/daily-deliveries", tags=["daily-deliveries"])
profile_router = APIRouter(prefix="/delivery-profiles", tags=["delivery-profiles"])

_UNIT_ORDER = {Unit.LITER: 0, Unit.KILOGRAM: 1, Unit.PIECE: 2}


def _item_out(item: DeliveryItem) -> DeliveryItemOut:
    product = item.product
    return DeliveryItemOut(
        id=item.id,
        customer_id=item.customer_id,
        customer_name=item.customer.name,
        customer_code=item.customer.code,
        profile_id=item.profile_id,
        product_id=product.id if product else item.product_id,
        product_name=product.name if product else None,
        product_unit=product.unit if product else None,
        usual_quantity=qty(item.usual_quantity),
        quantity=qty(item.quantity),
        unit_price=money(item.unit_price),
        amount=money(item.amount),
        is_skipped=item.is_skipped,
        notes=item.notes,
    )


def _register_out(register: DeliveryRegister) -> DeliveryRegisterOut:
    items = sorted(
        register.items,
        key=lambda i: (
            i.customer.name.lower(),
            (i.product.name.lower() if i.product else ""),
            i.customer_id,
        ),
    )
    by_unit: dict[Unit, Decimal] = {}
    for item in register.items:
        if item.is_skipped:
            continue
        unit = item.product.unit if item.product else Unit.PIECE
        by_unit[unit] = by_unit.get(unit, Decimal("0.000")) + item.quantity
    totals_by_unit = [
        DeliveryUnitTotal(unit=unit, quantity=qty(quantity))
        for unit, quantity in sorted(by_unit.items(), key=lambda pair: _UNIT_ORDER[pair[0]])
    ]
    return DeliveryRegisterOut(
        id=register.id,
        register_date=register.register_date,
        shift=register.shift,
        total_quantity=qty(register.total_quantity),
        total_amount=money(register.total_amount),
        item_count=register.item_count,
        customer_count=len({item.customer_id for item in register.items}),
        totals_by_unit=totals_by_unit,
        notes=register.notes,
        confirmed_at=register.confirmed_at,
        confirmed_by_name=register.confirmed_by.full_name if register.confirmed_by else None,
        correction_count=register.correction_count,
        last_corrected_at=register.last_corrected_at,
        last_corrected_by_name=(
            register.last_corrected_by.full_name if register.last_corrected_by else None
        ),
        last_correction_reason=register.last_correction_reason,
        created_at=register.created_at,
        items=[_item_out(item) for item in items],
    )


def _profile_out(profile: CustomerDeliveryProfile) -> DeliveryProfileOut:
    return DeliveryProfileOut(
        id=profile.id,
        customer_id=profile.customer_id,
        customer_name=profile.customer.name,
        customer_code=profile.customer.code,
        shift=profile.shift,
        product_id=profile.product_id,
        product_name=profile.product.name,
        product_unit=profile.product.unit,
        unit_price=money(profile.product.unit_price),
        default_quantity=qty(profile.default_quantity),
        is_active=profile.is_active,
        notes=profile.notes,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


# --------------------------------------------------------------------------- #
# Registers
# --------------------------------------------------------------------------- #
@router.get(
    "/preview",
    response_model=DeliveryPreview,
    summary="Prefilled deliveries for a date and shift",
)
def preview(
    db: DbSession,
    _: CurrentUser,
    delivery_date: dt.date | None = Query(default=None, description="Defaults to today"),
    shift: Shift = Query(default=Shift.MORNING),
) -> DeliveryPreview:
    on = delivery_date or dt.date.today()
    register, rows = delivery_service.preview(db, on=on, shift=shift)
    return DeliveryPreview(
        delivery_date=on,
        shift=shift,
        saved_register=_register_out(register) if register is not None else None,
        rows=rows,
    )


@router.get("", response_model=Page[DeliveryRegisterOut], summary="List confirmed registers")
def list_registers(
    db: DbSession,
    _: CurrentUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    shift: Shift | None = None,
) -> Page[DeliveryRegisterOut]:
    stmt = select(DeliveryRegister)
    if date_from:
        stmt = stmt.where(DeliveryRegister.register_date >= date_from)
    if date_to:
        stmt = stmt.where(DeliveryRegister.register_date <= date_to)
    if shift:
        stmt = stmt.where(DeliveryRegister.shift == shift)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(DeliveryRegister.register_date.desc(), DeliveryRegister.shift)
        .offset(pagination.offset)
        .limit(pagination.page_size)
    )
    return Page.build(
        [_register_out(register) for register in rows],
        total,
        pagination.page,
        pagination.page_size,
    )


@router.post(
    "",
    response_model=DeliveryRegisterOut,
    status_code=status.HTTP_201_CREATED,
    summary="Confirm and save a day's deliveries",
)
def confirm(payload: DeliveryConfirmIn, db: DbSession, actor: CurrentUser) -> DeliveryRegisterOut:
    register = delivery_service.confirm(db, actor=actor, data=payload)
    return _register_out(register)


@router.get("/{register_id}", response_model=DeliveryRegisterOut, summary="Get one register")
def get_register(register_id: int, db: DbSession, _: CurrentUser) -> DeliveryRegisterOut:
    return _register_out(delivery_service.register_or_404(db, register_id))


@router.patch(
    "/{register_id}",
    response_model=DeliveryRegisterOut,
    summary="Correct a confirmed register (admin only)",
)
def correct_register(
    register_id: int, payload: DeliveryCorrectionIn, db: DbSession, actor: CurrentUser
) -> DeliveryRegisterOut:
    if actor.role != UserRole.ADMIN:
        raise PermissionError_(
            "Only administrators may correct a confirmed delivery register. "
            "Ask an admin for a correction."
        )
    register = delivery_service.register_or_404(db, register_id)
    delivery_service.correct(db, actor=actor, register=register, data=payload)
    return _register_out(register)


# --------------------------------------------------------------------------- #
# Saved profiles (the "usual" quantities)
# --------------------------------------------------------------------------- #
@profile_router.get(
    "", response_model=list[DeliveryProfileOut], summary="List regular-customer profiles"
)
def list_profiles(
    db: DbSession,
    _: CurrentUser,
    include_inactive: bool = Query(default=False),
) -> list[DeliveryProfileOut]:
    stmt = (
        select(CustomerDeliveryProfile)
        .join(CustomerDeliveryProfile.customer)
        .join(CustomerDeliveryProfile.product)
    )
    if not include_inactive:
        stmt = stmt.where(CustomerDeliveryProfile.is_active.is_(True))
    rows = db.scalars(
        stmt.order_by(
            Customer.name,
            CustomerDeliveryProfile.shift,
            Product.name,
        )
    )
    return [_profile_out(profile) for profile in rows]


@profile_router.post(
    "",
    response_model=DeliveryProfileOut,
    status_code=status.HTTP_201_CREATED,
    summary="Add a customer to daily deliveries",
)
def create_profile(
    payload: DeliveryProfileCreate, db: DbSession, actor: CurrentUser
) -> DeliveryProfileOut:
    profile = delivery_service.create_profile(db, actor=actor, data=payload)
    return _profile_out(profile)


@profile_router.patch(
    "/{profile_id}",
    response_model=DeliveryProfileOut,
    summary="Change a saved usual quantity (or deactivate the profile)",
)
def update_profile(
    profile_id: int, payload: DeliveryProfileUpdate, db: DbSession, actor: CurrentUser
) -> DeliveryProfileOut:
    profile = delivery_service.profile_or_404(db, profile_id)
    delivery_service.update_profile(db, actor=actor, profile=profile, data=payload)
    return _profile_out(profile)


@profile_router.delete(
    "/{profile_id}", response_model=Message, summary="Remove from daily deliveries"
)
def deactivate_profile(profile_id: int, db: DbSession, actor: CurrentUser) -> Message:
    profile = delivery_service.profile_or_404(db, profile_id)
    delivery_service.deactivate_profile(db, actor=actor, profile=profile)
    return Message(
        detail=(
            f"{profile.customer.name}'s {profile.product.name} removed from daily deliveries"
        )
    )
