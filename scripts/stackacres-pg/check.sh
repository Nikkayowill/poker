#!/usr/bin/env bash
# Runs every StackAcres SQL test against a Postgres this script creates and deletes. It takes no connection settings
# and opens no network port, so it cannot reach any other database.
# Uses Postgres 16 server binaries when they are installed (PGBIN), and otherwise a throwaway postgres:16 container.
# Needs `pnpm install`. No Supabase.
set -euo pipefail

repo="$(cd "$(dirname "$0")/../.." && pwd)"
bin="${PGBIN:-/usr/lib/postgresql/16/bin}"
. "$repo/scripts/stackacres-pg/migrations.sh"
# The summaries below are searched for, and colour codes would hide them. Vitest turns colour on in CI.
export NO_COLOR=1
unset FORCE_COLOR
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGSERVICE DATABASE_URL

work="$(mktemp -d)"
container=""
as_owner() { "$@"; }
cleanup() {
  if [ -n "$container" ]; then
    docker rm -f "$container" >/dev/null 2>&1 || true
  else
    as_owner "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT

# The test files run side by side and some open 20 connections at once.
connections=300

# Both branches leave `$psql` holding the command that reaches the new server.
if [ -x "$bin/initdb" ]; then
  if [ "$(id -u)" = 0 ]; then
    chown postgres "$work"
    as_owner() { su postgres -c "$(printf '%q ' "$@")"; }
  fi
  as_owner "$bin/initdb" -D "$work/data" -U postgres -A trust >"$work/initdb.log"
  as_owner "$bin/pg_ctl" -D "$work/data" -l "$work/postgres.log" \
    -o "-k $work -p 5432 -c listen_addresses= -c max_connections=$connections" -w start >/dev/null
  psql=("$bin/psql" -h "$work" -p 5432)
elif docker="$(command -v docker)" && "$docker" image inspect postgres:16 >/dev/null 2>&1; then
  container="$("$docker" run -d --rm --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16 \
    -c "max_connections=$connections")"
  # The image starts a temporary server first, without TCP, so wait on TCP for the real one.
  for _ in $(seq 60); do
    "$docker" exec "$container" pg_isready -q -h 127.0.0.1 && ready=1 && break
    sleep 0.5
  done
  [ "${ready:-}" ] || { echo "The postgres:16 container did not start." >&2; exit 1; }
  psql=("$docker" exec -i "$container" psql)
else
  echo "No initdb in $bin and no postgres:16 image. Set PGBIN, or run: docker pull postgres:16" >&2
  exit 1
fi

sql() { "${psql[@]}" -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

# The SQL tests call `docker exec -i <name> psql ...`. Here <name> is a database on the server above.
mkdir "$work/shim"
cat >"$work/shim/docker" <<SHIM
#!/usr/bin/env bash
[ "\$1" = exec ] && [ "\$2" = -i ] || { echo "only 'docker exec -i' is stood in for" >&2; exit 2; }
db="\$3"; shift 4
exec $(printf '%q ' "${psql[@]}") -d "\$db" "\$@"
SHIM
chmod +x "$work/shim/docker"

sql -c "create database migrated"
sql -d migrated -v dbname=migrated <"$repo/scripts/stackacres-pg/supabase-stand-ins.sql" 2>/dev/null
migrations_sql "$repo" | sql -d migrated -At >"$work/applied.log" 2>"$work/migrate.log" ||
  { echo "Migration failed: $(grep -E '^[0-9]+_.*\.sql$' "$work/applied.log" | tail -n 1)" >&2; grep ERROR -A5 "$work/migrate.log" >&2; exit 1; }
echo "Applied $(grep -cE '^[0-9]+_.*\.sql$' "$work/applied.log") migrations in order."

cd "$repo"
# These use the migrated schema. Every other SQL test rebuilds `public` from a few migrations, so each gets an empty
# database. A new *.sql.test.ts is picked up without being listed here.
migrated=" payout save-lifecycle beta ray-hen "
names=()
pids=()
for path in lib/server/stackacres-*.sql.test.ts; do
  name="$(basename "$path" .sql.test.ts)"
  name="${name#stackacres-}"
  if [[ "$migrated" == *" $name "* ]]; then
    target=(STACKACRES_PG_MIGRATED_CONTAINER=migrated)
  else
    db="t_${name//[.-]/_}"
    sql -c "create database $db"
    target=(STACKACRES_PG_CONTAINER="$db")
  fi
  env PATH="$work/shim:$PATH" "${target[@]}" pnpm exec vitest run --maxWorkers=1 "$path" >"$work/$name.log" 2>&1 &
  names+=("$name")
  pids+=($!)
done

failed=0
for i in "${!pids[@]}"; do
  status=0
  wait "${pids[$i]}" || status=1
  # These tests skip themselves without a database. Here that would mean nothing was checked.
  if grep -qE 'Tests .*skipped' "$work/${names[$i]}.log"; then status=1; fi
  echo "== ${names[$i]}"
  if [ "$status" = 0 ]; then grep -E '^ +Tests ' "$work/${names[$i]}.log"; else cat "$work/${names[$i]}.log"; failed=1; fi
done
exit "$failed"
