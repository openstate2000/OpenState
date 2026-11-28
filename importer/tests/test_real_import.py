"""TC-DATA-001 to 012: import the real SRC-001 file for 2570.

Uses the files in data/raw and data/manifest.json, and the control totals in
data/control_totals, exactly as an operator would.
"""

from decimal import Decimal

import psycopg
import pytest

from conftest import REAL_SRC_001
from openstate_importer import manifest, pipeline
from openstate_importer.config import REPO_ROOT

pytestmark = [pytest.mark.db, pytest.mark.real_data]

CONTROL_TOTALS = REPO_ROOT / "data" / "control_totals" / "2570_ENACTED_ACT.csv"


def import_real(db_url) -> int:
    """Register every manifest file, load control totals, import SRC-001; returns the version id."""
    with psycopg.connect(db_url) as conn:
        for entry in manifest.load():
            pipeline.register_file(conn, entry.path)
        pipeline.set_control_totals(conn, CONTROL_TOTALS, 2570, "ENACTED_ACT", "test")
        conn.commit()
        run_id = pipeline.run_import(conn, REAL_SRC_001)
        status, error = conn.execute("SELECT status, error_summary FROM import_run WHERE import_run_id = %s",
                                     (run_id,)).fetchone()
        assert status == "SUCCEEDED", error
        return conn.execute("SELECT dataset_version_id FROM dataset_version WHERE import_run_id = %s",
                            (run_id,)).fetchone()[0]


@pytest.fixture
def real(db_url):
    if any(manifest.verify(entry) != "ok" for entry in manifest.load()):
        pytest.skip("raw files missing; run `openstate-importer download`")
    version_id = import_real(db_url)
    with psycopg.connect(db_url) as conn:
        yield conn, version_id


def test_tc_data_001_to_004_totals(real):
    conn, v = real
    count, total = conn.execute("SELECT count(*), sum(amount) FROM budget_line WHERE dataset_version_id = %s",
                                (v,)).fetchone()
    assert count == 96_042
    assert total == Decimal("3788000000000")

    by_group = dict(conn.execute("""SELECT budget_group_code, sum(amount) FROM budget_line
                                    WHERE dataset_version_id = %s GROUP BY 1""", (v,)).fetchall())
    expected_groups = dict(conn.execute(
        "SELECT scope_key, amount FROM control_total WHERE scope_type = 'BUDGET_GROUP'").fetchall())
    assert by_group == expected_groups and len(by_group) == 7

    by_ministry = dict(conn.execute("""SELECT ministry_code, sum(amount) FROM budget_line
                                       WHERE dataset_version_id = %s GROUP BY 1""", (v,)).fetchall())
    expected_ministries = dict(conn.execute(
        "SELECT scope_key, amount FROM control_total WHERE scope_type = 'MINISTRY'").fetchall())
    assert by_ministry == expected_ministries and len(by_ministry) == 33


def test_tc_data_005_node_sums(real):
    conn, v = real
    run_id = conn.execute("SELECT import_run_id FROM dataset_version WHERE dataset_version_id = %s", (v,)).fetchone()[0]
    passed, detail = conn.execute(
        "SELECT passed, detail FROM validation_result WHERE import_run_id = %s AND rule_id = 'VR-014'",
        (run_id,)).fetchone()
    assert passed, detail


def test_tc_data_006_node_counts(real):
    conn, v = real
    counts = dict(conn.execute(
        "SELECT level_type, count(*) FROM budget_node WHERE dataset_version_id = %s GROUP BY 1", (v,)).fetchall())
    assert counts == {"MINISTRY": 33, "AGENCY": 3_317, "PLAN": 4_479, "OUTPUT": 5_663, "ACTIVITY": 16_215}


def test_tc_data_007_shared_agency_code_80808(real):
    conn, v = real
    count, total = conn.execute("""SELECT count(*), sum(amount) FROM budget_node
                                   WHERE dataset_version_id = %s AND level_type = 'AGENCY'
                                     AND source_code = '80808'""", (v,)).fetchone()
    assert count == 29 and total == Decimal("280546668300")


def test_tc_data_008_ministry_80000_single_node(real):
    conn, v = real
    nodes = conn.execute("""SELECT name, amount FROM budget_node
                            WHERE dataset_version_id = %s AND level_type = 'MINISTRY'
                              AND source_code = '80000'""", (v,)).fetchall()
    assert nodes == [("ทุนหมุนเวียน", Decimal("299329427300"))]


def test_tc_data_009_duplicate_rows_kept(real):
    conn, v = real
    # DQ-005: 74 rows repeat an earlier row in everything but the amount.
    # They are separate budget items and must all be present.
    duplicated_beyond_first = conn.execute("""
        SELECT count(*) - count(DISTINCT (ministry_code, agency_code, budget_group_code, plan_name, output_name,
                                          activity_name, expenditure_type_code, expense_category_code,
                                          economic_type_code, item_name))
        FROM budget_line WHERE dataset_version_id = %s
    """, (v,)).fetchone()[0]
    assert duplicated_beyond_first == 74


