#!/usr/bin/env bash
# Restores a backup made by scripts/backup.sh into the running platform (#171).
#
#   scripts/restore.sh backups/<timestamp>
#
# The current database content and uploaded files are REPLACED by the backup.
# api and worker are stopped for the whole restore, so no request sees half-restored
# data, and they are started again even if the restore fails.
set -euo pipefail
cd "$(dirname "$0")/.."

in="${1:?usage: scripts/restore.sh <backup-folder>}"
[ -f "$in/db.dump" ] || { echo "No db.dump in $in" >&2; exit 1; }

echo "Stopping api and worker so no request or connection touches the data..."
docker compose stop api worker
trap 'echo "Starting api and worker..."; docker compose up -d --wait api worker' EXIT

if [ -f "$in/uploads.tar.gz" ]; then
  echo "Restoring the uploaded files..."
  # api is stopped, so a one-off container with the same image and uploads volume does the copy.
  docker compose run --rm --no-deps -T --entrypoint sh api \
    -c 'find /app/uploads -mindepth 1 -delete && tar -xzf - -C /app/uploads' < "$in/uploads.tar.gz"
fi

echo "Restoring the database..."
# --single-transaction: if any statement fails, the database is left exactly as it was.
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --exit-on-error --single-transaction' < "$in/db.dump"

echo "Restore of $in finished."
