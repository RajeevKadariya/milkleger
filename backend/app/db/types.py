"""Custom SQLAlchemy column types that keep decimals exact everywhere.

SQLite has no native decimal type, so SQLAlchemy would otherwise round-trip
values through ``float``.  These decorators force the bind and result paths
through :class:`decimal.Decimal` with an explicit rounding mode, which keeps
SQLite (tests / zero-dependency local runs) consistent with PostgreSQL.

``quantum`` is the rounding step, deliberately *not* named ``scale`` so that
attribute lookups such as ``column.type.scale`` still proxy to the underlying
:class:`~sqlalchemy.Numeric` implementation.
"""
from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import Numeric
from sqlalchemy.types import TypeDecorator

MONEY_PRECISION = 18
MONEY_SCALE = 2
QTY_PRECISION = 14
QTY_SCALE = 3

_CENT = Decimal("0.01")
_MILLI = Decimal("0.001")


def to_decimal(value: object) -> Decimal:
    """Coerce ``int`` / ``float`` / ``str`` / ``Decimal`` to Decimal safely."""
    if isinstance(value, Decimal):
        return value
    if isinstance(value, float):
        # repr() gives the shortest string that round-trips the float.
        return Decimal(repr(value))
    return Decimal(str(value))


def money(value: object) -> Decimal:
    """Round to 2 decimal places, half-up."""
    return to_decimal(value).quantize(_CENT, rounding=ROUND_HALF_UP)


def qty(value: object) -> Decimal:
    """Round to 3 decimal places, half-up."""
    return to_decimal(value).quantize(_MILLI, rounding=ROUND_HALF_UP)


class _DecimalType(TypeDecorator):
    cache_ok = True
    quantum = _CENT
    impl = Numeric(MONEY_PRECISION, MONEY_SCALE)

    def process_bind_param(self, value, dialect):  # noqa: ANN001
        if value is None:
            return None
        return to_decimal(value).quantize(self.quantum, rounding=ROUND_HALF_UP)

    def process_result_value(self, value, dialect):  # noqa: ANN001
        if value is None:
            return None
        return to_decimal(value).quantize(self.quantum, rounding=ROUND_HALF_UP)


class Money(_DecimalType):
    """NUMERIC(18, 2) — monetary amounts."""

    # SQLAlchemy reads ``cache_ok`` from the concrete class's __dict__ only,
    # so every subclass must declare it (it is not inherited).
    cache_ok = True
    impl = Numeric(MONEY_PRECISION, MONEY_SCALE)
    quantum = _CENT


class Quantity(_DecimalType):
    """NUMERIC(14, 3) — litres, kilograms, pieces."""

    cache_ok = True
    impl = Numeric(QTY_PRECISION, QTY_SCALE)
    quantum = _MILLI


class Percentage(_DecimalType):
    """NUMERIC(6, 2) — fat %, SNF %, discount %, ..."""

    cache_ok = True
    impl = Numeric(6, 2)
    quantum = _CENT
