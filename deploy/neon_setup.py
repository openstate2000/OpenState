"""Prepare a Neon database for OpenState (docs/Deployment Guide (Vercel + Neon).md).

Run from the repository root after putting the Neon owner connection string in
.env.neon as NEON_OWNER_URL:

    importer/.venv/Scripts/python deploy/neon_setup.py

It applies db/migrations with dbmate (Docker), creates the read-only login roles
used by the web app and the admin dashboard, and writes their connection
strings back into .env.neon. Passwords are generated here and never printed.
Running it again is safe: existing passwords are kept, new migrations applied.
"""

import os
import secrets
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import psycopg
from psycopg import sql

REPO_ROOT = Path(__file__).resolve().parents[1]
ENV_FILE = REPO_ROOT / os.environ.get("OPENSTATE_NEON_ENV", ".env.neon")

LOGIN_ROLES = {
    # login role: (group role it joins, password key in .env.neon)
    "openstate_web": ("web_ro", "WEB_DB_PASSWORD"),
    "openstate_admin": ("admin_ro", "ADMIN_DB_PASSWORD"),
}


def read_env(path: Path) -> dict[str, str]:
    values = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


def write_env(path: Path, values: dict[str, str]) -> None:
    lines = ["# Neon / Vercel settings for OpenState. Not committed (.gitignore).", ""]
    lines += [f"{key}={value}" for key, value in values.items()]
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def with_user(url: str, user: str, password: str, pooled: bool) -> str:
    """Same Neon endpoint and options, another role; pooled=True uses the -pooler host."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    if pooled and "-pooler" not in host:
        endpoint, _, rest = host.partition(".")
        host = f"{endpoint}-pooler.{rest}"
    port = f":{parts.port}" if parts.port else ""
    return urlunsplit((parts.scheme, f"{user}:{password}@{host}{port}", parts.path, parts.query, ""))


def main() -> int:
    if not ENV_FILE.is_file():
        print(f"{ENV_FILE.name} not found; create it with NEON_OWNER_URL=postgresql://...", file=sys.stderr)
        return 1
    env = read_env(ENV_FILE)
    owner_url = env.get("NEON_OWNER_URL")
    local_test = (urlsplit(owner_url or "").hostname or "") in {"localhost", "127.0.0.1", "host.docker.internal"}
    if not owner_url or ("sslmode=require" not in owner_url and not local_test):
        print("NEON_OWNER_URL must be the Neon owner connection string with sslmode=require", file=sys.stderr)
        return 1

    print("applying migrations with dbmate ...")
    subprocess.run(
        ["docker", "run", "--rm", "-v", f"{REPO_ROOT / 'db'}:/db:ro",
         "-e", "DATABASE_URL", "-e", "DBMATE_MIGRATIONS_DIR=/db/migrations", "-e", "DBMATE_NO_DUMP_SCHEMA=true",
         "ghcr.io/amacneil/dbmate:2.28", "up"],
        check=True,
        env={**os.environ, "DATABASE_URL": owner_url},
    )

    # A local dry run gives dbmate (in Docker) host.docker.internal; this script runs on the host itself.
    host_url = owner_url.replace("@host.docker.internal:", "@127.0.0.1:")
    with psycopg.connect(host_url, autocommit=True) as conn:
        for login, (group, password_key) in LOGIN_ROLES.items():
            password = env.get(password_key) or secrets.token_urlsafe(24)
            env[password_key] = password
            exists = conn.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (login,)).fetchone()
            statement = "ALTER ROLE {} LOGIN PASSWORD {}" if exists else "CREATE ROLE {} LOGIN PASSWORD {}"
            conn.execute(sql.SQL(statement).format(sql.Identifier(login), sql.Literal(password)))
            conn.execute(sql.SQL("GRANT {} TO {}").format(sql.Identifier(group), sql.Identifier(login)))
            print(f"role {login}: {'updated' if exists else 'created'} (member of {group})")

    env["DATABASE_URL"] = owner_url
    env["WEB_DATABASE_URL"] = with_user(owner_url, "openstate_web", env["WEB_DB_PASSWORD"], pooled=True)
    env["ADMIN_DATABASE_URL"] = with_user(owner_url, "openstate_admin", env["ADMIN_DB_PASSWORD"], pooled=False)
    env.setdefault("REVALIDATE_SECRET", secrets.token_urlsafe(32))
    env.setdefault("OPENSTATE_REVALIDATE_URLS", "https://<your-project>.vercel.app/api/revalidate")
    env.setdefault("PG_POOL_MAX", "1")
    write_env(ENV_FILE, env)
    print(f"wrote connection settings to {ENV_FILE.name} (passwords not shown)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
