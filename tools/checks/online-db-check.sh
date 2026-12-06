#!/usr/bin/env bash
# CHECK 26: Voice Verses Online's database (D53). Applies supabase/migrations to Supabase's own
# Postgres image and runs supabase/tests: who can see and change what, for every role.
set -euo pipefail
cd "$(dirname "$0")/../.."
IMAGE="${VV_SUPABASE_PG_IMAGE:-public.ecr.aws/supabase/postgres:17.4.1.054}"
NAME="vv-online-db-check-$$"
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=postgres "$IMAGE" >/dev/null
for _ in $(seq 1 90); do
  docker exec "$NAME" pg_isready -U postgres -h localhost >/dev/null 2>&1 && break
  sleep 1
done
# The image runs its own set-up scripts after it first answers; wait until the auth schema exists
for _ in $(seq 1 60); do
  [ "$(docker exec "$NAME" psql -U postgres -h localhost -tAc "select to_regprocedure('auth.uid()') is not null" 2>/dev/null)" = "t" ] && break
  sleep 1
done
psql_run() { docker exec -i "$NAME" psql -U postgres -h localhost -v ON_ERROR_STOP=1 -q "$@"; }
for f in supabase/migrations/*.sql; do
  echo "migration $(basename "$f")"
  psql_run < "$f" >/dev/null
done
status=0
all=""
for f in supabase/tests/*.test.sql; do
  echo "== $(basename "$f")"
  out=$(psql_run < "$f" 2>&1 >/dev/null) || status=1
  printf '%s\n' "$out" | sed 's/^NOTICE:  //'
  all="$all$out"$'\n'
done
if [ "$status" -ne 0 ]; then echo "❌ FAIL: Voice Verses Online database check"; exit 1; fi
echo "$(grep -c '' <<< "$(printf '%s' "$all" | grep '^NOTICE:  ok')") checks passed"
