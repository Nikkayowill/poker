#!/usr/bin/env bash
# Runs the table store and Gold ledger tests through Supabase's own API (PostgREST) on a Postgres this script creates
# and deletes. Needs Docker and `pnpm install`. It passes its own address and keys, so it cannot reach a real project.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"
# The summary is searched for at the end, and colour codes would hide it. Vitest turns colour on in CI.
export NO_COLOR=1
unset FORCE_COLOR
. scripts/stackacres-pg/migrations.sh

name="stackchips-test-db-$$"
secret="throwaway-secret-for-a-local-database"
work="$(mktemp -d)"
proxy=""
cleanup() {
  [ -z "$proxy" ] || kill "$proxy" 2>/dev/null || true
  docker rm -f "$name-pg" "$name-api" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

sql() { docker exec -i "$name-pg" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
jwt() {
  node -e '
    const { createHmac } = require("node:crypto");
    const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const body = `${part({ alg: "HS256", typ: "JWT" })}.${part({ role: process.argv[1], exp: 4e9 })}`;
    console.log(`${body}.${createHmac("sha256", process.argv[2]).update(body).digest("base64url")}`);
  ' "$1" "$secret"
}
wait_for() { for _ in $(seq 60); do "$@" >/dev/null 2>&1 && return 0; sleep 0.5; done; echo "Timed out: $*" >&2; return 1; }

docker network create "$name" >/dev/null
docker run -d --rm --name "$name-pg" --network "$name" -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16 >/dev/null
# The image starts a temporary server first, without TCP, so wait on TCP for the real one.
wait_for docker exec "$name-pg" pg_isready -q -h 127.0.0.1

sql -c "create database migrated"
sql -d migrated -v dbname=migrated <scripts/stackacres-pg/supabase-stand-ins.sql 2>/dev/null
migrations_sql "$repo" | sql -d migrated -o /dev/null >/dev/null 2>"$work/migrate.log" ||
  { echo "A migration failed:" >&2; grep ERROR -A5 "$work/migrate.log" >&2; exit 1; }

docker run -d --rm --name "$name-api" --network "$name" -p 127.0.0.1::3000 \
  -e PGRST_DB_URI="postgres://postgres@$name-pg:5432/migrated" -e PGRST_DB_SCHEMAS=public \
  -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$secret" \
  public.ecr.aws/supabase/postgrest:v14.5 >/dev/null
api="$(docker port "$name-api" 3000/tcp | head -n 1)"

# supabase-js asks for /rest/v1/..., which Supabase's gateway strips before PostgREST sees it.
node -e '
  const http = require("node:http");
  const [host, port] = process.argv[1].split(":");
  http.createServer((req, res) => {
    const up = http.request({ host, port, method: req.method, headers: req.headers, path: req.url.replace("/rest/v1", "") },
      (reply) => { res.writeHead(reply.statusCode, reply.headers); reply.pipe(res); });
    up.on("error", () => { res.writeHead(502); res.end(); });
    req.pipe(up);
  }).listen(0, "127.0.0.1", function () { require("node:fs").writeFileSync(process.argv[2], String(this.address().port)); });
' "$api" "$work/port" &
proxy=$!
wait_for test -s "$work/port"
url="http://127.0.0.1:$(cat "$work/port")"
wait_for curl -fsS "$url/rest/v1/"

NEXT_PUBLIC_SUPABASE_URL="$url" \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="$(jwt anon)" \
NEXT_PUBLIC_SUPABASE_ANON_KEY="" \
SUPABASE_SERVICE_ROLE_KEY="$(jwt service_role)" \
  pnpm exec vitest run lib/server/seated-tables.test.ts lib/server/gold-ledger.db.test.ts 2>&1 | tee "$work/tests.log"

# The ledger tests skip themselves without a database. Here that would mean nothing was checked.
if grep -qE 'Tests .*skipped' "$work/tests.log"; then echo "Tests were skipped." >&2; exit 1; fi
