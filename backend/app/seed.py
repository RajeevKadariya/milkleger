"""Reproducible demo seed.

Usage
-----
    python -m app.seed              # create demo data (idempotent guard)
    python -m app.seed --reset      # wipe business data, then reseed
    python -m app.seed --days 45    # longer history

The dataset is deterministic (fixed RNG seed) so screenshots, tests and docs
all describe the same numbers.
"""
from __future__ import annotations

import argparse
import datetime as dt
import random
import sys
from decimal import Decimal

from sqlalchemy import delete, func, select

from app.core.config import settings
from app.core.logging import configure_logging, get_logger
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.audit import AppSetting, AuditLog
from app.models.customer import Customer
from app.models.delivery import CustomerDeliveryProfile, DeliveryItem, DeliveryRegister
from app.models.enums import MovementType, PaymentMethod, ProductCategory, SaleType, Shift, Unit
from app.models.expense import Expense, ExpenseCategory
from app.models.inventory import InventoryMovement
from app.models.milk import MilkCollection
from app.models.party import Farmer, FarmerPayment
from app.models.product import InventoryItem, Product
from app.models.production import ProductionBatch, ProductionBatchInput
from app.models.sales import Payment, Sale, SaleItem
from app.models.user import User
from app.schemas.milk import MilkCollectionCreate
from app.schemas.production import BatchInputCreate, ProductionBatchCreate
from app.schemas.sales import PaymentCreate, SaleCreate, SaleItemCreate
from app.services import app_settings as app_settings_service
from app.services import inventory, ledger
from app.services import production as production_service
from app.services import sales as sales_service
from app.services.milk import create_collection

log = get_logger("seed")
RNG = random.Random(20240415)

EXPENSE_CATEGORIES = [
    ("Electricity", "Dairy plant power and lighting"),
    ("Fodder & Feed", "Cattle feed purchases for contract farms"),
    ("Transport", "Milk collection routes and deliveries"),
    ("Salaries", "Staff wages"),
    ("Packaging", "Pouches, crates and labels"),
    ("Rent", "Premises rent"),
    ("Maintenance", "Equipment servicing and repairs"),
    ("Veterinary", "Animal health and medicines"),
    ("Marketing", "Local promotions"),
    ("Miscellaneous", "Uncategorised spend"),
]

FARMERS = [
    ("Ramesh Yadav", "Ramgarh", "9876543210", "41.50"),
    ("Sunita Devi", "Ramgarh", "9876543211", "42.00"),
    ("Mahesh Patil", "Bhilwara", "9876543212", "40.75"),
    ("Lakshmi Bai", "Bhilwara", "9876543213", "42.25"),
    ("Arjun Singh", "Devpura", "9876543214", "41.00"),
    ("Kavita Sharma", "Devpura", "9876543215", "43.00"),
    ("Iqbal Khan", "Nandgaon", "9876543216", "40.50"),
    ("Farida Begum", "Nandgaon", "9876543217", "42.50"),
    ("Gopal Verma", "Sitapur", "9876543218", "41.75"),
    ("Anita Kumari", "Sitapur", "9876543219", "42.00"),
]

CUSTOMERS = [
    ("Sunrise General Store", "9000000001", "25000.00", False),
    ("Hotel Blue Lagoon", "9000000002", "90000.00", False),
    ("City Sweets & Caterers", "9000000003", "60000.00", False),
    ("Sharma Tea Stall", "9000000004", "18000.00", False),
    ("Greenfield Hostel", "9000000005", "80000.00", False),
    ("Walk-in Retail", "0000000000", "0.00", True),
]

# Morning doorstep deliveries for the five credit customers, aligned with the
# order above. The walk-in counter is deliberately excluded.
DAILY_DELIVERY_QUANTITIES = ["20.000", "35.000", "15.000", "8.000", "50.000"]

# A few customers also take an evening delivery, so both shifts have data.
EVENING_DELIVERY_QUANTITIES = {
    "Hotel Blue Lagoon": "10.000",
    "Sharma Tea Stall": "5.000",
    "Greenfield Hostel": "20.000",
}

