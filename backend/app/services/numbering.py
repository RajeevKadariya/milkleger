"""Human-readable document numbering.

Numbers are derived from the row's primary key after a flush, which makes them
unique without a separate sequence table and therefore safe under concurrency.
A random placeholder satisfies the unique constraint until the real number is
assigned inside the same transaction.
"""
from __future__ import annotations

import datetime as dt
import uuid

from sqlalchemy.orm import Session


def placeholder(prefix: str) -> str:
    return f"{prefix}-TMP-{uuid.uuid4().hex[:16]}"


def format_number(prefix: str, pk: int, *, when: dt.date | None = None, width: int = 5) -> str:
    if when is not None:
        return f"{prefix}-{when:%Y%m}-{pk:0{width}d}"
    return f"{prefix}-{pk:0{width}d}"


def assign_number(
    db: Session,
    obj,
    field: str,
    prefix: str,
    *,
    when: dt.date | None = None,
    width: int = 5,
) -> str:
    """Flush ``obj`` to obtain its PK, then set ``field`` to the final number."""
    if getattr(obj, field) and not str(getattr(obj, field)).startswith(f"{prefix}-TMP-"):
        return str(getattr(obj, field))
    if not getattr(obj, field):
        setattr(obj, field, placeholder(prefix))
    db.flush()
    number = format_number(prefix, obj.id, when=when, width=width)
    setattr(obj, field, number)
    db.flush()
    return number


def next_code(db: Session, model, prefix: str, *, when: dt.date | None = None, width: int = 4) -> str:
    """Sequential display code for master data (F-0001, C-0001, PRD-0007 ...)."""
    db.flush()
    from sqlalchemy import func, select

    max_id = db.scalar(select(func.max(model.id))) or 0
    return format_number(prefix, max_id + 1, when=when, width=width)
