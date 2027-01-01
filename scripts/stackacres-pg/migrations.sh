# Sourced, not run. Prints every migration as one psql session, each in its own transaction with its settings cleared
# after. One session, because connecting 300 times takes half a minute. Echoes each name first, so a failure can be named.
migrations_sql() {
  local file
  for file in "$1"/supabase/migrations/*.sql; do
    printf '\\echo %s\nbegin;\n' "$(basename "$file")"
    # supabase-stand-ins.sql provides what these two would.
    sed -E 's/create extension if not exists (pg_cron|pgcrypto)[^;]*;/select 1;/I' "$file"
    printf '\n;\ncommit;\ndiscard all;\n'
  done
}
