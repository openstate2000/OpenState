"""Import pipeline against a real PostgreSQL database (TC-IMP-*).

Needs TEST_DATABASE_URL pointing at a server where the user may create databases.
"""

import csv

import psycopg
import pytest

from conftest import row, write_manifest, write_workbook
from openstate_importer import pipeline
from openstate_importer.pipeline import PipelineError

pytestmark = pytest.mark.db

GROUPS = {
    "CENTRAL": "งบประมาณรายจ่ายงบกลาง",
    "AGENCY": "งบประมาณรายจ่ายของหน่วยรับงบประมาณ",
    "INTEGRATED": "งบประมาณรายจ่ายบูรณาการ",
    "PERSONNEL": "งบประมาณรายจ่ายบุคลากร",
    "REVOLVING_FUND": "งบประมาณรายจ่ายสำหรับทุนหมุนเวียน",
    "DEBT_SERVICE": "งบประมาณรายจ่ายเพื่อการชำระหนี้ภาครัฐ",
    "TREASURY_REIMBURSEMENT": "งบประมาณรายจ่ายเพื่อชดใช้เงินคงคลัง",
}


def small_rows() -> list[tuple]:
    """One row per budget group so that every group has a control total."""
    rows = []
    for i, name in enumerate(GROUPS.values()):
        rows.append(row(group_budget=name, act_name=f"กิจกรรม {i}", p_total_bud=1000 * (i + 1)))
    rows.append(row(min="21000", min_name="กระทรวงสาธารณสุข", agc="21001",
                    agc_name="สำนักงานปลัดกระทรวงสาธารณสุข", p_total_bud=500))
    return rows


def control_csv(path, rows, reference_sha):
    from collections import defaultdict
    from openstate_importer.reference import BUDGET_GROUP

    groups, ministries = defaultdict(int), defaultdict(int)
    for r in rows:
        groups[BUDGET_GROUP[r[4]]] += r[12]
        ministries[r[0]] += r[12]
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["scope_type", "scope_key", "label_th", "amount", "reference_sha256", "reference_note"])
        writer.writerow(["TOTAL", "", "รวม", sum(groups.values()), reference_sha, "test"])
        for code, amount in groups.items():
            writer.writerow(["BUDGET_GROUP", code, code, amount, reference_sha, "test"])
        for code, amount in ministries.items():
            writer.writerow(["MINISTRY", code, code, amount, reference_sha, "test"])
    return path


@pytest.fixture
def setup(db_url, tmp_path):
    """Registered file + control totals for a small, known workbook."""
    rows = small_rows()
    xlsx = write_workbook(tmp_path / "small.xlsx", rows)
    manifest = write_manifest(tmp_path / "manifest.json", [xlsx])
    conn = psycopg.connect(db_url)
    file_id, _ = pipeline.register_file(conn, xlsx, manifest)
    sha = conn.execute("SELECT sha256 FROM source_file WHERE source_file_id = %s", (file_id,)).fetchone()[0]
    pipeline.set_control_totals(conn, control_csv(tmp_path / "ct.csv", rows, sha), 2570, "ENACTED_ACT", "test")
    conn.commit()
    yield conn, xlsx, tmp_path, rows
    conn.close()


def rules(conn, run_id):
    return {rule: (severity, passed) for rule, severity, passed in conn.execute(
        "SELECT rule_id, severity, passed FROM validation_result WHERE import_run_id = %s", (run_id,))}


def run_status(conn, run_id):
    return conn.execute("SELECT status FROM import_run WHERE import_run_id = %s", (run_id,)).fetchone()[0]


def version_of(conn, run_id):
    return conn.execute("SELECT dataset_version_id, status FROM dataset_version WHERE import_run_id = %s",
                        (run_id,)).fetchone()


def register_variant(conn, tmp_path, name, rows, **kwargs):
    xlsx = write_workbook(tmp_path / name, rows, **kwargs)
    pipeline.register_file(conn, xlsx, write_manifest(tmp_path / f"{name}.json", [xlsx]))
    conn.commit()
    return xlsx


# --- TC-IMP-001 to 004 ---------------------------------------------------------

def test_import_creates_staged_version(setup):
    conn, xlsx, _, rows = setup
    run_id = pipeline.run_import(conn, xlsx)
    assert run_status(conn, run_id) == "SUCCEEDED"
    assert all(passed for severity, passed in rules(conn, run_id).values() if severity == "ERROR")
    started, finished = conn.execute("SELECT started_at, finished_at FROM import_run WHERE import_run_id = %s",
                                     (run_id,)).fetchone()
    pending = conn.execute("SELECT clock_timestamp()").fetchone()[0]
    assert started < finished <= pending
    assert set(rules(conn, run_id)) == {f"VR-{i:03d}" for i in range(1, 15)}
    version_id, status = version_of(conn, run_id)
    assert status == "STAGED"
    count, total = conn.execute(
        "SELECT count(*), sum(amount) FROM budget_line WHERE dataset_version_id = %s", (version_id,)).fetchone()
    assert count == len(rows) and total == sum(r[12] for r in rows)


