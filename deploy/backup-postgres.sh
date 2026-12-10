#!/usr/bin/env bash
# Production PostgreSQL backup script for QbitX (Docker Compose or managed PostgreSQL).
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups/postgres}"
KEEP_DAYS="${KEEP_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/qbitx_${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"

if [ -n "${DATABASE_URL_UNPOOLED:-${DATABASE_URL:-}}" ]; then
  TARGET_URL="${DATABASE_URL_UNPOOLED:-${DATABASE_URL}}"
  echo "[qbitx-backup] Dumping managed PostgreSQL target to ${OUT_FILE}..."
  pg_dump "${TARGET_URL}" -F c -Z 6 --no-owner --no-acl -f "${OUT_FILE}"
else
  PG_USER="${POSTGRES_USER:-qbitx}"
  PG_DB="${POSTGRES_DB:-qbitx}"
  echo "[qbitx-backup] Dumping Docker Compose postgres service (${PG_DB}) to ${OUT_FILE}..."
  docker compose exec -T postgres pg_dump -U "${PG_USER}" -d "${PG_DB}" -F c -Z 6 --no-owner --no-acl > "${OUT_FILE}"
fi

if [ ! -s "${OUT_FILE}" ]; then
  echo "[qbitx-backup] ERROR: Backup file ${OUT_FILE} is empty." >&2
  rm -f "${OUT_FILE}"
  exit 1
fi

echo "[qbitx-backup] Pruning backups older than ${KEEP_DAYS} days in ${BACKUP_DIR}..."
find "${BACKUP_DIR}" -type f -name "qbitx_*.dump" -mtime "+${KEEP_DAYS}" -delete

echo "[qbitx-backup] Completed successfully: ${OUT_FILE}"
