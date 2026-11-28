"""data/manifest.json: where each official file comes from and its checksum."""

import hashlib
import json
import shutil
import tempfile
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from .config import MANIFEST_PATH, REPO_ROOT


@dataclass(frozen=True)
class ManifestEntry:
    source_id: str
    fiscal_year: int
    budget_stage: str
    stored_path: str
    original_filename: str
    landing_url: str
    download_url: str
    resolved_url: str | None
    size_bytes: int
    sha256: str
    http_etag: str | None
    http_last_modified: str | None
    published_at: str | None
    downloaded_at: str

    @property
    def path(self) -> Path:
        return REPO_ROOT / self.stored_path


def load(path: Path = MANIFEST_PATH) -> list[ManifestEntry]:
    data = json.loads(path.read_text(encoding="utf-8"))
    return [ManifestEntry(**entry) for entry in data["files"]]


def find_by_sha256(sha256: str, path: Path = MANIFEST_PATH) -> ManifestEntry | None:
    return next((entry for entry in load(path) if entry.sha256 == sha256), None)


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify(entry: ManifestEntry) -> str:
    """Return 'ok', 'missing' or 'mismatch' for the local copy of an entry."""
    if not entry.path.is_file():
        return "missing"
    return "ok" if sha256_of(entry.path) == entry.sha256 else "mismatch"


def download(entry: ManifestEntry) -> None:
    """Fetch an entry into data/raw and keep it only if the SHA-256 matches."""
    entry.path.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(entry.download_url, headers={"User-Agent": "OpenState-importer"})
    with tempfile.NamedTemporaryFile(dir=entry.path.parent, delete=False) as tmp:
        tmp_path = Path(tmp.name)
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                shutil.copyfileobj(response, tmp)
        except BaseException:
            tmp.close()
            tmp_path.unlink(missing_ok=True)
            raise
    actual = sha256_of(tmp_path)
    if actual != entry.sha256:
        tmp_path.unlink()
        raise ValueError(
            f"{entry.stored_path}: downloaded SHA-256 {actual} does not match the manifest; "
            "the source may have published a new version"
        )
    tmp_path.replace(entry.path)
