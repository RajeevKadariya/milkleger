#!/usr/bin/env bash
#
# MilkLedger — reinitialize (and optionally run) the backend + frontend.
#
#   scripts/reinit.sh                 # ensure deps, migrate, seed if empty, run both
#   scripts/reinit.sh --fresh         # DESTRUCTIVE: wipe the SQLite DB, migrate, reseed, run
#   scripts/reinit.sh --no-run        # set everything up but don't start any server
#   scripts/reinit.sh --backend-only  # only the backend (init + run)
#   scripts/reinit.sh --frontend-only # only the frontend (init + run)
#
# Env overrides:
#   BACKEND_PORT (default 8010)   FRONTEND_PORT (default 5173)
#   DATABASE_URL (default sqlite:///./dev.db)     SECRET_KEY (default dev-secret-key)
#   PYTHON_BIN   (default python3)
#
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ROOT=$(cd "$SCRIPT_DIR/.." && pwd)
BACKEND_DIR="$ROOT/backend"
FRONTEND_DIR="$ROOT/frontend"

BACKEND_PORT="${BACKEND_PORT:-8010}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"
DATABASE_URL="${DATABASE_URL:-sqlite:///./dev.db}"
SECRET_KEY="${SECRET_KEY:-dev-secret-key}"
PYTHON_BIN="${PYTHON_BIN:-python3}"

FRESH=0
DO_INSTALL=1
DO_RUN=1
BACKEND_ONLY=0
FRONTEND_ONLY=0
BACKEND_PID=""

# ---------------------------------------------------------------- output ----
if [[ -t 1 ]]; then
  BOLD=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; GRN=$'\033[32m'
  YEL=$'\033[33m'; CYN=$'\033[36m'; RST=$'\033[0m'
else
  BOLD=""; DIM=""; RED=""; GRN=""; YEL=""; CYN=""; RST=""
fi
step() { printf '%s\n' "${BOLD}${CYN}==>${RST} ${BOLD}$*${RST}"; }
ok()   { printf '%s\n' "    ${GRN}✓${RST} $*"; }
warn() { printf '%s\n' "    ${YEL}!${RST} $*"; }
die()  { printf '%s\n' "${RED}error:${RST} $*" >&2; exit 1; }

usage() {
  sed -n '3,15p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

# ------------------------------------------------------------- options ----
while [[ $# -gt 0 ]]; do
  case "$1" in
    --fresh)         FRESH=1 ;;
    --no-install)    DO_INSTALL=0 ;;
    --no-run)        DO_RUN=0 ;;
    --backend-only)  BACKEND_ONLY=1 ;;
    --frontend-only) FRONTEND_ONLY=1 ;;
    -h|--help)       usage; exit 0 ;;
    *) die "unknown option: $1  (try --help)" ;;
  esac
  shift
done
[[ $BACKEND_ONLY -eq 1 && $FRONTEND_ONLY -eq 1 ]] && die "--backend-only and --frontend-only are mutually exclusive"
DO_BACKEND=$(( 1 - FRONTEND_ONLY ))
DO_FRONTEND=$(( 1 - BACKEND_ONLY ))

# ------------------------------------------------------- prerequisites ----
check_python() {
  command -v "$PYTHON_BIN" >/dev/null 2>&1 || die "$PYTHON_BIN not found (set PYTHON_BIN=…)"
  if ! "$PYTHON_BIN" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)'; then
    die "Python >= 3.11 required, found $("$PYTHON_BIN" --version 2>&1)"
  fi
}
check_node() {
  command -v node >/dev/null 2>&1 || die "node not found (Node ^20.19 || >=22.12 required)"
  command -v npm  >/dev/null 2>&1 || die "npm not found"
  if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);
      process.exit(((a===20&&b>=19)||(a===22&&b>=12)||a>22)?0:1)'; then
    die "Node $(node --version) is unsupported — Vite 8 needs ^20.19 || >=22.12"
  fi
}

# Path of the SQLite file for the current DATABASE_URL ('' when not a file DB).
sqlite_path() {
  case "$DATABASE_URL" in
    sqlite:///*) : ;;
    *) return 0 ;;
  esac
  local p="${DATABASE_URL#sqlite:///}"
  [[ -z "$p" || "$p" == ":memory:" ]] && return 0
  printf '%s' "$p"
}

