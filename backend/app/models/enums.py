"""Shared enumerations.

Stored as ``VARCHAR`` + ``CHECK`` (``native_enum=False``) so the schema behaves
identically on PostgreSQL and SQLite and needs no Postgres-specific migration
steps.
"""
from __future__ import annotations

import enum

from sqlalchemy import Enum as SAEnum


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    STAFF = "staff"


class Shift(str, enum.Enum):
    MORNING = "morning"
    EVENING = "evening"


class ProductCategory(str, enum.Enum):
    RAW_MILK = "raw_milk"
    YOGURT = "yogurt"
    PANEER = "paneer"
    GHEE = "ghee"
    BUTTER = "butter"
    OTHER = "other"


class Unit(str, enum.Enum):
    LITER = "liter"
    KILOGRAM = "kilogram"
    PIECE = "piece"


class PaymentMethod(str, enum.Enum):
    CASH = "cash"
    BANK_TRANSFER = "bank_transfer"
    UPI = "upi"
    CHEQUE = "cheque"
    CARD = "card"
    OTHER = "other"


class SaleType(str, enum.Enum):
    CASH = "cash"
    CREDIT = "credit"


class DocumentStatus(str, enum.Enum):
    POSTED = "posted"
    REVERSED = "reversed"


class BatchStatus(str, enum.Enum):
    DRAFT = "draft"
    COMPLETED = "completed"
    REVERSED = "reversed"


class MovementType(str, enum.Enum):
    OPENING = "opening"
    PURCHASE = "purchase"
    PRODUCTION_IN = "production_in"
    PRODUCTION_OUT = "production_out"
    SALE = "sale"
    SPOILAGE = "spoilage"
    ADJUSTMENT = "adjustment"
    REVERSAL = "reversal"
    RETURN_IN = "return_in"


def enum_column(py_enum: type[enum.Enum], name: str) -> SAEnum:
    """Portable Enum column type (VARCHAR + CHECK, no native PG type)."""
    return SAEnum(
        py_enum,
        name=name,
        native_enum=False,
        validate_strings=True,
        length=32,
        values_callable=lambda e: [m.value for m in e],
    )
