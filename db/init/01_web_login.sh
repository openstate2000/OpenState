#!/bin/sh
# Runs once when the database volume is first created. Creates the login
# role used by the web app; table access comes only through web_ro, which
# the migrations create and grant (Architecture AD-006).
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v web_password="$WEB_DB_PASSWORD" <<'SQL'
CREATE ROLE web_ro NOLOGIN;
CREATE ROLE openstate_web LOGIN PASSWORD :'web_password' IN ROLE web_ro;
SQL
