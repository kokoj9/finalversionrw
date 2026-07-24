#!/bin/bash
# Auto-switches Prisma provider based on DATABASE_URL.
# - If DATABASE_URL starts with "file:" -> SQLite (local dev)
# - If DATABASE_URL starts with "postgresql:" or "postgres:" -> PostgreSQL (production)
#
# This runs automatically before db:push and build, so the user never has to
# manually edit the schema file when switching environments.
set -e

SCHEMA="prisma/schema.prisma"
if [ ! -f "$SCHEMA" ]; then
  echo "[prisma-provider] No schema found, skipping."
  exit 0
fi

DB_URL="${DATABASE_URL:-}"

if echo "$DB_URL" | grep -q "^postgresql:\|^postgres:"; then
  echo "[prisma-provider] DATABASE_URL is PostgreSQL -> setting provider = \"postgresql\""
  sed -i 's/provider = "sqlite"/provider = "postgresql"/' "$SCHEMA"
elif echo "$DB_URL" | grep -q "^file:"; then
  echo "[prisma-provider] DATABASE_URL is SQLite -> setting provider = \"sqlite\""
  sed -i 's/provider = "postgresql"/provider = "sqlite"/' "$SCHEMA"
else
  echo "[prisma-provider] DATABASE_URL not set or unrecognized, leaving schema as-is."
fi
