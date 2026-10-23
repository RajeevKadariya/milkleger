#!/usr/bin/env python3
"""MilkLedger — inspect the database without installing a SQL client.

Everything the app stores lives in one SQLite file (backend/dev.db by default).
This script opens it with Python's built-in sqlite3 module, so there is nothing
extra to install.

  scripts/db.sh                          list every table and how many rows it has
  scripts/db.sh "select * from users"    run one SQL statement and print the result
  scripts/db.sh --interactive            type SQL one statement at a time  (.quit to leave)
  scripts/db.sh --write                  allow INSERT / UPDATE / DELETE (read-only otherwise)
  scripts/db.sh --schema users           show the CREATE TABLE statement
  scripts/db.sh --file other.db …        use a different database file
  scripts/db.sh --limit 500 …            print up to 500 rows (default 100; 0 = all)

Read-only unless you pass --write. It is safe to run while the app is running.
"""

from __future__ import annotations

import argparse
import os
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "backend" / "dev.db"

BOLD, DIM, RED, YEL, RST = (
    ("\033[1m", "\033[2m", "\033[31m", "\033[33m", "\033[0m") if sys.stdout.isatty() else ("",) * 5
)


def resolve_db(explicit: str | None) -> Path:
    if explicit:
        return Path(explicit).expanduser().resolve()
    url = os.environ.get("DATABASE_URL", "")
    if url.startswith("sqlite:///"):
        raw = url[len("sqlite:///") :]
        if raw and raw != ":memory:":
            p = Path(raw)
            return (p if p.is_absolute() else ROOT / "backend" / p).resolve()
    return DEFAULT_DB


def connect(path: Path, write: bool) -> sqlite3.Connection:
    if not path.exists():
        sys.exit(
            f"{RED}No database at {path}{RST}\n"
            "Start the app once (./run.sh) and it will be created and filled with demo data."
        )
    if write:
        con = sqlite3.connect(path, timeout=5)
        con.execute("pragma foreign_keys = on")
        return con
    return sqlite3.connect(f"file:{path}?mode=ro", uri=True)


def human_size(n: int) -> str:
    for unit in ("B", "KB", "MB", "GB"):
        if n < 1024 or unit == "GB":
            return f"{n:.0f} {unit}" if unit == "B" else f"{n:.1f} {unit}"
        n /= 1024
    return f"{n:.1f} GB"


def cell(value: object, width: int) -> str:
    if value is None:
        text = f"{DIM}NULL{RST}"
        shown = len("NULL")
    else:
        text = str(value).replace("\n", " ")
        if len(text) > width:
            text = text[: width - 1] + "…"
        shown = len(text)
    return text + " " * (width - shown)


def print_rows(cursor: sqlite3.Cursor, limit: int) -> None:
    if cursor.description is None:
        print(f"  {DIM}ok — {cursor.rowcount} row(s) affected{RST}")
        return
    headers = [d[0] for d in cursor.description]
    rows = cursor.fetchall() if limit <= 0 else cursor.fetchmany(limit + 1)
    truncated = limit > 0 and len(rows) > limit
    rows = rows[:limit] if truncated else rows

    if not rows:
        print(f"  {DIM}(no rows){RST}")
        return

    widths = [min(max(len(h), *(len(str(r[i])) if r[i] is not None else 4 for r in rows)), 40)
              for i, h in enumerate(headers)]
    print("  " + "  ".join(f"{BOLD}{h:<{w}}{RST}" for h, w in zip(headers, widths, strict=True)))
    print("  " + "  ".join("─" * w for w in widths))
    for row in rows:
        print("  " + "  ".join(cell(v, w) for v, w in zip(row, widths, strict=True)))
    print(f"  {DIM}{len(rows)} row(s){RST}" + (f" {YEL}(use --limit 0 for the rest){RST}" if truncated else ""))


