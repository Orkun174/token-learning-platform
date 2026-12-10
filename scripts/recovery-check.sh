#!/usr/bin/env bash
# Proves the data handling and recovery behaviour of a running platform (#171).
# Used by CI, and can be run before the demo:
#
#   scripts/recovery-check.sh
#
# 1. Writes a test row and a test file, backs up, deletes both, restores,
#    and checks that both are back.
# 2. Crashes the API process and checks that Docker restarts it and that it
#    becomes healthy again.
# 3. Recreates the db container and checks that the data survives (volume).
set -euo pipefail
cd "$(dirname "$0")/.."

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
  echo "$1 did not become healthy (state: $state)" >&2
  return 1
}

backup_root="$(mktemp -d)"
trap 'rm -rf "$backup_root"; psql "DROP TABLE IF EXISTS recovery_check;" >/dev/null 2>&1 || true; docker compose exec -T api rm -f /app/uploads/recovery-check.txt >/dev/null 2>&1 || true' EXIT

echo "== 1. Backup and restore"
psql "DROP TABLE IF EXISTS recovery_check; CREATE TABLE recovery_check (id int PRIMARY KEY, note text); INSERT INTO recovery_check VALUES (1, 'before backup');"
docker compose exec -T api sh -c 'echo "uploaded before backup" > /app/uploads/recovery-check.txt'

scripts/backup.sh "$backup_root"
backup="$(ls -d "$backup_root"/*/ | head -n1)"

psql "DROP TABLE recovery_check;"
docker compose exec -T api rm /app/uploads/recovery-check.txt
[ "$(psql "SELECT to_regclass('recovery_check') IS NULL;")" = "t" ] || { echo "test table was not deleted" >&2; exit 1; }

scripts/restore.sh "$backup"
[ "$(psql "SELECT note FROM recovery_check WHERE id = 1;")" = "before backup" ] || { echo "row not restored" >&2; exit 1; }
docker compose exec -T api grep -q "uploaded before backup" /app/uploads/recovery-check.txt || { echo "file not restored" >&2; exit 1; }
echo "OK: the row and the file are back after the restore"

echo "== 2. API crash recovery"
api_id="$(docker compose ps -q api)"
before="$(docker inspect -f '{{.RestartCount}}' "$api_id")"
docker compose exec -T api kill 1
for _ in $(seq 1 60); do
  [ "$(docker inspect -f '{{.RestartCount}}' "$api_id")" -gt "$before" ] && break
  sleep 1
done
[ "$(docker inspect -f '{{.RestartCount}}' "$api_id")" -gt "$before" ] || { echo "api was not restarted" >&2; exit 1; }
wait_healthy api 90
echo "OK: Docker restarted the crashed API and it is healthy again"

echo "== 3. Data survives a recreated db container"
docker compose up -d --force-recreate --wait db
[ "$(psql "SELECT note FROM recovery_check WHERE id = 1;")" = "before backup" ] || { echo "data lost after recreate" >&2; exit 1; }
echo "OK: the pgdata volume kept the data"

echo "All recovery checks passed."
