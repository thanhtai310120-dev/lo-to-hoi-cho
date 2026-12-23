#!/usr/bin/env bash
# Dựng Postgres tạm ở cổng 54329 rồi chạy migration. Dùng: scripts/testdb.sh
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}; DIR=${PG_DIR:-/tmp/loto-pg}
RUN=(); [ "$(id -u)" = 0 ] && RUN=(setpriv --reuid=postgres --regid=postgres --clear-groups)
if [ ! -d "$DIR" ]; then
  mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
  "${RUN[@]}" "$BIN/initdb" -D "$DIR" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null
fi
"${RUN[@]}" "$BIN/pg_ctl" -D "$DIR" status >/dev/null 2>&1 || "${RUN[@]}" "$BIN/pg_ctl" -D "$DIR" -o "-p 54329 -k /tmp -c max_connections=200" -l "$DIR/log" -w start >/dev/null
P="psql -h 127.0.0.1 -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c 'drop database if exists loto with (force)' -c 'create database loto' 2>/dev/null
$P -d loto -f tests/supabase-like.sql
for f in supabase/migrations/*.sql; do $P -d loto -f "$f"; done
echo "OK: postgres://postgres@127.0.0.1:54329/loto"
