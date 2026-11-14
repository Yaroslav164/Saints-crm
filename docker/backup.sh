#!/bin/sh
# Daily logical backup of the CRM database with retention. Runs as the `backup`
# compose service (profile "backup"), next to the db on the compose network.
# A dump is written immediately on start, then every BACKUP_INTERVAL_SECONDS.
set -eu

INTERVAL_SECONDS="${BACKUP_INTERVAL_SECONDS:-86400}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"

echo "backup: starting (interval ${INTERVAL_SECONDS}s, retention ${RETENTION_DAYS}d)"
while :; do
  stamp="$(date -u +%Y%m%d-%H%M%S)"
  file="/backups/saints_crm-${stamp}.dump"
  if pg_dump -h db -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc -f "${file}"; then
    echo "backup: wrote ${file}"
  else
    echo "backup: pg_dump failed" >&2
  fi
  find /backups -name 'saints_crm-*.dump' -mtime +"${RETENTION_DAYS}" -delete
  sleep "${INTERVAL_SECONDS}"
done