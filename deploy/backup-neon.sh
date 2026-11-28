#!/bin/sh
# Back up the Neon database from the maintainer's machine (Vercel + Neon setup).
# Uses pg_dump from the postgres:18 image (Neon runs PostgreSQL 18; pg_dump must not be older than the server), so no local PostgreSQL install is needed.
#   sh deploy/backup-neon.sh            # reads DATABASE_URL from .env.neon
set -eu
ENV_FILE="${OPENSTATE_ENV_FILE:-.env.neon}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
url=$(grep '^DATABASE_URL=' "$ENV_FILE" | cut -d= -f2-)
[ -n "$url" ] || { echo "DATABASE_URL missing in $ENV_FILE" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
out="$BACKUP_DIR/openstate-neon-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker run --rm -e PGURL="$url" postgres:18 sh -c 'pg_dump "$PGURL" --format=custom --no-owner' > "$out.partial"
mv "$out.partial" "$out"
sha256sum "$out" > "$out.sha256"
echo "backup written: $out"
