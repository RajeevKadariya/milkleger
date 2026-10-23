#!/usr/bin/env bash
#
# MilkLedger — the one command you need.
#
#   ./run.sh                  install anything missing, prepare the database, start API + web app
#   ./run.sh --fresh          same, but DELETE the local database first and reseed demo data
#   ./run.sh --no-run         install + prepare only (nothing is started)
#   ./run.sh --force-install  reinstall Python/npm packages even if nothing looks missing
#   ./run.sh --open           open the web app in a browser once it is up
#   ./run.sh --yes            skip the --fresh confirmation prompt (for unattended use)
#
# Idempotent: run it as often as you like. It only installs what is missing, only migrates
# what needs migrating, and only seeds an EMPTY database. Existing data is never touched
# unless you pass --fresh.
#
# Env overrides:
#   BACKEND_PORT=8010   FRONTEND_PORT=5173   PYTHON_BIN=python3
#   DATABASE_URL=sqlite:///./dev.db         SECRET_KEY=dev-secret-key
#
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
BACKEND_DIR="$ROOT/backend"
FRONTEND_DIR="$ROOT/frontend"
RUN_DIR="$ROOT/.run"
LOG_BACKEND="$RUN_DIR/backend.log"
LOG_FRONTEND="$RUN_DIR/frontend.log"

BACKEND_PORT="${BACKEND_PORT:-8010}"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"
DATABASE_URL="${DATABASE_URL:-sqlite:///./dev.db}"
SECRET_KEY="${SECRET_KEY:-dev-secret-key}"
PYTHON_BIN="${PYTHON_BIN:-python3}"

FRESH=0
DO_RUN=1
FORCE_INSTALL=0
OPEN_BROWSER=0
ASSUME_YES=0

BACKEND_PID=""
BACKEND_REUSED=0
FRONTEND_REUSED=0
CLEANED=0

# ---------------------------------------------------------------- output ----
if [[ -t 1 ]]; then
  BOLD=$'\033[1m'; DIM=$'\033[2m'; RED=$'\033[31m'; GRN=$'\033[32m'
  YEL=$'\033[33m'; CYN=$'\033[36m'; RST=$'\033[0m'
else
  BOLD=""; DIM=""; RED=""; GRN=""; YEL=""; CYN=""; RST=""
fi
step() { printf '\n%s\n' "${BOLD}${CYN}==>${RST} ${BOLD}$*${RST}"; }
ok()   { printf '    %s✓%s %s\n' "$GRN" "$RST" "$*"; }
info() { printf '    %s…%s %s\n' "$DIM" "$RST" "$*"; }
warn() { printf '    %s!%s %s\n' "$YEL" "$RST" "$*"; }
die()  { printf '\n%sError:%s %s\n' "$RED" "$RST" "$*" >&2; exit 1; }

usage() { sed -n '3,18p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

# --------------------------------------------------------------- options ----
while [[ $# -gt 0 ]]; do
  case "$1" in
    --fresh)          FRESH=1 ;;
    --no-run)         DO_RUN=0 ;;
    --force-install)  FORCE_INSTALL=1 ;;
    --open)           OPEN_BROWSER=1 ;;
    --yes|-y)         ASSUME_YES=1 ;;
    -h|--help)        usage; exit 0 ;;
    *) die "unknown option: $1  (try --help)" ;;
  esac
  shift
done

# --------------------------------------------------------- prerequisites ----
preflight() {
  step "Checking this machine"

  command -v "$PYTHON_BIN" >/dev/null 2>&1 \
    || die "$PYTHON_BIN not found. Install Python 3.11+ (Fedora: sudo dnf install python3)."
  "$PYTHON_BIN" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)' \
    || die "Python 3.11+ required, found $("$PYTHON_BIN" --version 2>&1)."
  ok "Python $("$PYTHON_BIN" -c 'import platform; print(platform.python_version())')"

  command -v node >/dev/null 2>&1 \
    || die "node not found. Install Node 20.19+ or 22.12+ (Fedora: sudo dnf install nodejs)."
  command -v npm >/dev/null 2>&1 || die "npm not found (it ships with Node)."
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);
           process.exit(((a===20&&b>=19)||(a===22&&b>=12)||a>22)?0:1)' \
    || die "Node $(node --version) is too old — Vite 8 needs ^20.19 or >=22.12."
  ok "Node $(node --version)  ·  npm $(npm --version)"

  command -v curl >/dev/null 2>&1 || die "curl not found (used to check the API is up)."
  command -v setsid >/dev/null 2>&1 || warn "setsid missing — stopping the API will be less tidy"
  ok "curl available"
}