def test_tc_data_012_path_keys_stable(real, tmp_path_factory):
    """Importing the same file into a second database gives the same path_key set."""
    import os
    import uuid

    from conftest import MIGRATIONS, migration_up_sql

    conn, v = real
    keys = {k for (k,) in conn.execute("SELECT path_key FROM budget_node WHERE dataset_version_id = %s", (v,))}

    base = os.environ["TEST_DATABASE_URL"]
    name = f"openstate_test_{uuid.uuid4().hex[:12]}"
    with psycopg.connect(base, autocommit=True) as admin:
        admin.execute(f'CREATE DATABASE "{name}"')
    try:
        url = psycopg.conninfo.make_conninfo(base, dbname=name)
        with psycopg.connect(url) as other:
            for migration in sorted(MIGRATIONS.glob("*.sql")):
                other.execute(migration_up_sql(migration))
        other_version = import_real(url)
        with psycopg.connect(url) as other:
            other_keys = {k for (k,) in other.execute(
                "SELECT path_key FROM budget_node WHERE dataset_version_id = %s", (other_version,))}
        assert keys == other_keys
    finally:
        with psycopg.connect(base, autocommit=True) as admin:
            admin.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')


# --- TC-DATA-010 and 011: trace stored rows back to the Excel file -----------

RAW_COLUMNS = {
    "min_name": "ministry_name_raw",
    "agc_name": "agency_name_raw",
    "plan_name": "plan_name_raw",
    "output_name": "output_name_raw",
    "act_name": "activity_name_raw",
    "item_name": "item_name_raw",
}


@pytest.fixture(scope="module")
def excel_rows():
    """Every data row of the real file, read directly with openpyxl (not the importer's reader)."""
    import openpyxl

    workbook = openpyxl.load_workbook(REAL_SRC_001, read_only=True, data_only=True)
    try:
        sheet = workbook["data"]
        rows = sheet.iter_rows(values_only=True)
        header = next(rows)
        return {number: dict(zip(header, values)) for number, values in enumerate(rows, start=2)}
    finally:
        workbook.close()


def test_tc_data_010_raw_values_match_source(real, excel_rows):
    """*_raw equals the cell text exactly: 500 random rows plus every row that normalization changed."""
    import random

    from openstate_importer.normalize import normalize_text

    conn, v = real
    changed = {n for n, r in excel_rows.items()
               if any(isinstance(r[c], str) and normalize_text(r[c]) != r[c] for c in RAW_COLUMNS)}
    sample = set(random.Random(2570).sample(sorted(excel_rows), 500)) | changed
    assert len(changed) > 8_000  # DQ-004: item_name alone changes in 8,386 rows

    stored = {row[0]: row[1:] for row in conn.execute(
        f"SELECT source_row_number, {', '.join(RAW_COLUMNS.values())} FROM budget_line "
        "WHERE dataset_version_id = %s AND source_row_number = ANY(%s)",
        (v, sorted(sample)))}
    assert set(stored) == sample

    mismatches = [(n, c) for n in sample for i, c in enumerate(RAW_COLUMNS)
                  if stored[n][i] != excel_rows[n][c]]
    assert mismatches == []


def test_tc_data_011_lines_trace_to_source_row(real, excel_rows):
    """100 random lines: follow budget_line to its file and row, and every field agrees."""
    from openstate_importer import reference

    conn, v = real
    lines = conn.execute("""
        SELECT l.source_row_number, sf.stored_path, sf.sha256,
               l.ministry_code, l.agency_code, l.budget_group_code, l.expenditure_type_code,
               l.expense_category_code, l.economic_type_code, l.amount,
               l.ministry_name_raw, l.agency_name_raw, l.plan_name_raw, l.output_name_raw,
               l.activity_name_raw, l.item_name_raw
        FROM budget_line l
        JOIN dataset_version dv USING (dataset_version_id)
        JOIN import_run ir USING (import_run_id)
        JOIN source_file sf USING (source_file_id)
        WHERE l.dataset_version_id = %s
        ORDER BY md5(l.source_row_number::text)
        LIMIT 100
    """, (v,)).fetchall()
    assert len(lines) == 100

    for (row_number, stored_path, sha256, ministry, agency, group, exp_type, category, economic, amount,
         *raw_names) in lines:
        assert stored_path == "data/raw/SRC-001/SRC-001_budget-act-2570_recurrent-capital.xlsx"
        assert sha256 == manifest.sha256_of(REAL_SRC_001)
        source = excel_rows[row_number]
        assert (ministry, agency) == (source["min"], source["agc"])
        assert group == reference.BUDGET_GROUP[source["group_budget"].strip()]
        assert exp_type == reference.EXPENDITURE_TYPE[source["objc"].strip()]
        assert category == reference.EXPENSE_CATEGORY[source["objc_8_name"].strip()]
        assert economic == reference.ECONOMIC_TYPE[source["cap_ncap"].strip()]
        assert amount == Decimal(source["p_total_bud"])
        assert raw_names == [source[c] for c in RAW_COLUMNS]