# Regulars do not only buy milk: show curd and paneer standing products so the
# multi-product register is populated in a fresh demo.
EXTRA_DELIVERY_PRODUCTS = [
    ("Hotel Blue Lagoon", "CURD-1K", "5.000", Shift.MORNING),
    ("City Sweets & Caterers", "PANEER-K", "2.000", Shift.MORNING),
    ("Greenfield Hostel", "CURD-1K", "4.000", Shift.EVENING),
]

PRODUCTS = [
    # sku, name, category, unit, sell price, cost price, raw?, sellable?, reorder
    ("MILK-RAW", "Raw Milk (procured)", ProductCategory.RAW_MILK, Unit.LITER, "45.00", "42.00", True, False, "20.000"),
    ("MILK-FC", "Full Cream Milk", ProductCategory.RAW_MILK, Unit.LITER, "62.00", "0.00", False, True, "15.000"),
    ("CURD-1K", "Fresh Curd (1 kg)", ProductCategory.YOGURT, Unit.KILOGRAM, "95.00", "0.00", False, True, "5.000"),
    ("PANEER-K", "Paneer", ProductCategory.PANEER, Unit.KILOGRAM, "380.00", "0.00", False, True, "3.000"),
    ("GHEE-1K", "Desi Ghee (1 kg)", ProductCategory.GHEE, Unit.KILOGRAM, "1150.00", "950.00", False, True, "2.000"),
    ("BUTTER-K", "White Butter", ProductCategory.BUTTER, Unit.KILOGRAM, "520.00", "420.00", False, True, "2.000"),
    ("LASSI-1L", "Sweet Lassi (1 L)", ProductCategory.YOGURT, Unit.LITER, "70.00", "0.00", False, True, "6.000"),
]


def _money(value: str | Decimal) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"))


def _clamp(planned: Decimal, available: Decimal) -> Decimal:
    """Never plan to consume more than is actually in stock."""
    return min(planned, available)


def reset_business_data(db) -> None:
    """Remove demo/business rows but keep the schema intact."""
    order = [
        AuditLog,
        DeliveryItem,
        DeliveryRegister,
        CustomerDeliveryProfile,
        Payment,
        SaleItem,
        Sale,
        ProductionBatchInput,
        ProductionBatch,
        InventoryMovement,
        InventoryItem,
        Expense,
        FarmerPayment,
        MilkCollection,
        Product,
        Customer,
        Farmer,
        ExpenseCategory,
        AppSetting,
    ]
    for model in order:
        db.execute(delete(model))
    db.commit()
    log.info("cleared business data")


def ensure_users(db) -> tuple[User, User]:
    admin = db.scalar(select(User).where(User.email == settings.seed_admin_email))
    if admin is None:
        admin = User(
            email=settings.seed_admin_email,
            full_name="Dairy Administrator",
            role="admin",
            hashed_password=hash_password(settings.seed_admin_password),
        )
        db.add(admin)
    staff = db.scalar(select(User).where(User.email == settings.seed_staff_email))
    if staff is None:
        staff = User(
            email=settings.seed_staff_email,
            full_name="Counter Staff",
            role="staff",
            hashed_password=hash_password(settings.seed_staff_password),
        )
        db.add(staff)
    db.commit()
    return admin, staff


