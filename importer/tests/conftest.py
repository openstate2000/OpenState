import json
import os
import re
import uuid
from pathlib import Path

import openpyxl
import psycopg
import pytest

from openstate_importer.config import REPO_ROOT
from openstate_importer.sources.src_001 import COLUMNS

MIGRATIONS = REPO_ROOT / "db" / "migrations"
REAL_SRC_001 = REPO_ROOT / "data" / "raw" / "SRC-001" / "SRC-001_budget-act-2570_recurrent-capital.xlsx"


def row(**overrides) -> tuple:
    """One valid SRC-001 row; override any column by name."""
    values = {
        "min": "20000",
        "min_name": "กระทรวงศึกษาธิการ",
        "agc": "20001",
        "agc_name": "สำนักงานปลัดกระทรวงศึกษาธิการ",
        "group_budget": "งบประมาณรายจ่ายของหน่วยรับงบประมาณ",
        "plan_name": "แผนงานพื้นฐาน",
        "output_name": "ผลผลิตที่ 1",
        "act_name": "กิจกรรมที่ 1",
        "objc": "งบดำเนินงาน",
        "objc_8_name": "ค่าตอบแทนใช้สอยและวัสดุ",
        "cap_ncap": "รายจ่ายประจำ",
        "item_name": "ค่าใช้จ่ายในการดำเนินงาน",
        "p_total_bud": 1000,
    }
    values.update(overrides)
    return tuple(values[c] for c in COLUMNS)


def numbered(rows: list[tuple]) -> list[tuple[int, tuple]]:
    return [(i, r) for i, r in enumerate(rows, start=2)]


def write_workbook(path: Path, rows: list[tuple], header=COLUMNS, sheet="data") -> Path:
    workbook = openpyxl.Workbook()
    worksheet = workbook.active
    worksheet.title = sheet
    worksheet.append(list(header))
    for r in rows:
        worksheet.append(list(r))
    workbook.save(path)
    return path


def write_manifest(path: Path, files: list[Path], fiscal_year=2570, stage="ENACTED_ACT") -> Path:
    from openstate_importer.manifest import sha256_of

    entries = [{
        "source_id": "SRC-001",
        "fiscal_year": fiscal_year,
        "budget_stage": stage,
        "stored_path": str(f),
        "original_filename": f.name,
        "landing_url": "https://example.test/landing",
        "download_url": f"https://example.test/{f.name}",
        "resolved_url": None,
        "size_bytes": f.stat().st_size,
        "sha256": sha256_of(f),
        "http_etag": None,
        "http_last_modified": None,
        "published_at": "2026-09-30",
        "downloaded_at": "2026-10-28T00:00:00Z",
    } for f in files]
    path.write_text(json.dumps({"files": entries}, ensure_ascii=False), encoding="utf-8")
    return path


def migration_up_sql(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    return re.split(r"^-- migrate:down", text, flags=re.M)[0].replace("-- migrate:up", "")


@pytest.fixture
def db_url():
    """A fresh database with all migrations applied, dropped after the test."""
    base = os.environ.get("TEST_DATABASE_URL")
    if not base:
        pytest.skip("TEST_DATABASE_URL is not set")
    name = f"openstate_test_{uuid.uuid4().hex[:12]}"
    with psycopg.connect(base, autocommit=True) as admin:
        admin.execute(f'CREATE DATABASE "{name}"')
    url = psycopg.conninfo.make_conninfo(base, dbname=name)
    try:
        with psycopg.connect(url) as conn:
            for migration in sorted(MIGRATIONS.glob("*.sql")):
                conn.execute(migration_up_sql(migration))
        yield url
    finally:
        with psycopg.connect(base, autocommit=True) as admin:
            admin.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