def test_nodes_sum_to_lines(setup):
    conn, xlsx, _, rows = setup
    version_id, _ = version_of(conn, pipeline.run_import(conn, xlsx))
    levels = dict(conn.execute(
        "SELECT level_type, count(*) FROM budget_node WHERE dataset_version_id = %s GROUP BY level_type",
        (version_id,)).fetchall())
    assert levels == {"MINISTRY": 2, "AGENCY": 2, "PLAN": 2, "OUTPUT": 2, "ACTIVITY": 8}
    root = conn.execute("SELECT sum(amount) FROM budget_node WHERE dataset_version_id = %s AND level = 1",
                        (version_id,)).fetchone()[0]
    assert root == sum(r[12] for r in rows)


def test_publish_and_supersede(setup):
    conn, xlsx, tmp_path, rows = setup
    first, _ = version_of(conn, pipeline.run_import(conn, xlsx))
    assert pipeline.publish(conn, first, "tester", None) is None
    conn.commit()

    # Same rows in another order: a different file with the same control totals.
    second_file = register_variant(conn, tmp_path, "second.xlsx", rows[::-1])
    second, _ = version_of(conn, pipeline.run_import(conn, second_file))
    assert pipeline.publish(conn, second, "tester", "second") == first
    conn.commit()

    statuses = dict(conn.execute("SELECT dataset_version_id, status FROM dataset_version").fetchall())
    assert statuses == {first: "SUPERSEDED", second: "PUBLISHED"}
    published = conn.execute("SELECT dataset_version_id FROM web.published_version").fetchall()
    assert published == [(second,)]


def test_web_views_hide_unpublished(setup):
    conn, xlsx, _, _ = setup
    version_id, _ = version_of(conn, pipeline.run_import(conn, xlsx))
    assert conn.execute("SELECT count(*) FROM web.budget_line").fetchone()[0] == 0
    pipeline.publish(conn, version_id, "tester", None)
    conn.commit()
    assert conn.execute("SELECT count(*) FROM web.budget_line").fetchone()[0] > 0


# --- TC-IMP-101 to 116 -------------------------------------------------------

def test_reimporting_same_file_fails_vr001(setup):
    conn, xlsx, _, _ = setup
    pipeline.run_import(conn, xlsx)
    run_id = pipeline.run_import(conn, xlsx)
    assert run_status(conn, run_id) == "VALIDATION_FAILED"
    assert rules(conn, run_id)["VR-001"] == ("ERROR", False)
    assert version_of(conn, run_id) is None


@pytest.mark.parametrize("case, kwargs, rule", [
    ("no_sheet", {"sheet": "Sheet1"}, "VR-002"),
    ("renamed", {"header": ["min", "min_name", "agc", "agc_name", "group_budget", "plan_name", "output_name",
                            "act_name", "objc", "objc_8_name", "cap_ncap", "item_name", "total"]}, "VR-002"),
])
def test_structure_errors_are_rejected(setup, case, kwargs, rule):
    conn, _, tmp_path, rows = setup
    bad = register_variant(conn, tmp_path, f"{case}.xlsx", rows, **kwargs)
    run_id = pipeline.run_import(conn, bad)
    assert run_status(conn, run_id) == "VALIDATION_FAILED"
    assert rules(conn, run_id)[rule] == ("ERROR", False)
    assert conn.execute("SELECT count(*) FROM budget_line").fetchone()[0] == 0


@pytest.mark.parametrize("case, change, rule", [
    ("blank", {"agc_name": " "}, "VR-003"),
    ("min", {"min": "1000"}, "VR-004"),
    ("negative", {"p_total_bud": -5}, "VR-005"),
    ("group", {"group_budget": "ไม่รู้จัก"}, "VR-006"),
    ("two_ministries", {"min": "21000", "min_name": "กระทรวงสาธารณสุข"}, "VR-007"),
])
def test_row_errors_are_rejected(setup, case, change, rule):
    conn, _, tmp_path, rows = setup
    changed = list(rows)
    changed[0] = row(**{"group_budget": GROUPS["CENTRAL"], "act_name": "กิจกรรม 0", "p_total_bud": 1000, **change})
    bad = register_variant(conn, tmp_path, f"{case}.xlsx", changed)
    run_id = pipeline.run_import(conn, bad)
    assert run_status(conn, run_id) == "VALIDATION_FAILED"
    assert rules(conn, run_id)[rule] == ("ERROR", False)


