"""Dashboard aggregation and reporting queries.

All figures are derived from posted documents only.  ``net_profit`` is an
*estimate*: it is gross margin on sales (revenue minus the moving-average cost
of the goods sold) less operating expenses booked in the period.
"""
from __future__ import annotations

import csv
import datetime as dt
import io
from decimal import Decimal

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.db.types import money, qty
from app.models.customer import Customer
from app.models.enums import BatchStatus, DocumentStatus, ProductCategory
from app.models.expense import Expense
from app.models.inventory import InventoryMovement
from app.models.milk import MilkCollection
from app.models.party import Farmer, FarmerPayment
from app.models.product import InventoryItem, Product
from app.models.production import ProductionBatch, ProductionBatchInput
from app.models.sales import Sale, SaleItem

ZERO_M = Decimal("0.00")
ZERO_Q = Decimal("0.000")


def _one(db: Session, stmt) -> Decimal:
    return db.scalar(stmt) or Decimal("0")


def _money_sum(db: Session, column, *where) -> Decimal:
    return money(_one(db, select(func.coalesce(func.sum(column), 0)).where(*where)))


def _qty_sum(db: Session, column, *where) -> Decimal:
    return qty(_one(db, select(func.coalesce(func.sum(column), 0)).where(*where)))


MILK_OK = (MilkCollection.is_reversed.is_(False),)
SALE_OK = (Sale.status == DocumentStatus.POSTED,)
EXPENSE_OK = (Expense.is_reversed.is_(False),)


def _milk_liters(db: Session, start: dt.date, end: dt.date) -> Decimal:
    return _qty_sum(
        db, MilkCollection.quantity_liters, MilkCollection.collection_date.between(start, end), *MILK_OK
    )


def _milk_cost(db: Session, start: dt.date, end: dt.date) -> Decimal:
    return _money_sum(
        db, MilkCollection.amount, MilkCollection.collection_date.between(start, end), *MILK_OK
    )


def _sales(db: Session, start: dt.date, end: dt.date) -> tuple[Decimal, Decimal, int]:
    rows = db.execute(
        select(
            func.coalesce(func.sum(Sale.total), 0),
            func.coalesce(func.sum(Sale.cost_of_goods), 0),
            func.count(Sale.id),
        ).where(Sale.sale_date.between(start, end), *SALE_OK)
    ).one()
    return money(rows[0]), money(rows[1]), int(rows[2])


def _expenses(db: Session, start: dt.date, end: dt.date) -> Decimal:
    return _money_sum(db, Expense.amount, Expense.expense_date.between(start, end), *EXPENSE_OK)


def _block(db: Session, start: dt.date, end: dt.date) -> dict:
    liters = _milk_liters(db, start, end)
    milk_cost = _milk_cost(db, start, end)
    sales_total, cogs, invoices = _sales(db, start, end)
    expenses_total = _expenses(db, start, end)
    collections = db.scalar(
        select(func.count(MilkCollection.id)).where(
            MilkCollection.collection_date.between(start, end), *MILK_OK
        )
    )
    return {
        "date_from": start,
        "date_to": end,
        "milk_liters": liters,
        "milk_cost": milk_cost,
        "milk_collections": int(collections or 0),
        "sales_total": sales_total,
        "cost_of_goods": cogs,
        "gross_profit": money(sales_total - cogs),
        "invoices": invoices,
        "expenses_total": expenses_total,
        "net_profit": money(sales_total - cogs - expenses_total),
    }


def receivables_total(db: Session) -> Decimal:
    posted = _money_sum(db, Sale.balance_due, *SALE_OK)
    openings = _money_sum(db, Customer.opening_balance)
    return money(posted + openings)


def farmer_payables_total(db: Session) -> Decimal:
    far = db.execute(
        select(
            func.coalesce(func.sum(MilkCollection.amount), 0),
            func.coalesce(func.sum(Farmer.opening_balance), 0),
        )
        .select_from(Farmer)
        .outerjoin(
            MilkCollection,
            (MilkCollection.farmer_id == Farmer.id) & (MilkCollection.is_reversed.is_(False)),
        )
    ).one()
    paid = _money_sum(db, FarmerPayment.amount)
    return money(far[0] + far[1] - paid)


