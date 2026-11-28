#!/bin/sh
# Daily database backup (Architecture 7.4). Run from the repository root on the
# server, e.g. from cron:  15 3 * * * cd /srv/openstate && deploy/backup.sh
# Copying the files off the server is a separate step (OI-002 still open).
set -eu
BACKUP_DIR="${BACKUP_DIR:-backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
COMPOSE="docker compose -f ${COMPOSE_FILE:-docker-compose.prod.yml}"

mkdir -p "$BACKUP_DIR"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
out="$BACKUP_DIR/openstate-$stamp.dump"
$COMPOSE exec -T db pg_dump -U openstate -d openstate --format=custom > "$out.partial"
mv "$out.partial" "$out"
sha256sum "$out" > "$out.sha256"
find "$BACKUP_DIR" -name 'openstate-*.dump*' -mtime +"$KEEP_DAYS" -delete
echo "backup written: $out"
