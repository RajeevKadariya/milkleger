"""Typed access to the ``app_settings`` key/value store."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.audit import AppSetting

DEFAULTS: dict[str, tuple[str, str]] = {
    "business_name": ("MilkLedger Dairy", "Printed on invoices and reports"),
    "currency": ("INR", "ISO currency code used for display"),
    "default_milk_rate": ("42.00", "Fallback rate per litre when a farmer has none"),
    "fiscal_year_start_month": ("4", "First month of the financial year (1-12)"),
    "low_stock_alerts": ("true", "Show low-stock warnings on the dashboard"),
    "raw_milk_product_sku": (
        "MILK-RAW",
        "Product that milk collections are received into (blank disables stock intake)",
    ),
}


def ensure_defaults(db: Session) -> None:
    existing = {row.key for row in db.query(AppSetting).all()}
    for key, (value, description) in DEFAULTS.items():
        if key not in existing:
            db.add(AppSetting(key=key, value=value, description=description))
    db.flush()


def get_value(db: Session, key: str, default: str | None = None) -> str | None:
    setting = db.get(AppSetting, key)
    if setting is not None and setting.value is not None:
        return setting.value
    if key in DEFAULTS:
        return DEFAULTS[key][0]
    return default
