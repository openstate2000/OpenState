-- One-off for databases created before 02_admin_login.sh existed:
--   docker compose exec -T db psql -U openstate -d openstate -v admin_password="$ADMIN_DB_PASSWORD" -f - < db/create_admin_login.sql
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'admin_ro') THEN
        CREATE ROLE admin_ro NOLOGIN;
    END IF;
END;
$$;
CREATE ROLE openstate_admin LOGIN PASSWORD :'admin_password' IN ROLE admin_ro;
