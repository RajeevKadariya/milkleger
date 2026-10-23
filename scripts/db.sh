#!/usr/bin/env bash
#
# MilkLedger — look inside the database.
#
#   scripts/db.sh                        list tables + row counts
#   scripts/db.sh "select * from users"  run one SQL statement
#   scripts/db.sh -i                     interactive shell (read-only)
#   scripts/db.sh -i --write             interactive shell (can modify data)
#   scripts/db.sh --schema milk_collections
#
# Everything the app stores is in one SQLite file: backend/dev.db.
# This wrapper just picks a Python interpreter; see db.py for the real work.
#
set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
PY="$HERE/../backend/.venv/bin/python"
[[ -x "$PY" ]] || PY=python3

exec "$PY" "$HERE/db.py" "$@"
