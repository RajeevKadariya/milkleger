"""Engine / session factory, request-scoped session middleware, DB dependency."""
from __future__ import annotations

from collections.abc import Iterator
from contextvars import ContextVar

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import settings

_connect_args: dict = {}
_engine_kwargs: dict = {}

if settings.database_url.startswith("sqlite"):
    _connect_args = {"check_same_thread": False}
    if ":memory:" in settings.database_url or settings.database_url.endswith("sqlite://"):
        _engine_kwargs["poolclass"] = StaticPool
else:
    _engine_kwargs.update(
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_pre_ping=True,
        pool_recycle=1800,
    )

engine: Engine = create_engine(
    settings.database_url,
    echo=settings.db_echo,
    future=True,
    connect_args=_connect_args,
    **_engine_kwargs,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)

#: The session owned by the middleware for the request currently being served.
_current_session: ContextVar[Session | None] = ContextVar("milkleger_db_session", default=None)


@event.listens_for(engine, "connect")
def _set_sqlite_pragmas(dbapi_connection, _record) -> None:  # noqa: ANN001
    """Enable FK enforcement + WAL on SQLite so behaviour matches PostgreSQL."""
    if not settings.database_url.startswith("sqlite"):
        return
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA busy_timeout=10000")
    cursor.close()


class DBSessionMiddleware:
    """Owns one transaction per API request and commits it *before* responding.

    FastAPI runs the teardown of ``yield`` dependencies **after** the response has
    been sent, so committing there lets a client observe — or a crash lose — a
    write it was already told succeeded. This middleware instead commits the
    request's session as soon as the response status is known and before any
    bytes are streamed back, and rolls back whenever the request did not succeed.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or not scope["path"].startswith(settings.api_v1_prefix):
            await self.app(scope, receive, send)
            return

        db = SessionLocal()
        token = _current_session.set(db)
        resolved = False

        async def send_and_commit(message: Message) -> None:
            nonlocal resolved
            if not resolved and message["type"] == "http.response.start":
                resolved = True
                if message["status"] < 400:
                    db.commit()
                else:
                    db.rollback()
            await send(message)

        try:
            await self.app(scope, receive, send_and_commit)
        except Exception:
            if not resolved:
                resolved = True
                db.rollback()
            raise
        finally:
            if not resolved:  # client disconnected before a response was produced
                db.rollback()
            _current_session.reset(token)
            db.close()


def get_db() -> Iterator[Session]:
    """Request-scoped session.

    Within an API request this yields the session created by
    :class:`DBSessionMiddleware`; the middleware owns committing it. Outside a
    request (scripts, tests calling the dependency directly) a private session is
    created and committed on exit, preserving the previous behaviour.
    """
    db = _current_session.get()
    if db is not None:
        try:
            yield db
        except Exception:
            db.rollback()
            raise
        return

    own_session = SessionLocal()
    try:
        yield own_session
        own_session.commit()
    except Exception:
        own_session.rollback()
        raise
    finally:
        own_session.close()


def supports_row_locking() -> bool:
    """``SELECT ... FOR UPDATE`` is a no-op / syntax error on SQLite."""
    return not settings.database_url.startswith("sqlite")