def seed(days: int = 30) -> dict:
    db = SessionLocal()
    try:
        admin, staff = ensure_users(db)
        app_settings_service.ensure_defaults(db)
        db.commit()

        if db.scalar(select(Product).limit(1)) is not None:
            log.warning("products already exist — pass --reset to rebuild the demo dataset")
            return {"skipped": True}

        categories = {}
        for name, description in EXPENSE_CATEGORIES:
            cat = ExpenseCategory(name=name, description=description)
            db.add(cat)
            categories[name] = cat
        db.flush()

        products: dict[str, Product] = {}
        for sku, name, category, unit, price, cost, raw, sellable, reorder in PRODUCTS:
            product = Product(
                sku=sku,
                name=name,
                category=category,
                unit=unit,
                unit_price=_money(price),
                cost_price=_money(cost),
                is_raw_material=raw,
                is_sellable=sellable,
                reorder_level=Decimal(reorder),
                description=f"Demo product: {name}",
            )
            db.add(product)
            products[sku] = product
        db.flush()
        # Every product gets an inventory row up front so stock reports show a
        # zero balance rather than omitting untracked products.
        for product in products.values():
            inventory.get_or_create_inventory(db, product.id)
        db.flush()

        farmers: list[Farmer] = []
        for index, (name, village, phone, rate) in enumerate(FARMERS, start=1):
            farmer = Farmer(
                code=f"F-{index:04d}",
                name=name,
                village=village,
                phone=phone,
                email=None,
                address=f"{village} village, block {village[:3].upper()}",
                default_rate_per_liter=_money(rate),
                notes="Demo farmer",
            )
            db.add(farmer)
            farmers.append(farmer)
        db.flush()

        customers: list[Customer] = []
        for index, (name, phone, limit, walk_in) in enumerate(CUSTOMERS, start=1):
            customer = Customer(
                code=f"C-{index:04d}",
                name=name,
                phone=phone,
                credit_limit=_money(limit),
                is_walk_in=walk_in,
                address=None if walk_in else f"{name} premises",
                notes="Walk-in counter sales" if walk_in else "Demo customer",
            )
            db.add(customer)
            customers.append(customer)
        db.flush()
        walk_in = next(c for c in customers if c.is_walk_in)
        credit_customers = [c for c in customers if not c.is_walk_in]
        db.commit()

        # Standing morning quantities so the Daily Deliveries screen opens with
        # a realistic pre-filled register instead of an empty state.
        for customer, quantity in zip(
            credit_customers, DAILY_DELIVERY_QUANTITIES, strict=True
        ):
            db.add(
                CustomerDeliveryProfile(
                    customer_id=customer.id,
                    product_id=products["MILK-FC"].id,
                    shift=Shift.MORNING,
                    default_quantity=Decimal(quantity),
                )
            )
        for customer in credit_customers:
            evening = EVENING_DELIVERY_QUANTITIES.get(customer.name)
            if evening is None:
                continue
            db.add(
                CustomerDeliveryProfile(
                    customer_id=customer.id,
                    product_id=products["MILK-FC"].id,
                    shift=Shift.EVENING,
                    default_quantity=Decimal(evening),
                )
            )
        by_name = {customer.name: customer for customer in credit_customers}
        for customer_name, sku, quantity, shift in EXTRA_DELIVERY_PRODUCTS:
            customer = by_name[customer_name]
            db.add(
                CustomerDeliveryProfile(
                    customer_id=customer.id,
                    product_id=products[sku].id,
                    shift=shift,
                    default_quantity=Decimal(quantity),
                )
            )
        db.flush()

        today = dt.date.today()
        start = today - dt.timedelta(days=days - 1)
        stats = {
            "collections": 0,
            "batches": 0,
            "sales": 0,
            "payments": 0,
            "expenses": 0,
            "farmer_payments": 0,
        }

        for offset in range(days):
            day = start + dt.timedelta(days=offset)
            # --- procurement -------------------------------------------------
            for farmer in farmers:
                for shift in (Shift.MORNING, Shift.EVENING):
                    base = 12 if shift == Shift.MORNING else 9
                    liters = Decimal(str(round(base + RNG.uniform(-3, 6), 1)))
                    if liters <= 0:
                        continue
                    payload = MilkCollectionCreate(
                        farmer_id=farmer.id,
                        collection_date=day,
                        shift=shift,
                        quantity_liters=liters,
                        fat_percent=Decimal(str(round(RNG.uniform(3.4, 4.8), 1))),
                        snf_percent=Decimal(str(round(RNG.uniform(8.2, 9.0), 1))),
                        rate_per_liter=farmer.default_rate_per_liter,
                    )
                    create_collection(db, actor=staff, data=payload)
                    stats["collections"] += 1
            db.commit()

            # --- production --------------------------------------------------
            # Demand-driven: batch sizes are chosen to roughly match daily
            # sales, so the demo does not accumulate implausible stock.
            raw_item = db.scalar(
                select(InventoryItem).where(InventoryItem.product_id == products["MILK-RAW"].id)
            )
            raw_on_hand = raw_item.quantity_on_hand if raw_item else Decimal("0")
            raw_cost = inventory.average_cost_of(db, products["MILK-RAW"].id)

            paneer_out = Decimal(str(round(RNG.uniform(3.0, 6.5), 2)))
            paneer_input = _clamp(
                (paneer_out * Decimal("6.4")).quantize(Decimal("0.001")), raw_on_hand
            )
            if paneer_input > Decimal("10"):
                actual_out = (paneer_input / Decimal("6.4")).quantize(Decimal("0.001"))
                production_service.create_batch(
                    db,
                    actor=staff,
                    data=ProductionBatchCreate(
                        production_date=day,
                        output_product_id=products["PANEER-K"].id,
                        output_quantity=actual_out,
                        waste_quantity=(paneer_input * Decimal("0.12")).quantize(Decimal("0.001")),
                        overhead_cost=Decimal("180.00"),
                        notes="Paneer vat batch",
                        inputs=[
                            BatchInputCreate(
                                product_id=products["MILK-RAW"].id, quantity=paneer_input
                            )
                        ],
                    ),
                    complete=True,
                )
                stats["batches"] += 1
                raw_on_hand -= paneer_input

            curd_out = Decimal(str(round(RNG.uniform(3.0, 6.0), 2)))
            curd_input = _clamp(
                (curd_out / Decimal("0.95")).quantize(Decimal("0.001")), raw_on_hand
            )
            if curd_input > Decimal("10"):
                actual_out = (curd_input * Decimal("0.95")).quantize(Decimal("0.001"))
                production_service.create_batch(
                    db,
                    actor=staff,
                    data=ProductionBatchCreate(
                        production_date=day,
                        output_product_id=products["CURD-1K"].id,
                        output_quantity=actual_out,
                        waste_quantity=(curd_input * Decimal("0.05")).quantize(Decimal("0.001")),
                        overhead_cost=Decimal("90.00"),
                        notes="Curd incubation batch",
                        inputs=[
                            BatchInputCreate(
                                product_id=products["MILK-RAW"].id, quantity=curd_input
                            )
                        ],
                    ),
                    complete=True,
                )
                stats["batches"] += 1
                raw_on_hand -= curd_input

            # Weekly speciality run: lassi is made in-house from surplus milk.
            # Ghee and butter are bought in for resale (see the monthly purchase).
            if offset % 7 == 0 and raw_on_hand > Decimal("60"):
                for sku, litres, output, overhead in (
                    ("LASSI-1L", Decimal("30"), Decimal("28"), Decimal("80.00")),
                ):
                    consumed = min(litres, raw_on_hand)
                    if consumed < Decimal("10"):
                        continue
                    production_service.create_batch(
                        db,
                        actor=staff,
                        data=ProductionBatchCreate(
                            production_date=day,
                            output_product_id=products[sku].id,
                            output_quantity=output,
                            waste_quantity=(consumed - output).quantize(Decimal("0.001")),
                            overhead_cost=Decimal(overhead),
                            notes=f"Weekly speciality run ({sku})",
                            inputs=[
                                BatchInputCreate(
                                    product_id=products["MILK-RAW"].id, quantity=consumed
                                )
                            ],
                        ),
                        complete=True,
                    )
                    stats["batches"] += 1
                    raw_on_hand -= consumed

            # Pack the balance of the day's milk as Full Cream Milk pouches.
            package_qty = _clamp(raw_on_hand * Decimal("0.9"), raw_on_hand)
            if package_qty > Decimal("20"):
                inventory.apply_movement(
                    db,
                    product_id=products["MILK-RAW"].id,
                    movement_type=MovementType.PRODUCTION_OUT,
                    quantity_delta=-package_qty,
                    occurred_on=day,
                    reference_type="packaging",
                    notes="Packaged as Full Cream Milk",
                    actor_id=staff.id,
                )
                inventory.receive_stock(
                    db,
                    products["MILK-FC"].id,
                    package_qty,
                    unit_cost=raw_cost,
                    movement_type=MovementType.PRODUCTION_IN,
                    occurred_on=day,
                    reference_type="packaging",
                    notes="Packed from raw milk",
                    actor_id=staff.id,
                )
                raw_on_hand -= package_qty

            db.commit()

            # --- sales -------------------------------------------------------
            for _ in range(RNG.randint(6, 12)):
                customer = walk_in if RNG.random() < 0.5 else RNG.choice(credit_customers)
                available: dict[str, Decimal] = {}
                for sku in ("MILK-FC", "CURD-1K", "PANEER-K", "LASSI-1L", "GHEE-1K", "BUTTER-K"):
                    item = db.scalar(
                        select(InventoryItem).where(
                            InventoryItem.product_id == products[sku].id
                        )
                    )
                    available[sku] = item.quantity_on_hand if item else Decimal("0")

                # Take a slice of whatever is on hand so stock turns over.
                lines = []
                for sku, share, minimum, maximum in (
                    ("MILK-FC", Decimal("0.30"), Decimal("2"), Decimal("40")),
                    ("CURD-1K", Decimal("0.30"), Decimal("0.5"), Decimal("5")),
                    ("PANEER-K", Decimal("0.28"), Decimal("0.5"), Decimal("3")),
                    ("LASSI-1L", Decimal("0.40"), Decimal("0.5"), Decimal("8")),
                    ("GHEE-1K", Decimal("0.30"), Decimal("0.5"), Decimal("2")),
                    ("BUTTER-K", Decimal("0.30"), Decimal("0.5"), Decimal("2")),
                ):
                    stock = available[sku]
                    if stock < minimum:
                        continue
                    qty = (stock * share).quantize(Decimal("0.1"))
                    qty = max(qty, minimum)
                    qty = min(qty, stock, maximum)
                    if qty > 0:
                        lines.append((products[sku], qty))
                if not lines:
                    continue

                estimated_total = sum(
                    (
                        (qty * product.unit_price).quantize(Decimal("0.01"))
                        for product, qty in lines
                    ),
                    Decimal("0.00"),
                )
                sale_type = SaleType.CASH if customer.is_walk_in else SaleType.CREDIT
                if sale_type == SaleType.CREDIT:
                    # Keep the demo inside credit limits: anything that would
                    # breach the limit is settled at the counter instead.
                    balances = ledger.customer_totals(db, customer.id)
                    headroom = balances["credit_limit"] - balances["balance_due"]
                    if headroom <= estimated_total:
                        sale_type = SaleType.CASH

                sale_payload = SaleCreate(
                    customer_id=customer.id,
                    sale_date=day,
                    sale_type=sale_type,
                    items=[
                        SaleItemCreate(
                            product_id=product.id,
                            quantity=qty,
                            unit_price=product.unit_price,
                        )
                        for product, qty in lines
                    ],
                )
                sale = sales_service.create_sale(db, actor=staff, data=sale_payload)
                stats["sales"] += 1

                if sale_type == SaleType.CREDIT and RNG.random() < 0.5 and sale.balance_due > 0:
                    portion = Decimal(str(round(RNG.uniform(0.3, 0.8), 2)))
                    amount = (sale.balance_due * portion).quantize(Decimal("0.01"))
                    if amount > 0:
                        sales_service.create_payment(
                            db,
                            actor=staff,
                            data=PaymentCreate(
                                customer_id=customer.id,
                                sale_id=sale.id,
                                amount=amount,
                                payment_date=day,
                                method=RNG.choice(
                                    [PaymentMethod.CASH, PaymentMethod.UPI, PaymentMethod.BANK_TRANSFER]
                                ),
                                reference=f"PART-{sale.invoice_number}",
                                notes="Part settlement",
                            ),
                        )
                        stats["payments"] += 1
                db.commit()

            if day.day == 1:
                # Bought-in goods for resale (ghee and butter are traded, not made).
                for sku, quantity in (("GHEE-1K", Decimal("10")), ("BUTTER-K", Decimal("12"))):
                    inventory.receive_stock(
                        db,
                        products[sku].id,
                        quantity,
                        unit_cost=products[sku].cost_price,
                        movement_type=MovementType.PURCHASE,
                        occurred_on=day,
                        reference_type="purchase",
                        notes="Monthly wholesale purchase",
                        actor_id=admin.id,
                    )
                db.commit()

            # --- expenses ----------------------------------------------------
            if offset % 3 == 0:
                for name, amount in (
                    ("Electricity", RNG.uniform(1800, 3200)),
                    ("Transport", RNG.uniform(600, 1200)),
                ):
                    db.add(
                        Expense(
                            category_id=categories[name].id,
                            expense_date=day,
                            amount=_money(amount),
                            description=f"{name} for {day:%d %b}",
                            vendor="Local vendor",
                            payment_method=PaymentMethod.CASH,
                            created_by_id=staff.id,
                        )
                    )
                    stats["expenses"] += 1
            if day.day == 1:
                db.add(
                    Expense(
                        category_id=categories["Salaries"].id,
                        expense_date=day,
                        amount=_money("32000.00"),
                        description="Monthly staff salaries",
                        vendor="Payroll",
                        payment_method=PaymentMethod.BANK_TRANSFER,
                        created_by_id=admin.id,
                    )
                )
                db.add(
                    Expense(
                        category_id=categories["Rent"].id,
                        expense_date=day,
                        amount=_money("9000.00"),
                        description="Dairy premises rent",
                        vendor="Landlord",
                        payment_method=PaymentMethod.BANK_TRANSFER,
                        created_by_id=admin.id,
                    )
                )
                stats["expenses"] += 2
            db.commit()

        # --- settle most farmer payables ------------------------------------
        for farmer in farmers:
            total = db.scalar(
                select(func.coalesce(func.sum(MilkCollection.amount), 0)).where(
                    MilkCollection.farmer_id == farmer.id,
                    MilkCollection.is_reversed.is_(False),
                )
            ) or Decimal("0")
            paid = db.scalar(
                select(func.coalesce(func.sum(FarmerPayment.amount), 0)).where(
                    FarmerPayment.farmer_id == farmer.id
                )
            ) or Decimal("0")
            outstanding = _money(total) - _money(paid)
            if outstanding > Decimal("0"):
                settlement = (outstanding * Decimal("0.75")).quantize(Decimal("0.01"))
                if settlement > 0:
                    db.add(
                        FarmerPayment(
                            farmer_id=farmer.id,
                            amount=settlement,
                            payment_date=today,
                            method=PaymentMethod.BANK_TRANSFER,
                            reference=f"SETTLE-{farmer.code}",
                            notes="Fortnightly settlement",
                            created_by_id=admin.id,
                        )
                    )
                    stats["farmer_payments"] += 1
        db.commit()

        log.info("seed complete: %s", stats)
        return stats
    finally:
        db.close()


def main(argv: list[str] | None = None) -> int:
    configure_logging()
    parser = argparse.ArgumentParser(description="Seed MilkLedger with demo data")
    parser.add_argument("--reset", action="store_true", help="delete existing business data first")
    parser.add_argument("--days", type=int, default=30, help="days of history to generate")
    args = parser.parse_args(argv)

    db = SessionLocal()
    try:
        if args.reset:
            reset_business_data(db)
        # make sure defaults exist before the main seed runs
        app_settings_service.ensure_defaults(db)
        db.commit()
    finally:
        db.close()

    stats = seed(days=args.days)
    print("MilkLedger demo data ready")
    print(f"  admin : {settings.seed_admin_email} / {settings.seed_admin_password}")
    print(f"  staff : {settings.seed_staff_email} / {settings.seed_staff_password}")
    print(f"  stats : {stats}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