def inventory_value(db: Session) -> tuple[Decimal, int, int]:
    rows = db.execute(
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
        .where(Product.is_active.is_(True))
    ).one()
    return money(rows[0]), int(rows[1]), int(rows[2])


def dashboard(db: Session, as_of: dt.date | None = None) -> dict:
    as_of = as_of or dt.date.today()
    month_start = as_of.replace(day=1)
    today = _block(db, as_of, as_of)
    month = _block(db, month_start, as_of)

    trend_start = as_of - dt.timedelta(days=13)
    milk_by_day = {
        r[0]: r[1]
        for r in db.execute(
            select(
                MilkCollection.collection_date,
                func.coalesce(func.sum(MilkCollection.quantity_liters), 0),
            )
            .where(MilkCollection.collection_date.between(trend_start, as_of), *MILK_OK)
            .group_by(MilkCollection.collection_date)
        )
    }
    sales_by_day = {
        r[0]: r[1]
        for r in db.execute(
            select(Sale.sale_date, func.coalesce(func.sum(Sale.total), 0))
            .where(Sale.sale_date.between(trend_start, as_of), *SALE_OK)
            .group_by(Sale.sale_date)
        )
    }
    exp_by_day = {
        r[0]: r[1]
        for r in db.execute(
            select(Expense.expense_date, func.coalesce(func.sum(Expense.amount), 0))
            .where(Expense.expense_date.between(trend_start, as_of), *EXPENSE_OK)
            .group_by(Expense.expense_date)
        )
    }
    trend = []
    for i in range(14):
        day = trend_start + dt.timedelta(days=i)
        trend.append(
            {
                "date": day,
                "milk_liters": qty(milk_by_day.get(day, 0)),
                "sales_amount": money(sales_by_day.get(day, 0)),
                "expense_amount": money(exp_by_day.get(day, 0)),
            }
        )

    top_products = db.execute(
        select(
            Product.id,
            Product.name,
            Product.category,
            func.coalesce(func.sum(SaleItem.quantity), 0),
            func.coalesce(func.sum(SaleItem.line_total), 0),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(Sale.sale_date.between(month_start, as_of), *SALE_OK)
        .group_by(Product.id, Product.name, Product.category)
        .order_by(func.sum(SaleItem.line_total).desc())
        .limit(5)
    ).all()

    low_stock = db.execute(
        select(
            Product.id,
            Product.name,
            InventoryItem.quantity_on_hand,
            Product.reorder_level,
            Product.unit,
        )
        .join(InventoryItem, InventoryItem.product_id == Product.id)
        .where(
            Product.is_active.is_(True),
            Product.reorder_level > 0,
            InventoryItem.quantity_on_hand <= Product.reorder_level,
        )
        .order_by(InventoryItem.quantity_on_hand)
        .limit(10)
    ).all()

    debtors = db.execute(
        select(
            Customer.id,
            Customer.name,
            func.coalesce(func.sum(Sale.balance_due), 0),
            Customer.credit_limit,
        )
        .join(Sale, (Sale.customer_id == Customer.id) & (Sale.status == DocumentStatus.POSTED))
        .group_by(Customer.id, Customer.name, Customer.credit_limit)
        .having(func.coalesce(func.sum(Sale.balance_due), 0) > 0)
        .order_by(func.sum(Sale.balance_due).desc())
        .limit(5)
    ).all()

    payables_rows = db.execute(
        select(
            Farmer.id,
            Farmer.name,
            func.coalesce(func.sum(MilkCollection.amount), 0) + Farmer.opening_balance,
        )
        .outerjoin(
            MilkCollection,
            (MilkCollection.farmer_id == Farmer.id) & (MilkCollection.is_reversed.is_(False)),
        )
        .group_by(Farmer.id, Farmer.name, Farmer.opening_balance)
        .limit(200)
    ).all()
    paid_by_farmer = {
        r[0]: r[1]
        for r in db.execute(
            select(FarmerPayment.farmer_id, func.coalesce(func.sum(FarmerPayment.amount), 0)).group_by(
                FarmerPayment.farmer_id
            )
        )
    }
    payables = []
    for fid, fname, due in payables_rows:
        balance = money(money(due) - money(paid_by_farmer.get(fid, 0)))
        if balance > 0:
            payables.append({"farmer_id": fid, "name": fname, "balance_payable": balance})
    payables.sort(key=lambda r: r["balance_payable"], reverse=True)

    stock_value, item_count, low_count = inventory_value(db)

    return {
        "as_of": as_of,
        "today": today,
        "month": month,
        "outstanding": {
            "receivables": receivables_total(db),
            "payables": farmer_payables_total(db),
        },
        "inventory": {
            "products": item_count,
            "stock_value": stock_value,
            "low_stock_count": low_count,
        },
        "profit": {
            "today_gross": today["gross_profit"],
            "today_net": today["net_profit"],
            "month_gross": month["gross_profit"],
            "month_net": month["net_profit"],
        },
        "trend": trend,
        "top_products": [
            {
                "product_id": r[0],
                "name": r[1],
                "category": r[2],
                "quantity": qty(r[3]),
                "amount": money(r[4]),
            }
            for r in top_products
        ],
        "low_stock": [
            {
                "product_id": r[0],
                "name": r[1],
                "quantity_on_hand": qty(r[2]),
                "reorder_level": qty(r[3]),
                "unit": r[4].value if hasattr(r[4], "value") else str(r[4]),
            }
            for r in low_stock
        ],
        "top_debtors": [
            {
                "customer_id": r[0],
                "name": r[1],
                "balance_due": money(r[2]),
                "credit_limit": money(r[3]),
                "is_over_limit": bool(money(r[3]) > 0 and money(r[2]) > money(r[3])),
            }
            for r in debtors
        ],
        "payables": payables[:5],
    }


# --------------------------------------------------------------------------- #
# Reports
# --------------------------------------------------------------------------- #
def report_summary(db: Session, start: dt.date, end: dt.date) -> dict:
    block = _block(db, start, end)
    batches = int(
        db.scalar(
            select(func.count(ProductionBatch.id)).where(
                ProductionBatch.production_date.between(start, end),
                ProductionBatch.status == BatchStatus.COMPLETED,
            )
        )
        or 0
    )
    output = _qty_sum(
        db,
        ProductionBatch.output_quantity,
        ProductionBatch.production_date.between(start, end),
        ProductionBatch.status == BatchStatus.COMPLETED,
    )
    return {
        "range": {"date_from": start, "date_to": end},
        "milk_liters": block["milk_liters"],
        "milk_cost": block["milk_cost"],
        "production_batches": batches,
        "production_output": output,
        "sales_total": block["sales_total"],
        "sales_cost": block["cost_of_goods"],
        "gross_profit": block["gross_profit"],
        "collections_total": block["milk_cost"],
        "expenses_total": block["expenses_total"],
        "net_profit": block["net_profit"],
    }


def profit_report(db: Session, start: dt.date, end: dt.date) -> dict:
    block = _block(db, start, end)
    revenue = block["sales_total"]
    cogs = block["cost_of_goods"]
    gross = block["gross_profit"]
    expenses = block["expenses_total"]
    net = money(gross - expenses)

    by_category = db.execute(
        select(
            Expense.category_id,
            func.count(Expense.id),
            func.coalesce(func.sum(Expense.amount), 0),
        )
        .where(Expense.expense_date.between(start, end), *EXPENSE_OK)
        .group_by(Expense.category_id)
    ).all()
    from app.models.expense import ExpenseCategory

    names = {c.id: c.name for c in db.scalars(select(ExpenseCategory))}
    expense_by_category = [
        {
            "category_id": r[0],
            "category_name": names.get(r[0], f"#{r[0]}"),
            "entries": int(r[1]),
            "amount": money(r[2]),
        }
        for r in by_category
    ]
    expense_by_category.sort(key=lambda r: r["amount"], reverse=True)

    revenue_by_product = [
        {
            "product_id": r[0],
            "name": r[1],
            "category": r[2],
            "quantity": qty(r[3]),
            "amount": money(r[4]),
        }
        for r in db.execute(
            select(
                Product.id,
                Product.name,
                Product.category,
                func.coalesce(func.sum(SaleItem.quantity), 0),
                func.coalesce(func.sum(SaleItem.line_total), 0),
            )
            .join(SaleItem, SaleItem.product_id == Product.id)
            .join(Sale, Sale.id == SaleItem.sale_id)
            .where(Sale.sale_date.between(start, end), *SALE_OK)
            .group_by(Product.id, Product.name, Product.category)
            .order_by(func.sum(SaleItem.line_total).desc())
        )
    ]

    def pct(part: Decimal, whole: Decimal) -> Decimal:
        return money(part / whole * 100) if whole else ZERO_M

    return {
        "range": {"date_from": start, "date_to": end},
        "revenue": revenue,
        "cost_of_goods": cogs,
        "gross_profit": gross,
        "milk_purchase_cost": block["milk_cost"],
        "operating_expenses": expenses,
        "net_profit": net,
        "gross_margin_percent": pct(gross, revenue),
        "net_margin_percent": pct(net, revenue),
        "expense_by_category": expense_by_category,
        "revenue_by_product": revenue_by_product,
    }


def milk_report_rows(db: Session, start: dt.date, end: dt.date) -> list[dict]:
    rows = db.execute(
        select(
            MilkCollection.collection_date,
            Farmer.id,
            Farmer.name,
            func.coalesce(
                func.sum(
                    case((MilkCollection.shift == "morning", MilkCollection.quantity_liters), else_=0)
                ),
                0,
            ),
            func.coalesce(
                func.sum(
                    case((MilkCollection.shift == "evening", MilkCollection.quantity_liters), else_=0)
                ),
                0,
            ),
            func.coalesce(func.sum(MilkCollection.quantity_liters), 0),
            func.coalesce(func.sum(MilkCollection.amount), 0),
        )
        .join(Farmer, Farmer.id == MilkCollection.farmer_id)
        .where(MilkCollection.collection_date.between(start, end), *MILK_OK)
        .group_by(MilkCollection.collection_date, Farmer.id, Farmer.name)
        .order_by(MilkCollection.collection_date, Farmer.name)
    ).all()
    return [
        {
            "date": r[0],
            "farmer_id": r[1],
            "farmer_name": r[2],
            "morning_liters": qty(r[3]),
            "evening_liters": qty(r[4]),
            "total_liters": qty(r[5]),
            "amount": money(r[6]),
        }
        for r in rows
    ]


def sales_report_rows(db: Session, start: dt.date, end: dt.date) -> list[dict]:
    # Two queries so that joining line items cannot inflate the invoice totals.
    totals = {
        r[0]: r
        for r in db.execute(
            select(
                Sale.sale_date,
                func.count(Sale.id),
                func.coalesce(func.sum(Sale.subtotal), 0),
                func.coalesce(func.sum(Sale.discount), 0),
                func.coalesce(func.sum(Sale.total), 0),
                func.coalesce(func.sum(Sale.cost_of_goods), 0),
                func.coalesce(func.sum(Sale.total), 0)
                - func.coalesce(func.sum(Sale.cost_of_goods), 0),
            )
            .where(Sale.sale_date.between(start, end), *SALE_OK)
            .group_by(Sale.sale_date)
        )
    }
    quantities = {
        r[0]: r[1]
        for r in db.execute(
            select(Sale.sale_date, func.coalesce(func.sum(SaleItem.quantity), 0))
            .join(SaleItem, SaleItem.sale_id == Sale.id)
            .where(Sale.sale_date.between(start, end), *SALE_OK)
            .group_by(Sale.sale_date)
        )
    }
    return [
        {
            "date": day,
            "invoices": int(r[1]),
            "quantity": qty(quantities.get(day, 0)),
            "subtotal": money(r[2]),
            "discount": money(r[3]),
            "total": money(r[4]),
            "cost": money(r[5]),
            "profit": money(r[6]),
        }
        for day, r in sorted(totals.items())
    ]


def production_report_rows(db: Session, start: dt.date, end: dt.date) -> list[dict]:
    rows = db.execute(
        select(
            ProductionBatch.production_date,
            func.count(ProductionBatch.id),
            func.coalesce(func.sum(ProductionBatch.output_quantity), 0),
            func.coalesce(func.sum(ProductionBatch.waste_quantity), 0),
            func.coalesce(
                func.sum(ProductionBatch.input_cost_total + ProductionBatch.overhead_cost), 0
            ),
        )
        .where(
            ProductionBatch.production_date.between(start, end),
            ProductionBatch.status == BatchStatus.COMPLETED,
        )
        .group_by(ProductionBatch.production_date)
        .order_by(ProductionBatch.production_date)
    ).all()
    inputs_by_batch = {
        r[0]: r[1]
        for r in db.execute(
            select(
                ProductionBatchInput.batch_id,
                func.coalesce(func.sum(ProductionBatchInput.quantity), 0),
            ).group_by(ProductionBatchInput.batch_id)
        )
    }
    batch_dates = {
        r[0]: r[1]
        for r in db.execute(
            select(ProductionBatch.id, ProductionBatch.production_date).where(
                ProductionBatch.production_date.between(start, end),
                ProductionBatch.status == BatchStatus.COMPLETED,
            )
        )
    }
    input_totals: dict[dt.date, Decimal] = {}
    for bid, q in inputs_by_batch.items():
        day = batch_dates.get(bid)
        if day is None:
            continue
        input_totals[day] = qty(input_totals.get(day, ZERO_Q) + q)
    return [
        {
            "date": r[0],
            "batches": int(r[1]),
            "input_quantity": input_totals.get(r[0], ZERO_Q),
            "output_quantity": qty(r[2]),
            "waste_quantity": qty(r[3]),
            "cost": money(r[4]),
        }
        for r in rows
    ]


def expense_report_rows(db: Session, start: dt.date, end: dt.date) -> list[dict]:
    from app.models.expense import ExpenseCategory

    rows = db.execute(
        select(
            ExpenseCategory.id,
            ExpenseCategory.name,
            func.count(Expense.id),
            func.coalesce(func.sum(Expense.amount), 0),
        )
        .join(Expense, Expense.category_id == ExpenseCategory.id)
        .where(Expense.expense_date.between(start, end), *EXPENSE_OK)
        .group_by(ExpenseCategory.id, ExpenseCategory.name)
        .order_by(func.sum(Expense.amount).desc())
    ).all()
    return [
        {
            "category_id": r[0],
            "category_name": r[1],
            "entries": int(r[2]),
            "amount": money(r[3]),
        }
        for r in rows
    ]


def product_breakdown(db: Session, start: dt.date, end: dt.date) -> list[dict]:
    rows = db.execute(
        select(
            Product.id,
            Product.sku,
            Product.name,
            func.coalesce(func.sum(SaleItem.quantity), 0),
            func.coalesce(func.sum(SaleItem.line_total), 0),
            func.coalesce(func.sum(SaleItem.line_cost), 0),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(Sale.sale_date.between(start, end), *SALE_OK)
        .group_by(Product.id, Product.sku, Product.name)
        .order_by(func.sum(SaleItem.line_total).desc())
    ).all()
    return [
        {
            "product_id": r[0],
            "sku": r[1],
            "name": r[2],
            "quantity": qty(r[3]),
            "amount": money(r[4]),
            "cost": money(r[5]),
            "profit": money(money(r[4]) - money(r[5])),
        }
        for r in rows
    ]


def inventory_movements(
    db: Session,
    start: dt.date | None = None,
    end: dt.date | None = None,
    product_id: int | None = None,
    movement_type: str | None = None,
    limit: int = 5000,
) -> list[InventoryMovement]:
    stmt = select(InventoryMovement)
    if start:
        stmt = stmt.where(InventoryMovement.occurred_on >= start)
    if end:
        stmt = stmt.where(InventoryMovement.occurred_on <= end)
    if product_id:
        stmt = stmt.where(InventoryMovement.product_id == product_id)
    if movement_type:
        stmt = stmt.where(InventoryMovement.movement_type == movement_type)
    stmt = stmt.order_by(InventoryMovement.id.desc()).limit(limit)
    return list(db.scalars(stmt))


# --------------------------------------------------------------------------- #
# CSV export
# --------------------------------------------------------------------------- #
def to_csv(headers: list[str], rows: list[list[object]]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\n")
    writer.writerow(headers)
    for row in rows:
        writer.writerow(["" if v is None else str(v) for v in row])
    return buffer.getvalue()


def category_label(value) -> str:  # pragma: no cover - formatting helper
    if isinstance(value, ProductCategory):
        return value.value
    return str(value)
