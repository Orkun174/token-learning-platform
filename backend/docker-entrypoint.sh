#!/bin/sh
# Applies the database migrations before the API starts (deployment.md, step 4).
# The step runs once the Prisma schema is added; the worker skips it.
set -e
if [ "$1" = "node" ] && [ "$2" = "dist/main.js" ] && [ -f prisma/schema.prisma ]; then
  npx prisma migrate deploy
fi
exec "$@"