def list_tables(con: sqlite3.Connection) -> None:
    names = [
        r[0]
        for r in con.execute(
            "select name from sqlite_master where type='table' "
            "and name not like 'sqlite_%' order by name"
        )
    ]
    print(f"  {BOLD}{'table':<24}{'rows':>8}{RST}")
    print(f"  {'─' * 24}{'─' * 8:>8}")
    total = 0
    for name in names:
        n = con.execute(f'select count(*) from "{name}"').fetchone()[0]
        total += n
        print(f"  {name:<24}{n:>8,}")
    print(f"  {DIM}{len(names)} tables, {total:,} rows{RST}")
    print(f"\n  {DIM}query one:  scripts/db.sh \"select * from users\"{RST}")


def show_schema(con: sqlite3.Connection, table: str | None) -> None:
    if table:
        row = con.execute(
            "select sql from sqlite_master where type='table' and name=?", (table,)
        ).fetchone()
        if not row:
            sys.exit(f"{RED}no such table:{RST} {table}")
        print(row[0])
        return
    for name, sql in con.execute(
        "select name, sql from sqlite_master where type='table' "
        "and name not like 'sqlite_%' order by name"
    ):
        print(f"{BOLD}{name}{RST}")
        print(sql or "")
        print()


def explain(con: sqlite3.Connection, sql: str) -> None:
    try:
        for row in con.execute("explain query plan " + sql):
            print("  " + "  ".join(str(v) for v in row))
    except sqlite3.Error as exc:
        print(f"  {YEL}{exc}{RST}")


def run(con: sqlite3.Connection, sql: str, limit: int, verbose: bool = False) -> bool:
    try:
        cur = con.execute(sql)
    except sqlite3.OperationalError as exc:
        msg = str(exc)
        if "readonly" in msg:
            print(f"  {YEL}That would modify the database. Re-run with --write if you really mean it.{RST}")
        else:
            print(f"  {RED}{msg}{RST}")
        return False
    except sqlite3.Error as exc:
        print(f"  {RED}{exc}{RST}")
        if verbose:
            explain(con, sql)
        return False
    print_rows(cur, limit)
    try:
        con.commit()  # no-op for SELECTs; makes --write actually stick
    except sqlite3.Error:
        pass
    return True


def interactive(con: sqlite3.Connection, limit: int, write: bool) -> None:
    mode = "read-write" if write else "read-only"
    print(f"  {DIM}SQLite shell ({mode}). One statement per line, end with ';'. .quit to exit.{RST}")
    while True:
        try:
            line = input(f"{BOLD}sql>{RST} ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            return
        if not line:
            continue
        if line in {".quit", ".exit", "quit", "exit", "\\q"}:
            return
        if line in {".tables", "\\dt"}:
            list_tables(con)
            continue
        if line in {".help", "\\?"}:
            print("  .tables  .quit   or type any SQL statement")
            continue
        run(con, line, limit, verbose=True)


def main() -> None:
    ap = argparse.ArgumentParser(add_help=False)
    ap.add_argument("sql", nargs="*")
    ap.add_argument("--file", default=None)
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--interactive", "-i", action="store_true")
    ap.add_argument("--tables", action="store_true")
    ap.add_argument("--schema", nargs="?", const="", default=None)
    ap.add_argument("--limit", type=int, default=100)
    ap.add_argument("--help", "-h", action="store_true")
    args = ap.parse_args()

    if args.help:
        print(__doc__)
        return

    path = resolve_db(args.file)
    con = connect(path, args.write)
    size = human_size(path.stat().st_size)
    mode = f"{YEL}read-write{RST}" if args.write else "read-only"
    print(f"\n  {BOLD}{path}{RST}  {DIM}({size}, {mode}){RST}\n")

    try:
        if args.schema is not None:
            show_schema(con, args.schema or None)
        elif args.tables:
            list_tables(con)
        elif args.sql:
            run(con, " ".join(args.sql), args.limit, verbose=True)
        elif args.interactive:
            interactive(con, args.limit, args.write)
        else:
            list_tables(con)
    except BrokenPipeError:
        pass
    finally:
        con.close()
    print()


if __name__ == "__main__":
    main()