db_state() {  # prints: missing | empty | seeded | n/a
  local path; path=$(sqlite_path)
  [[ -z "$path" ]] && { echo "n/a"; return 0; }
  # Paths are relative to the backend dir (that's where uvicorn/alembic run).
  [[ "$path" != /* ]] && path="$BACKEND_DIR/$path"
  [[ -f "$path" ]] || { echo "missing"; return 0; }
  "$PYTHON_BIN" - "$path" <<'PY'
import sqlite3, sys
con = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
try:
    has = con.execute(
        "select count(*) from sqlite_master where type='table' and name='users'"
    ).fetchone()[0]
    if not has:
        print("empty"); raise SystemExit(0)
    n = con.execute("select count(*) from users").fetchone()[0]
    print("seeded" if n else "empty")
finally:
    con.close()
PY
}

# ------------------------------------------------------------- backend ----
init_backend() {
  step "Backend — dependencies"
  [[ -d "$BACKEND_DIR" ]] || die "no backend/ directory at $BACKEND_DIR"
  cd "$BACKEND_DIR"

  if [[ ! -d .venv ]]; then
    "$PYTHON_BIN" -m venv .venv
    ok "created .venv"
  else
    ok "reusing .venv"
  fi
  # shellcheck disable=SC1091
  source .venv/bin/activate

  if [[ $DO_INSTALL -eq 1 ]]; then
    python -m pip install --quiet --upgrade pip
    local reqs=(-r requirements.txt)
    [[ -f requirements-dev.txt ]] && reqs+=(-r requirements-dev.txt)
    python -m pip install --quiet "${reqs[@]}"
    ok "installed runtime + dev requirements"
  else
    warn "skipped pip install (--no-install)"
  fi

  step "Backend — database"
  export DATABASE_URL SECRET_KEY
  if [[ $FRESH -eq 1 ]]; then
    local path; path=$(sqlite_path)
    if [[ -n "$path" ]]; then
      [[ "$path" != /* ]] && path="$BACKEND_DIR/$path"
      rm -f "$path" "$path-shm" "$path-wal"
      ok "deleted $(basename "$path") (--fresh)"
    else
      warn "--fresh ignored: DATABASE_URL is not a SQLite file"
    fi
  fi

  if ! alembic_out=$(python -m alembic upgrade head 2>&1); then
    printf '%s\n' "$alembic_out" >&2
    die "alembic upgrade head failed"
  fi
  ok "alembic upgrade head"

  local state; state=$(db_state)
  if [[ $FRESH -eq 1 || "$state" != "seeded" ]]; then
    python -m app.seed --reset >/dev/null
    ok "seeded demo data (state was: $state)"
  else
    ok "database already seeded — leaving data untouched"
  fi
}

run_backend() {
  step "Backend — serving"
  cd "$BACKEND_DIR"
  # shellcheck disable=SC1091
  source .venv/bin/activate
  export DATABASE_URL SECRET_KEY
  ok "http://127.0.0.1:${BACKEND_PORT}  ${DIM}(API docs at /docs, health at /health)${RST}"
  exec python -m uvicorn app.main:app --reload --host 127.0.0.1 --port "$BACKEND_PORT"
}

wait_for_backend() {
  local tries=60
  printf '%s' "    … waiting for the API to accept connections"
  while (( tries-- > 0 )); do
    if curl -fsS "http://127.0.0.1:${BACKEND_PORT}/health" >/dev/null 2>&1; then
      printf '\n'; ok "backend is up"
      return 0
    fi
    printf '.'
    sleep 0.5
  done
  printf '\n'; warn "backend did not answer /health in time — starting the frontend anyway"
}

# ------------------------------------------------------------ frontend ----
init_frontend() {
  step "Frontend — dependencies"
  [[ -d "$FRONTEND_DIR" ]] || die "no frontend/ directory at $FRONTEND_DIR"
  cd "$FRONTEND_DIR"
  if [[ $DO_INSTALL -eq 1 ]]; then
    npm install --no-fund --no-audit
    ok "npm install complete"
  elif [[ ! -d node_modules ]]; then
    die "--no-install given but frontend/node_modules is missing"
  else
    warn "skipped npm install (--no-install)"
  fi
}

run_frontend() {
  step "Frontend — serving"
  cd "$FRONTEND_DIR"
  export VITE_API_TARGET="http://127.0.0.1:${BACKEND_PORT}"
  ok "http://localhost:${FRONTEND_PORT}  ${DIM}(/api proxied → ${VITE_API_TARGET})${RST}"
  # --strictPort: fail loudly instead of silently binding another port.
  exec npm run dev -- --port "$FRONTEND_PORT" --strictPort
}

cleanup() {
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
    printf '\n'; warn "stopped background backend (pid $BACKEND_PID)"
  fi
}

# ---------------------------------------------------------------- main ----
printf '%s\n' "${BOLD}MilkLedger — reinitialize${RST} ${DIM}(root: $ROOT)${RST}"
[[ $FRESH -eq 1 ]] && warn "--fresh: the SQLite database will be deleted and reseeded"

[[ $DO_BACKEND  -eq 1 ]] && check_python
[[ $DO_FRONTEND -eq 1 ]] && check_node

[[ $DO_BACKEND  -eq 1 ]] && init_backend
[[ $DO_FRONTEND -eq 1 ]] && init_frontend

if [[ $DO_RUN -eq 0 ]]; then
  step "Done (setup only)"
  ok "backend :  cd backend && source .venv/bin/activate && export DATABASE_URL=\"$DATABASE_URL\" SECRET_KEY=\"$SECRET_KEY\" && python -m uvicorn app.main:app --reload --port $BACKEND_PORT"
  ok "frontend:  cd frontend && npm run dev"
  ok "login   :  admin@milkleger.app / Admin@12345"
  exit 0
fi

if [[ $DO_BACKEND -eq 1 && $DO_FRONTEND -eq 1 ]]; then
  run_backend & BACKEND_PID=$!
  trap cleanup EXIT INT TERM
  wait_for_backend
  step "Ready"
  ok "login: admin@milkleger.app / Admin@12345   (staff: staff@milkleger.app / Staff@12345)"
  run_frontend
elif [[ $DO_BACKEND -eq 1 ]]; then
  run_backend
else
  run_frontend
fi
