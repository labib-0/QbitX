#!/usr/bin/env bash
# Safe PostgreSQL restore script for QbitX backups created by deploy/backup-postgres.sh.
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.dump> [--yes]" >&2
  exit 1
fi

DUMP_FILE="$1"
AUTO_CONFIRM="${2:-}"

if [ ! -f "${DUMP_FILE}" ]; then
  echo "[qbitx-restore] ERROR: Dump file not found: ${DUMP_FILE}" >&2
  exit 1
fi

if [ "${AUTO_CONFIRM}" != "--yes" ]; then
  read -r -p "[qbitx-restore] WARNING: This overwrites tables in the target DB from ${DUMP_FILE}. Type YES to proceed: " ANSWER
  if [ "${ANSWER}" != "YES" ]; then
    echo "[qbitx-restore] Aborted by operator."
    exit 1
  fi
fi

if [ -n "${DATABASE_URL_UNPOOLED:-${DATABASE_URL:-}}" ]; then
  TARGET_URL="${DATABASE_URL_UNPOOLED:-${DATABASE_URL}}"
  echo "[qbitx-restore] Restoring managed PostgreSQL from ${DUMP_FILE}..."
  pg_restore -d "${TARGET_URL}" --clean --if-exists --no-owner --no-acl "${DUMP_FILE}"
else
  PG_USER="${POSTGRES_USER:-qbitx}"
  PG_DB="${POSTGRES_DB:-qbitx}"
  echo "[qbitx-restore] Restoring Docker Compose postgres (${PG_DB}) from ${DUMP_FILE}..."
  docker compose exec -T postgres pg_restore -U "${PG_USER}" -d "${PG_DB}" --clean --if-exists --no-owner --no-acl < "${DUMP_FILE}"
fi

echo "[qbitx-restore] Restore completed cleanly."
