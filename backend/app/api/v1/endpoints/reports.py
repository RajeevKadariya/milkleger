"""Reports and CSV exports."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Depends, Query, Response

from app.api.deps import CurrentUser, DateRange, DbSession
from app.schemas.reports import (
    ExpenseReportRow,
    MilkReportRow,
    ProductBreakdownRow,
    ProductionReportRow,
    ProfitReport,
    ReportSummary,
    SalesReportRow,
)
from app.services import reports

router = APIRouter(prefix="/reports", tags=["reports"])

RangeDep = Depends(DateRange)


def _csv_response(filename: str, content: str) -> Response:
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _slug(start: dt.date, end: dt.date) -> str:
    return f"{start.isoformat()}_{end.isoformat()}"


@router.get("/summary", response_model=ReportSummary, summary="Headline figures for a period")
def summary(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> ReportSummary:
    return ReportSummary(**reports.report_summary(db, range_.date_from, range_.date_to))


@router.get("/profit", response_model=ProfitReport, summary="Profit & loss estimate")
def profit(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> ProfitReport:
    return ProfitReport(**reports.profit_report(db, range_.date_from, range_.date_to))


@router.get("/collections", response_model=list[MilkReportRow], summary="Milk procurement by day")
def collections(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> list[MilkReportRow]:
    return [
        MilkReportRow(**row)
        for row in reports.milk_report_rows(db, range_.date_from, range_.date_to)
    ]


@router.get("/sales", response_model=list[SalesReportRow], summary="Daily sales and margin")
def sales(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> list[SalesReportRow]:
    return [
        SalesReportRow(**row) for row in reports.sales_report_rows(db, range_.date_from, range_.date_to)
    ]


@router.get("/production", response_model=list[ProductionReportRow], summary="Daily production")
def production(
    db: DbSession, _: CurrentUser, range_: DateRange = RangeDep
) -> list[ProductionReportRow]:
    return [
        ProductionReportRow(**row)
        for row in reports.production_report_rows(db, range_.date_from, range_.date_to)
    ]


@router.get("/expenses", response_model=list[ExpenseReportRow], summary="Expenses by category")
def expenses(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> list[ExpenseReportRow]:
    return [
        ExpenseReportRow(**row)
        for row in reports.expense_report_rows(db, range_.date_from, range_.date_to)
    ]


@router.get(
    "/product-breakdown",
    response_model=list[ProductBreakdownRow],
    summary="Revenue and margin by product",
)
def product_breakdown(
    db: DbSession, _: CurrentUser, range_: DateRange = RangeDep
) -> list[ProductBreakdownRow]:
    return [
        ProductBreakdownRow(**row)
        for row in reports.product_breakdown(db, range_.date_from, range_.date_to)
    ]


# --------------------------------------------------------------------------- #
# CSV export
# --------------------------------------------------------------------------- #
@router.get("/export/collections.csv", summary="CSV: daily procurement by farmer")
def export_collections(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> Response:
    rows = reports.milk_report_rows(db, range_.date_from, range_.date_to)
    content = reports.to_csv(
        [
            "Date",
            "Farmer ID",
            "Farmer",
            "Morning (L)",
            "Evening (L)",
            "Total (L)",
            "Amount",
        ],
        [
            [
                r["date"],
                r["farmer_id"],
                r["farmer_name"],
                r["morning_liters"],
                r["evening_liters"],
                r["total_liters"],
                r["amount"],
            ]
            for r in rows
        ],
    )
    return _csv_response(f"milk-collections-{_slug(range_.date_from, range_.date_to)}.csv", content)


@router.get("/export/sales.csv", summary="CSV: daily sales")
def export_sales(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> Response:
    rows = reports.sales_report_rows(db, range_.date_from, range_.date_to)
    content = reports.to_csv(
        ["Date", "Invoices", "Quantity", "Subtotal", "Discount", "Total", "Cost", "Profit"],
        [
            [
                r["date"],
                r["invoices"],
                r["quantity"],
                r["subtotal"],
                r["discount"],
                r["total"],
                r["cost"],
                r["profit"],
            ]
            for r in rows
        ],
    )
    return _csv_response(f"sales-{_slug(range_.date_from, range_.date_to)}.csv", content)


@router.get("/export/products.csv", summary="CSV: product-wise revenue")
def export_products(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> Response:
    rows = reports.product_breakdown(db, range_.date_from, range_.date_to)
    content = reports.to_csv(
        ["SKU", "Product", "Quantity", "Revenue", "Cost", "Profit"],
        [
            [r["sku"], r["name"], r["quantity"], r["amount"], r["cost"], r["profit"]]
            for r in rows
        ],
    )
    return _csv_response(f"products-{_slug(range_.date_from, range_.date_to)}.csv", content)


@router.get("/export/expenses.csv", summary="CSV: expenses by category")
def export_expenses(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> Response:
    rows = reports.expense_report_rows(db, range_.date_from, range_.date_to)
    content = reports.to_csv(
        ["Category", "Entries", "Amount"],
        [[r["category_name"], r["entries"], r["amount"]] for r in rows],
    )
    return _csv_response(f"expenses-{_slug(range_.date_from, range_.date_to)}.csv", content)


@router.get("/export/production.csv", summary="CSV: daily production")
def export_production(db: DbSession, _: CurrentUser, range_: DateRange = RangeDep) -> Response:
    rows = reports.production_report_rows(db, range_.date_from, range_.date_to)
    content = reports.to_csv(
        ["Date", "Batches", "Input quantity", "Output quantity", "Waste", "Cost"],
        [
            [
                r["date"],
                r["batches"],
                r["input_quantity"],
                r["output_quantity"],
                r["waste_quantity"],
                r["cost"],
            ]
            for r in rows
        ],
    )
    return _csv_response(f"production-{_slug(range_.date_from, range_.date_to)}.csv", content)


@router.get("/export/inventory-movements.csv", summary="CSV: stock movement ledger")
def export_movements(
    db: DbSession,
    _: CurrentUser,
    range_: DateRange = RangeDep,
    product_id: int | None = Query(default=None),
) -> Response:
    rows = reports.inventory_movements(
        db, range_.date_from, range_.date_to, product_id=product_id, limit=100_000
    )
    content = reports.to_csv(
        ["Date", "Product", "Type", "Quantity", "Unit cost", "Value", "Balance", "Reference"],
        [
            [
                m.occurred_on,
                m.product.name if m.product else m.product_id,
                m.movement_type.value,
                m.quantity,
                m.unit_cost,
                m.value,
                m.balance_after,
                f"{m.reference_type or ''}{'#' + str(m.reference_id) if m.reference_id else ''}",
            ]
            for m in rows
        ],
    )
    return _csv_response(
        f"inventory-movements-{_slug(range_.date_from, range_.date_to)}.csv", content
    )
