#!/usr/bin/env bash
# Restores a backup made by scripts/backup.sh into the running platform (#171).
#
#   scripts/restore.sh backups/<timestamp>
#
# The current database content and uploaded files are REPLACED by the backup.
set -euo pipefail
cd "$(dirname "$0")/.."

in="${1:?usage: scripts/restore.sh <backup-folder>}"
[ -f "$in/db.dump" ] || { echo "No db.dump in $in" >&2; exit 1; }

if [ -f "$in/uploads.tar.gz" ]; then
  echo "Restoring the uploaded files..."
  docker compose exec -T api sh -c 'find /app/uploads -mindepth 1 -delete && tar -xzf - -C /app/uploads' < "$in/uploads.tar.gz"
fi

echo "Stopping api and worker so no connection holds a lock..."
docker compose stop api worker

echo "Restoring the database..."
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --exit-on-error' < "$in/db.dump"

echo "Starting api and worker..."
docker compose up -d --wait api worker

echo "Restore of $in finished."
