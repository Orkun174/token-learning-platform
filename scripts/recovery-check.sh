#!/usr/bin/env bash
# Proves backup, restore and crash recovery on a running platform with real
# bookings and ledger entries (#171, #229). Used by CI, and can be run before
# the demo:
#
#   scripts/recovery-check.sh
#
# 0. If the API accepts stub sign-in (AUTH_PROVIDER_MODE=stub), an educator
#    publishes a lesson and a pupil books it; the confirmation holds 5 of the
#    pupil's 10 welcome tokens in escrow. Otherwise the data already in the
#    database is used, and it must contain at least one booking.
# 1. Records every booking with its status and the balance of every wallet
#    account, backs up, empties all application tables, restores, and checks
#    that the record and an uploaded file are back.
# 2. Crashes the API, waits until Docker has restarted it, and checks the
#    record again, and the pupil's balance and booking through the API.
# 3. Recreates the db container and checks the record again (volume).
#
# API_URL defaults to https://localhost:${HTTPS_PORT:-443}/api. The data made
# in step 0 stays in the database afterwards. The backup is written to
# backups/recovery-check-<time>/ and deleted only when every check passed.
set -euo pipefail
cd "$(dirname "$0")/.."

api_url="${API_URL:-https://localhost:${HTTPS_PORT:-443}/api}"

fail() { echo "FAILED: $*" >&2; exit 1; }

psql() {
  docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -tA' <<< "$1"
}

wait_healthy() { # service, timeout seconds
  local id state
  id="$(docker compose ps -q "$1")"
  for _ in $(seq 1 "$2"); do
    state="$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || true)"
    [ "$state" = "healthy" ] && return 0
    sleep 1
  done
  fail "$1 did not become healthy (state: $state)"
}

# api METHOD PATH [BODY] [ACCESS_TOKEN]: the response body; fails on 4xx/5xx.
api() {
  local args=(-sk --fail-with-body -X "$1" -H 'Content-Type: application/json')
  [ -n "${3:-}" ] && args+=(-d "$3")
  [ -n "${4:-}" ] && args+=(-H "Authorization: Bearer $4")
  curl "${args[@]}" "$api_url$2"
}

# json_get KEY: the first string or integer value of KEY in the JSON on stdin.
json_get() {
  grep -oE "\"$1\":(\"[^\"]*\"|-?[0-9]+)" | head -n1 | sed 's/^[^:]*://; s/"//g'
}

sign_in() { # stub token -> access token
  api POST /auth/login "{\"provider\":\"github\",\"token\":\"$1\"}" | json_get accessToken
}

tomorrow() { # ISO time 24 hours from now, on the hour
  date -u -d '+1 day' +%Y-%m-%dT%H:00:00.000Z 2>/dev/null || date -u -v+1d +%Y-%m-%dT%H:00:00.000Z
}

# What must survive: the users, every booking with its status, and the sum of
# every wallet account in the ledger (a balance is never stored, only summed).
snapshot() {
  psql "
    SELECT line FROM (
      SELECT 1 AS k, 'users: ' || count(*) AS line FROM users
      UNION ALL
      SELECT 2, 'bookings: ' || count(*) || ', checksum of id and status '
             || coalesce(md5(string_agg(id || '=' || status, ',' ORDER BY id)), '-')
      FROM bookings
      UNION ALL
      SELECT 3, 'ledger entries: ' || count(*) FROM ledger_entries
      UNION ALL
      SELECT 4, 'balance ' || wallet_id || ' ' || account || ': ' || sum(amount)
      FROM ledger_entries GROUP BY wallet_id, account
    ) s ORDER BY k, line;"
}

same_as_before() { # step name
  local now
  now="$(snapshot)"
  if [ "$now" != "$before" ]; then
    diff <(echo "$before") <(echo "$now") >&2 || true
    fail "the data differs after $1"
  fi
  echo "OK: bookings and balances are the same as before ($1)"
}

