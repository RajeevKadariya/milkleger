from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel

from app.models.enums import ProductCategory
from app.schemas.common import ORMModel


class AuditLogOut(ORMModel):
    id: int
    actor_id: int | None
    actor_email: str | None
    action: str
    entity_type: str
    entity_id: str | None
    summary: str | None
    changes: dict | None
    ip_address: str | None
    created_at: dt.datetime


class SettingOut(ORMModel):
    key: str
    value: str | None
    description: str | None
    updated_at: dt.datetime


class SettingUpdate(BaseModel):
    value: str | None = None


# --------------------------------------------------------------------------- #
# Dashboard & reports
# --------------------------------------------------------------------------- #
class MetricPair(BaseModel):
    label: str
    value: Decimal
    previous: Decimal | None = None
    delta_percent: Decimal | None = None


class ProductSlice(BaseModel):
    product_id: int
    name: str
    category: ProductCategory
    quantity: Decimal
    amount: Decimal


class TrendPoint(BaseModel):
    date: dt.date
    milk_liters: Decimal
    sales_amount: Decimal
    expense_amount: Decimal


class LowStockItem(BaseModel):
    product_id: int
    name: str
    quantity_on_hand: Decimal
    reorder_level: Decimal
    unit: str


class OutstandingCustomer(BaseModel):
    customer_id: int
    name: str
    balance_due: Decimal
    credit_limit: Decimal
    is_over_limit: bool


class OutstandingFarmer(BaseModel):
    farmer_id: int
    name: str
    balance_payable: Decimal


class DashboardSummary(BaseModel):
    as_of: dt.date
    today: dict
    month: dict
    outstanding: dict
    inventory: dict
    profit: dict
    trend: list[TrendPoint]
    top_products: list[ProductSlice]
    low_stock: list[LowStockItem]
    top_debtors: list[OutstandingCustomer]
    payables: list[OutstandingFarmer]


class ReportRange(BaseModel):
    date_from: dt.date
    date_to: dt.date


class ReportSummary(BaseModel):
    range: ReportRange
    milk_liters: Decimal
    milk_cost: Decimal
    production_batches: int
    production_output: Decimal
    sales_total: Decimal
    sales_cost: Decimal
    gross_profit: Decimal
    collections_total: Decimal
    expenses_total: Decimal
    net_profit: Decimal


class ProfitReport(BaseModel):
    range: ReportRange
    revenue: Decimal
    cost_of_goods: Decimal
    gross_profit: Decimal
    milk_purchase_cost: Decimal
    operating_expenses: Decimal
    net_profit: Decimal
    gross_margin_percent: Decimal
    net_margin_percent: Decimal
    expense_by_category: list[dict]
    revenue_by_product: list[ProductSlice]


class MilkReportRow(BaseModel):
    date: dt.date
    farmer_id: int
    farmer_name: str
    morning_liters: Decimal
    evening_liters: Decimal
    total_liters: Decimal
    amount: Decimal


class SalesReportRow(BaseModel):
    date: dt.date
    invoices: int
    quantity: Decimal
    subtotal: Decimal
    discount: Decimal
    total: Decimal
    cost: Decimal
    profit: Decimal


class ProductionReportRow(BaseModel):
    date: dt.date
    batches: int
    input_quantity: Decimal
    output_quantity: Decimal
    waste_quantity: Decimal
    cost: Decimal


class ExpenseReportRow(BaseModel):
    category_id: int
    category_name: str
    entries: int
    amount: Decimal


class ProductBreakdownRow(BaseModel):
    product_id: int
    sku: str
    name: str
    quantity: Decimal
    amount: Decimal
    cost: Decimal
    profit: Decimal