# ------------------------------------------------------------------ utils ----
file_hash() {  # stable hash of the given files' contents
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$@" | sha256sum | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$@" | shasum -a 256 | cut -d' ' -f1
  else
    date +%s%N
  fi
}

port_busy() {  # any listener on this port, IPv4 or IPv6 (Vite binds ::1 for "localhost")
  (echo >"/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1 && return 0
  (echo >"/dev/tcp/::1/$1") >/dev/null 2>&1 && return 0
  return 1
}

rel() {  # path relative to the repo root, for display
  local r
  r=$(realpath --relative-to="$ROOT" "$1" 2>/dev/null) || { printf '%s' "$1"; return 0; }
  case "$r" in
    ../*) printf '%s' "$1" ;;
    *)    printf '%s' "$r" ;;
  esac
}

api_up() {  # our API, not just "something on the port"
  local body
  body=$(curl -fsS -m 2 "http://127.0.0.1:${BACKEND_PORT}/health" 2>/dev/null) || return 1
  # no pipe: `curl | grep -q` can fail under `pipefail` when grep exits early (SIGPIPE)
  grep -q '"app": *"MilkLedger"' <<<"$body"
}

web_up() {
  curl -fsS -m 2 -o /dev/null "http://localhost:${FRONTEND_PORT}/" 2>/dev/null
}

# -------------------------------------------------------- python packages ----
install_backend() {
  step "Python packages"
  [[ -d "$BACKEND_DIR" ]] || die "backend/ directory not found at $BACKEND_DIR"
  cd "$BACKEND_DIR"

  if [[ ! -x .venv/bin/python ]]; then
    info "creating the virtual environment (backend/.venv)"
    "$PYTHON_BIN" -m venv .venv || die "could not create .venv"
    ok "created .venv"
    FORCE_INSTALL=1
  fi

  PY="$BACKEND_DIR/.venv/bin/python"
  local stamp=".venv/.milkleger-requirements" want have imports_ok=0
  want=$(file_hash requirements.txt)
  [[ -f requirements-dev.txt ]] && want=$(file_hash requirements.txt requirements-dev.txt)
  have=$(cat "$stamp" 2>/dev/null || true)

  if "$PY" - >/dev/null 2>&1 <<'PY'
import alembic, bcrypt, fastapi, jwt, multipart, pydantic, sqlalchemy, uvicorn  # noqa: E401
PY
  then imports_ok=1; fi

  if [[ $FORCE_INSTALL -eq 1 || "$want" != "$have" || $imports_ok -eq 0 ]]; then
    if [[ $imports_ok -eq 0 ]]; then
      info "packages are missing or incomplete — downloading them (first run can take a minute)"
    else
      info "requirements changed — updating Python packages"
    fi
    "$PY" -m pip install --upgrade pip >/dev/null
    local reqs=(-r requirements.txt)
    [[ -f requirements-dev.txt ]] && reqs=(-r requirements-dev.txt)   # includes the runtime ones
    "$PY" -m pip install "${reqs[@]}" || die "pip install failed (see the output above)"
    "$PY" -c 'import fastapi, uvicorn, sqlalchemy, alembic, pydantic' \
      || die "packages are still missing after installing — check the pip output above"
    printf '%s\n' "$want" > "$stamp"
    ok "Python packages ready"
  else
    ok "Python packages already installed"
  fi
}

# ---------------------------------------------------------- node packages ----
install_frontend() {
  step "Node packages"
  [[ -d "$FRONTEND_DIR" ]] || die "frontend/ directory not found at $FRONTEND_DIR"
  cd "$FRONTEND_DIR"

  local stamp="node_modules/.milkleger-lock" want have
  want=$(file_hash package.json package-lock.json)
  have=$(cat "$stamp" 2>/dev/null || true)

  if [[ ! -x node_modules/.bin/vite ]]; then
    info "node_modules is missing — downloading packages (first run takes a few minutes)"
    if [[ -f package-lock.json ]]; then
      npm ci --no-fund --no-audit || die "npm ci failed (see the output above)"
    else
      npm install --no-fund --no-audit || die "npm install failed (see the output above)"
    fi
  elif [[ $FORCE_INSTALL -eq 1 || "$want" != "$have" ]]; then
    info "package.json/package-lock.json changed — updating packages"
    npm install --no-fund --no-audit || die "npm install failed (see the output above)"
  else
    ok "Node packages already installed"
    return 0
  fi

  [[ -x node_modules/.bin/vite ]] || die "packages installed but node_modules/.bin/vite is missing"
  printf '%s\n' "$want" > "$stamp"
  ok "Node packages ready"
}

# ---------------------------------------------------------------- database ----
db_file() {  # absolute path of the SQLite file, empty for non-SQLite DATABASE_URLs
  case "$DATABASE_URL" in sqlite:///*) ;; *) return 0 ;; esac
  local p="${DATABASE_URL#sqlite:///}"
  [[ -z "$p" || "$p" == ":memory:" ]] && return 0
  [[ "$p" != /* ]] && p="$BACKEND_DIR/$p"
  printf '%s' "$p"
}

db_state() {  # missing | empty | seeded | n/a
  local f; f=$(db_file)
  [[ -z "$f" ]] && { echo "n/a"; return 0; }
  [[ -f "$f" ]] || { echo "missing"; return 0; }
  "$PY" - "$f" <<'PY'
import sqlite3, sys
con = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
try:
    if not con.execute(
        "select 1 from sqlite_master where type='table' and name='users'"
    ).fetchone():
        print("empty")
    elif con.execute("select count(*) from users").fetchone()[0]:
        print("seeded")
    else:
        print("empty")
finally:
    con.close()
PY
}

prepare_database() {
  step "Database"
  cd "$BACKEND_DIR"
  export DATABASE_URL SECRET_KEY

  local f; f=$(db_file)
  if [[ $FRESH -eq 1 ]]; then
    if [[ -z "$f" ]]; then
      warn "--fresh ignored: DATABASE_URL is not a SQLite file"
    elif [[ -f "$f" ]]; then
      if [[ $ASSUME_YES -eq 0 ]]; then
        [[ -t 0 ]] || die "--fresh deletes $(basename "$f") and needs --yes when not interactive"
        printf '    %sThis deletes %s and all data in it. Continue? [y/N] %s' \
          "$YEL" "$(basename "$f")" "$RST"
        reply=""
        read -r reply || true
        [[ "$reply" == [yY] || "$reply" == [yY][eE][sS] ]] || die "aborted — nothing was deleted"
      fi
      rm -f "$f" "$f-wal" "$f-shm"
      ok "deleted $(basename "$f") (--fresh)"
    fi
  fi

  local out
  if ! out=$("$PY" -m alembic upgrade head 2>&1); then
    printf '%s\n' "$out" >&2
    die "database migration failed (see above)"
  fi
  if grep -q "Running upgrade" <<<"$out"; then
    ok "schema migrated to head"
  else
    ok "schema already up to date"
  fi

  local state; state=$(db_state)
  if [[ "$state" == "seeded" ]]; then
    ok "data already present — left untouched"
  elif [[ "$state" == "n/a" ]]; then
    warn "not a SQLite file — skipping the demo seed (seed it yourself if it is empty)"
  else
    info "database is $state — loading demo data"
    "$PY" -m app.seed --reset >/dev/null || die "seeding demo data failed"
    ok "demo data loaded"
  fi

  if [[ -n "$f" && -f "$f" ]]; then
    ok "data file: $(rel "$f") ($(du -h "$f" | cut -f1))"
  fi
}

# ------------------------------------------------------------------- serve ----
start_backend() {
  step "API"
  if port_busy "$BACKEND_PORT"; then
    if api_up; then
      warn "a MilkLedger API is already on port $BACKEND_PORT — reusing it"
      BACKEND_REUSED=1
      return 0
    fi
    die "port $BACKEND_PORT is in use by something else. Free it, or run: BACKEND_PORT=8011 ./run.sh"
  fi

  mkdir -p "$RUN_DIR"
  : > "$LOG_BACKEND"
  cd "$BACKEND_DIR"
  export DATABASE_URL SECRET_KEY

  if command -v setsid >/dev/null 2>&1; then
    setsid "$PY" -m uvicorn app.main:app --reload \
      --host 127.0.0.1 --port "$BACKEND_PORT" >>"$LOG_BACKEND" 2>&1 &
  else
    "$PY" -m uvicorn app.main:app --reload \
      --host 127.0.0.1 --port "$BACKEND_PORT" >>"$LOG_BACKEND" 2>&1 &
  fi
  BACKEND_PID=$!
  info "starting on http://127.0.0.1:$BACKEND_PORT  (log: .run/backend.log)"

  local i
  for i in $(seq 1 120); do
    if api_up; then
      ok "API is up"
      return 0
    fi
    if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
      printf '\n' >&2; tail -n 30 "$LOG_BACKEND" >&2
      die "the API exited while starting (output above)"
    fi
    sleep 0.5
  done
  printf '\n' >&2; tail -n 30 "$LOG_BACKEND" >&2
  die "the API did not answer /health within 60s (output above)"
}

banner() {  # $1 = "external" when we did not start anything ourselves
  local db; db=$(db_file)
  printf '\n%s\n' "${GRN}${BOLD}  MilkLedger is running${RST}"
  printf '%s\n'   "  ${BOLD}Web app${RST}  http://localhost:${FRONTEND_PORT}"
  printf '%s\n'   "  ${BOLD}API${RST}      http://127.0.0.1:${BACKEND_PORT}  ${DIM}(interactive docs: /docs)${RST}"
  printf '%s\n'   "  ${BOLD}Login${RST}    admin@milkleger.app / Admin@12345"
  printf '%s\n'   "           ${DIM}staff@milkleger.app / Staff@12345${RST}"
  [[ -n "$db" ]] && printf '%s\n' "  ${BOLD}Data${RST}     $(rel "$db")"
  printf '%s\n'   "  ${BOLD}Logs${RST}     .run/backend.log  .run/frontend.log"
  [[ "${1:-}" != "external" ]] \
    && printf '%s\n' "  ${BOLD}Stop${RST}     Ctrl+C${DIM} (stops the API too)${RST}"
  printf '\n'
}

serve_frontend() {
  step "Web app"
  if port_busy "$FRONTEND_PORT"; then
    if web_up; then
      warn "the web app is already on port $FRONTEND_PORT — reusing it"
      FRONTEND_REUSED=1
      return 0
    fi
    die "port $FRONTEND_PORT is busy but does not answer HTTP. Free it, or run: FRONTEND_PORT=5174 ./run.sh"
  fi

  cd "$FRONTEND_DIR"
  export VITE_API_TARGET="http://127.0.0.1:${BACKEND_PORT}"
  info "starting Vite on http://localhost:$FRONTEND_PORT"
  npm run dev -- --port "$FRONTEND_PORT" --strictPort 2>&1 | tee "$LOG_FRONTEND"
}

open_browser() {
  local url="http://localhost:${FRONTEND_PORT}"
  ( sleep 2
    if command -v xdg-open >/dev/null 2>&1; then xdg-open "$url" >/dev/null 2>&1 && exit 0; fi
    if command -v open >/dev/null 2>&1; then open "$url" >/dev/null 2>&1 && exit 0; fi
  ) &
}

wait_forever() {
  if [[ -n "$BACKEND_PID" ]]; then
    wait "$BACKEND_PID" 2>/dev/null || true
  else
    while :; do sleep 1; done
  fi
}

# ------------------------------------------------------------------ output ----
cleanup() {
  [[ $CLEANED -eq 1 ]] && return 0
  CLEANED=1
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill -TERM -- "-$BACKEND_PID" 2>/dev/null || kill -TERM "$BACKEND_PID" 2>/dev/null || true
    local i
    for i in $(seq 1 30); do
      kill -0 "$BACKEND_PID" 2>/dev/null || break
      sleep 0.1
    done
    kill -KILL -- "-$BACKEND_PID" 2>/dev/null || kill -KILL "$BACKEND_PID" 2>/dev/null || true
    printf '\n%s\n' "    ${YEL}!${RST} API stopped"
  fi
}
on_signal() { cleanup; trap - EXIT; exit 130; }

# -------------------------------------------------------------------- main ----
main() {
  printf '%s\n' "${BOLD}MilkLedger${RST} ${DIM}($ROOT)${RST}"

  preflight
  install_backend
  install_frontend
  prepare_database

  if [[ $DO_RUN -eq 0 ]]; then
    step "Ready (nothing started — --no-run)"
    ok "run ./run.sh when you want to start it"
    exit 0
  fi

  # Already fully running? Say so instead of fighting over the ports.
  if port_busy "$BACKEND_PORT" && api_up && port_busy "$FRONTEND_PORT" && web_up; then
    warn "both servers were already running — nothing to do"
    banner external
    exit 0
  fi

  trap cleanup EXIT
  trap on_signal INT TERM

  start_backend
  [[ $OPEN_BROWSER -eq 1 ]] && open_browser
  banner
  serve_frontend

  if [[ $FRONTEND_REUSED -eq 1 ]]; then
    warn "the web app was reused, so this terminal just keeps the API alive"
    wait_forever
  fi
}

main
