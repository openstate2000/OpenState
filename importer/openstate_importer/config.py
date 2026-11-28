"""Paths and settings shared by the importer."""

import os
from pathlib import Path

# The checkout that holds data/; set OPENSTATE_REPO_ROOT when the package is installed elsewhere (Docker).
REPO_ROOT = Path(os.environ.get("OPENSTATE_REPO_ROOT") or Path(__file__).resolve().parents[2])
MANIFEST_PATH = REPO_ROOT / "data" / "manifest.json"


def _read_dotenv(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip()
    return values


def env_file() -> Path:
    """.env at the repository root, or the file named by OPENSTATE_ENV_FILE (e.g. .env.neon)."""
    name = os.environ.get("OPENSTATE_ENV_FILE")
    return Path(name) if name and Path(name).is_absolute() else REPO_ROOT / (name or ".env")


def database_url() -> str:
    url = os.environ.get("DATABASE_URL") or _read_dotenv(env_file()).get("DATABASE_URL")
    if not url:
        raise SystemExit(f"DATABASE_URL is not set (environment or {env_file()})")
    return url


def setting(name: str) -> str | None:
    """A value from the environment, falling back to .env at the repository root."""
    return os.environ.get(name) or _read_dotenv(env_file()).get(name)
