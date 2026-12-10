#!/usr/bin/env bash
# Backs up the database and the uploaded files of a running platform (#171).
#
#   scripts/backup.sh [backup-folder]      default folder: backups/
#
# Creates backups/<timestamp>/ with:
#   db.dump          PostgreSQL custom-format dump (pg_dump -Fc)
#   uploads.tar.gz   contents of the uploads volume
set -euo pipefail
cd "$(dirname "$0")/.."

root="${1:-backups}"
out="$root/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$out"

echo "Backing up the database..."
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$out/db.dump"

echo "Backing up the uploaded files..."
docker compose exec -T api tar -czf - -C /app/uploads . > "$out/uploads.tar.gz"

echo "Backup written to $out"
ls -l "$out"
