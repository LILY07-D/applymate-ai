#!/usr/bin/env bash
# Applies the Supabase migrations to a throwaway local Postgres database and runs
# the RLS / trigger tests. Requires psql. Usage: PGHOST=... PGPORT=... scripts/test-db.sh
set -euo pipefail
DB="applymate_test_$$"
export PGOPTIONS="-c client_min_messages=warning"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/supabase_stub.sql
for f in supabase/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f"; done
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/rls_test.sql