def test_amount_plus_100_is_rejected(setup):
    conn, _, tmp_path, rows = setup
    changed = list(rows)
    changed[-1] = rows[-1][:12] + (rows[-1][12] + 100,)
    run_id = pipeline.run_import(conn, register_variant(conn, tmp_path, "plus100.xlsx", changed))
    result = rules(conn, run_id)
    assert result["VR-008"] == result["VR-009"] == result["VR-010"] == ("ERROR", False)


def test_missing_control_totals_fail_vr011(db_url, tmp_path):
    xlsx = write_workbook(tmp_path / "f.xlsx", small_rows())
    with psycopg.connect(db_url) as conn:
        pipeline.register_file(conn, xlsx, write_manifest(tmp_path / "m.json", [xlsx], fiscal_year=2569))
        conn.commit()
        run_id = pipeline.run_import(conn, xlsx)
        assert rules(conn, run_id)["VR-011"] == ("ERROR", False)
        assert rules(conn, run_id)["VR-008"] == ("ERROR", False)


def test_corrupt_file_fails_cleanly(setup):
    conn, _, tmp_path, _ = setup
    fake = tmp_path / "fake.xlsx"
    fake.write_bytes(b"this is not a workbook")
    pipeline.register_file(conn, fake, write_manifest(tmp_path / "fake.json", [fake]))
    conn.commit()
    run_id = pipeline.run_import(conn, fake)
    status, error = conn.execute("SELECT status, error_summary FROM import_run WHERE import_run_id = %s",
                                 (run_id,)).fetchone()
    assert status == "FAILED" and "not a readable .xlsx" in error


def test_row_count_change_warns_but_imports(setup):
    conn, xlsx, tmp_path, rows = setup
    first, _ = version_of(conn, pipeline.run_import(conn, xlsx))
    pipeline.publish(conn, first, "tester", None)
    conn.commit()
    # Split the last 500-baht row into 500 rows of 1 baht: same totals, many more rows.
    last = rows[-1]
    split = [last[:11] + (f"รายการย่อย {i}", 1) for i in range(last[12])]
    run_id = pipeline.run_import(conn, register_variant(conn, tmp_path, "bigger.xlsx", rows[:-1] + split))
    assert run_status(conn, run_id) == "SUCCEEDED"
    assert rules(conn, run_id)["VR-013"] == ("WARNING", False)


def test_unregistered_file_is_refused(setup):
    conn, _, tmp_path, rows = setup
    other = write_workbook(tmp_path / "other.xlsx", rows[:1])
    with pytest.raises(PipelineError, match="not registered"):
        pipeline.run_import(conn, other)


# --- Database guards (TC-IMP-115, NFR-016) -------------------------------------

def test_database_refuses_publishing_failed_version(setup):
    conn, xlsx, _, _ = setup
    run_id = pipeline.run_import(conn, xlsx)
    version_id, _ = version_of(conn, run_id)
    conn.execute("UPDATE validation_result SET passed = false WHERE import_run_id = %s AND rule_id = 'VR-008'",
                 (run_id,))
    with pytest.raises(psycopg.errors.RaiseException, match="ERROR validation rule failed"):
        conn.execute("UPDATE dataset_version SET status = 'PUBLISHED', published_at = now(), published_by = 'x' "
                     "WHERE dataset_version_id = %s", (version_id,))
    conn.rollback()


def test_budget_lines_are_read_only_after_import(setup):
    conn, xlsx, _, _ = setup
    pipeline.run_import(conn, xlsx)
    with pytest.raises(psycopg.errors.RaiseException, match="only change in the import transaction"):
        conn.execute("UPDATE budget_line SET amount = amount + 1")
    conn.rollback()
    with pytest.raises(psycopg.errors.RaiseException, match="must not be deleted"):
        conn.execute("DELETE FROM budget_line")
    conn.rollback()
    with pytest.raises(psycopg.errors.RaiseException, match="must not be deleted"):
        conn.execute("DELETE FROM dataset_version")
    conn.rollback()


def test_web_role_cannot_read_base_tables(setup):
    conn, xlsx, _, _ = setup
    conn.execute("SET ROLE web_ro")
    assert conn.execute("SELECT count(*) FROM web.budget_node").fetchone()[0] == 0
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        conn.execute("SELECT count(*) FROM budget_line")
    conn.rollback()


def test_reference_names_match_database(setup):
    from openstate_importer import reference

    conn = setup[0]
    for table, mapping in [("budget_group", reference.BUDGET_GROUP), ("expenditure_type", reference.EXPENDITURE_TYPE),
                           ("expense_category", reference.EXPENSE_CATEGORY), ("economic_type", reference.ECONOMIC_TYPE)]:
        in_db = dict(conn.execute(f"SELECT name_th, code FROM {table}").fetchall())
        assert in_db == mapping, table


