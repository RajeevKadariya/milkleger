"""Dashboard aggregation endpoint."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.schemas.reports import DashboardSummary
from app.services import reports

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardSummary, summary="Operational and financial overview")
def get_dashboard(db: DbSession, _: CurrentUser, as_of: dt.date | None = None) -> DashboardSummary:
    return DashboardSummary(**reports.dashboard(db, as_of))
