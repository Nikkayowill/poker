#!/usr/bin/env bash
# Runs every StackAcres SQL test against a Postgres this script creates and deletes. It listens on a private socket
# only, takes no connection settings, and so cannot reach any other database.
# Needs Postgres 16 server binaries (PGBIN) and `pnpm install`. No Docker or Supabase.
set -euo pipefail

repo="$(cd "$(dirname "$0")/../.." && pwd)"
bin="${PGBIN:-/usr/lib/postgresql/16/bin}"
[ -x "$bin/initdb" ] || { echo "No initdb in $bin. Set PGBIN to the Postgres 16 bin directory." >&2; exit 1; }
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGSERVICE DATABASE_URL

work="$(mktemp -d)"
as_owner() { "$@"; }
if [ "$(id -u)" = 0 ]; then
  chown postgres "$work"
  as_owner() { su postgres -c "$(printf '%q ' "$@")"; }
fi
cleanup() {
  as_owner "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

as_owner "$bin/initdb" -D "$work/data" -U postgres -A trust >"$work/initdb.log"
as_owner "$bin/pg_ctl" -D "$work/data" -l "$work/postgres.log" -o "-k $work -p 5432 -c listen_addresses=" -w start >/dev/null

sql() { "$bin/psql" -h "$work" -p 5432 -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

# The SQL tests call `docker exec -i <name> psql ...`. Here <name> is a database on the server above.
mkdir "$work/shim"
cat >"$work/shim/docker" <<SHIM
#!/usr/bin/env bash
[ "\$1" = exec ] && [ "\$2" = -i ] || { echo "only 'docker exec -i' is stood in for" >&2; exit 2; }
db="\$3"; shift 4
exec "$bin/psql" -h "$work" -p 5432 -d "\$db" "\$@"
SHIM
chmod +x "$work/shim/docker"
export PATH="$work/shim:$PATH"

sql -c "create database migrated"
sql -d migrated -v dbname=migrated -f "$repo/scripts/stackacres-pg/supabase-stand-ins.sql" 2>/dev/null
count=0
for file in "$repo"/supabase/migrations/*.sql; do
  # pg_cron and pgcrypto are stood in for above.
  sed -E 's/create extension if not exists (pg_cron|pgcrypto)[^;]*;/select 1;/I' "$file" |
    sql -d migrated --single-transaction >/dev/null 2>"$work/migrate.log" ||
    { echo "Migration failed: $file" >&2; cat "$work/migrate.log" >&2; exit 1; }
  count=$((count + 1))
done
echo "Applied $count migrations in order."

cd "$repo"
failed=0
echo "== Tests that need the migrated schema"
STACKACRES_PG_MIGRATED_CONTAINER=migrated pnpm exec vitest run \
  lib/server/stackacres-payout.sql.test.ts lib/server/stackacres-save-lifecycle.sql.test.ts || failed=1

# Each of these rebuilds `public` from a few migrations, so each gets an empty database.
for test in atomic-commit atomic-commit.tester atomic-sow atomic-swing harvest-credit sale stud-fair; do
  db="t_${test//[.-]/_}"
  sql -c "create database $db"
  echo "== $test"
  STACKACRES_PG_CONTAINER="$db" pnpm exec vitest run "lib/server/stackacres-$test.sql.test.ts" || failed=1
done
exit "$failed"
