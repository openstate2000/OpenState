#!/bin/sh
# Runs once when the database volume is first created. Creates the login role
# used by the admin dashboard; table access comes only through admin_ro, which
# the migrations grant. For an existing database, run db/create_admin_login.sql.
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v admin_password="$ADMIN_DB_PASSWORD" <<'SQL'
CREATE ROLE admin_ro NOLOGIN;
CREATE ROLE openstate_admin LOGIN PASSWORD :'admin_password' IN ROLE admin_ro;
SQL