def test_lost_connection_leaves_no_partial_data(setup, db_url, monkeypatch):
    """TC-IMP-114: the server drops the import connection after budget rows are written."""
    conn, xlsx, _, _ = setup
    real_build_nodes = pipeline.build_nodes

    def build_then_disconnect(import_conn, version_id):
        real_build_nodes(import_conn, version_id)
        assert import_conn.execute("SELECT count(*) FROM budget_line").fetchone()[0] > 0
        with psycopg.connect(db_url, autocommit=True) as admin:
            admin.execute("SELECT pg_terminate_backend(%s)", (import_conn.info.backend_pid,))
        import_conn.execute("SELECT 1")  # the next statement finds the connection gone

    monkeypatch.setattr(pipeline, "build_nodes", build_then_disconnect)
    with pytest.raises(psycopg.OperationalError):
        pipeline.run_import(conn, xlsx)

    with psycopg.connect(db_url) as fresh:
        counts = fresh.execute("""
            SELECT (SELECT count(*) FROM dataset_version), (SELECT count(*) FROM budget_line),
                   (SELECT count(*) FROM budget_node), (SELECT count(*) FROM validation_result)
        """).fetchone()
        assert counts == (0, 0, 0, 0)
        # The run row was committed before the data transaction, so it stays visible.
        assert fresh.execute("SELECT status FROM import_run").fetchall() == [("RUNNING",)]


# --- Glossary review gate (FR-009) -------------------------------------------

GLOSSARY_HEADER = "term_id,term_th,plain_explanation_th,reference_note,reference_url,review_status,reviewed_by\n"


def test_web_shows_only_approved_glossary_terms(db_url, tmp_path):
    csv_path = tmp_path / "g.csv"
    csv_path.write_text(GLOSSARY_HEADER
                        + "a,คำ ก,อธิบาย ก,มาตรา 1,https://example.test/a,APPROVED,ผู้ตรวจ\n"
                        + "b,คำ ข,อธิบาย ข,มาตรา 2,https://example.test/b,DRAFT,\n"
                        + "c,คำ ค,อธิบาย ค,,,NEEDS_SOURCE,\n", encoding="utf-8")
    with psycopg.connect(db_url) as conn:
        assert pipeline.load_glossary(conn, csv_path) == {"APPROVED": 1, "DRAFT": 1, "NEEDS_SOURCE": 1}
        assert conn.execute("SELECT term_id FROM web.glossary_term").fetchall() == [("a",)]

        # Removing a term from the CSV removes it from the database.
        csv_path.write_text(GLOSSARY_HEADER + "b,คำ ข,อธิบาย ข,มาตรา 2,https://example.test/b,DRAFT,\n",
                            encoding="utf-8")
        pipeline.load_glossary(conn, csv_path)
        assert conn.execute("SELECT term_id FROM glossary_term").fetchall() == [("b",)]


@pytest.mark.parametrize("line", [
    "a,คำ,อธิบาย,มาตรา 1,https://example.test/a,APPROVED,\n",
    "a,คำ,อธิบาย,มาตรา 1,,APPROVED,ผู้ตรวจ\n",
    "a,คำ,อธิบาย,มาตรา 1,https://example.test/a,OK,\n",
])
def test_glossary_rejects_unreviewed_approval(db_url, tmp_path, line):
    csv_path = tmp_path / "g.csv"
    csv_path.write_text(GLOSSARY_HEADER + line, encoding="utf-8")
    with psycopg.connect(db_url) as conn, pytest.raises(PipelineError):
        pipeline.load_glossary(conn, csv_path)


def test_project_glossary_file_loads(db_url):
    from openstate_importer.config import REPO_ROOT

    with psycopg.connect(db_url) as conn:
        counts = pipeline.load_glossary(conn, REPO_ROOT / "data" / "glossary" / "glossary_th.csv")
    assert sum(counts.values()) >= 20


def test_abandoned_runs_are_marked_failed(setup):
    """A RUNNING run left by a lost connection is closed by the next import or `status`."""
    conn, xlsx, _, _ = setup
    file_id = conn.execute("SELECT source_file_id FROM source_file LIMIT 1").fetchone()[0]
    old, recent = (conn.execute(
        "INSERT INTO import_run (source_file_id, status, importer_version, started_at) "
        "VALUES (%s, 'RUNNING', 'test', now() - %s::interval) RETURNING import_run_id",
        (file_id, age)).fetchone()[0] for age in ("2 hours", "5 minutes"))
    conn.commit()

    assert pipeline.mark_abandoned_runs(conn) == [old]
    statuses = dict(conn.execute("SELECT import_run_id, status FROM import_run").fetchall())
    assert statuses == {old: "FAILED", recent: "RUNNING"}