check_pupil() { # step name
  [ -n "$pupil" ] || return 0
  local balance status
  balance="$(api GET /wallet/balance '' "$pupil")"
  [ "$(json_get tokenBalance <<< "$balance")" = 5 ] && [ "$(json_get heldTokens <<< "$balance")" = 5 ] \
    || fail "pupil balance after $1 is $balance, expected 5 available and 5 held"
  status="$(api GET "/bookings/$booking" '' "$pupil" | json_get status)"
  [ "$status" = CONFIRMED ] || fail "booking after $1 is $status, expected CONFIRMED"
  echo "OK: the API shows the pupil 5 available and 5 held tokens and the booking CONFIRMED ($1)"
}

# The backup stays on disk until every check has passed. If a step fails,
# for example the restore after the tables were emptied, the path and the
# command that puts the data back are printed.
backup_root="backups/recovery-check-$(date +%Y%m%d-%H%M%S)"
backup=""
finish() {
  local status=$?
  docker compose exec -T api rm -f /app/uploads/recovery-check.txt >/dev/null 2>&1 || true
  if [ "$status" -eq 0 ]; then
    rm -rf "$backup_root"
  elif [ -n "$backup" ]; then
    echo "The backup made by this check is kept in $backup" >&2
    echo "To put the data back: scripts/restore.sh $backup" >&2
  else
    rm -rf "$backup_root"
  fi
}
trap finish EXIT

echo "== 0. Real data"
pupil=""
run="recovery-$(date +%s)"
if educator="$(sign_in "$run-educator" 2>/dev/null)" && [ -n "$educator" ]; then
  pupil="$(sign_in "$run-pupil")"
  lesson="$(api POST /lessons "{\"subject\":\"Recovery check $run\",\"level\":\"BEGINNER\",\"durationMinutes\":30,\"price\":5}" "$educator" | json_get id)"
  booking="$(api POST /bookings "{\"lessonId\":\"$lesson\",\"startsAt\":\"$(tomorrow)\"}" "$pupil" | json_get id)"
  api POST "/bookings/$booking/confirm" '' "$educator" > /dev/null
  echo "Booking $booking confirmed through the API"
  check_pupil "the booking"
else
  echo "The API does not accept stub sign-in: using the data already in the database"
fi
[ "$(psql "SELECT count(*) FROM bookings;")" -gt 0 ] \
  || fail "there are no bookings to check; use the platform first or run with AUTH_PROVIDER_MODE=stub"
before="$(snapshot)"
echo "$before"

echo "== 1. Backup and restore"
docker compose exec -T api sh -c 'echo "uploaded before backup" > /app/uploads/recovery-check.txt'
scripts/backup.sh "$backup_root"
backup="$(ls -d "$backup_root"/*/ | head -n1)"

# The loss: every application table is emptied, and the file is deleted.
# TRUNCATE is used because the ledger rejects UPDATE and DELETE.
psql "DO \$\$ BEGIN
  EXECUTE (SELECT 'TRUNCATE ' || string_agg(format('%I', tablename), ', ') || ' CASCADE'
           FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations');
END \$\$;"
docker compose exec -T api rm /app/uploads/recovery-check.txt
[ "$(psql "SELECT count(*) FROM bookings;")" = 0 ] && [ "$(psql "SELECT count(*) FROM ledger_entries;")" = 0 ] \
  || fail "the tables were not emptied"
echo "All application tables are empty and the file is deleted"

scripts/restore.sh "$backup"
same_as_before "the restore"
docker compose exec -T api grep -q "uploaded before backup" /app/uploads/recovery-check.txt || fail "file not restored"
echo "OK: the uploaded file is back"
check_pupil "the restore"

echo "== 2. API crash recovery"
api_id="$(docker compose ps -q api)"
restarts="$(docker inspect -f '{{.RestartCount}}' "$api_id")"
docker compose exec -T api kill 1
for _ in $(seq 1 60); do
  [ "$(docker inspect -f '{{.RestartCount}}' "$api_id")" -gt "$restarts" ] && break
  sleep 1
done
[ "$(docker inspect -f '{{.RestartCount}}' "$api_id")" -gt "$restarts" ] || fail "api was not restarted"
wait_healthy api 90
echo "OK: Docker restarted the crashed API and it is healthy again"
same_as_before "the crash"
check_pupil "the crash"

echo "== 3. Data survives a recreated db container"
docker compose up -d --force-recreate --wait db
same_as_before "recreating the db container"

echo "All recovery checks passed."
