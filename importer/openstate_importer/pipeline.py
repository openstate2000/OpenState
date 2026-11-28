"""Import steps behind the CLI (Architecture 5.1)."""

import csv
import json
from dataclasses import asdict, fields
from decimal import Decimal
from pathlib import Path

from psycopg import Connection
from psycopg.types.json import Jsonb

from . import __version__, manifest, reference
from .build_nodes import build_nodes, check_node_sums
from .config import MANIFEST_PATH, REPO_ROOT
from .sources import src_001
from .validate import (
    ERROR,
    ControlTotals,
    LineRecord,
    RuleResult,
    check_already_imported,
    check_control_totals_present,
    check_row_count_change,
    check_rows,
    check_structure,
    check_totals,
)
from .validate.rules import skipped

SUPPORTED_SOURCES = {"SRC-001"}


class PipelineError(Exception):
    """A user-facing error from an import step."""


# --- register-file -----------------------------------------------------------

def register_file(conn: Connection, path: Path, manifest_path: Path = MANIFEST_PATH) -> tuple[int, bool]:
    """Record a downloaded file. Returns (source_file_id, created)."""
    sha256 = manifest.sha256_of(path)
    entry = manifest.find_by_sha256(sha256, manifest_path)
    if entry is None:
        raise PipelineError(f"{path}: SHA-256 {sha256} is not in data/manifest.json; add the file there first")
    if path.resolve() != entry.path.resolve():
        raise PipelineError(f"{path}: manifest expects this file at {entry.stored_path}")

    existing = conn.execute("SELECT source_file_id FROM source_file WHERE sha256 = %s", (sha256,)).fetchone()
    if existing:
        return existing[0], False

    row = conn.execute("""
        INSERT INTO source_file (
            source_id, fiscal_year, budget_stage, original_filename, stored_path, download_url,
            resolved_url, size_bytes, sha256, http_etag, http_last_modified, published_at, downloaded_at
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING source_file_id
    """, (
        entry.source_id, entry.fiscal_year, entry.budget_stage, entry.original_filename, entry.stored_path,
        entry.download_url, entry.resolved_url, path.stat().st_size, sha256, entry.http_etag,
        entry.http_last_modified, entry.published_at, entry.downloaded_at,
    )).fetchone()
    return row[0], True


# --- set-control-totals ------------------------------------------------------

def set_control_totals(conn: Connection, csv_path: Path, fiscal_year: int, budget_stage: str,
                       entered_by: str) -> int:
    """Insert control totals typed from official documents. Returns the row count."""
    exists = conn.execute(
        "SELECT count(*) FROM control_total WHERE fiscal_year = %s AND budget_stage = %s",
        (fiscal_year, budget_stage),
    ).fetchone()[0]
    if exists:
        raise PipelineError(f"control totals for {fiscal_year} {budget_stage} already exist ({exists} rows); "
                           "they are immutable")

    with csv_path.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))

    file_ids: dict[str, int] = {}
    for line_number, row in enumerate(rows, start=2):
        scope_type, scope_key = row["scope_type"], row["scope_key"] or None
        if scope_type == "BUDGET_GROUP" and scope_key not in reference.BUDGET_GROUP.values():
            raise PipelineError(f"{csv_path}:{line_number}: unknown budget group {scope_key!r}")
        if scope_type == "MINISTRY" and not (scope_key and scope_key.isdigit() and len(scope_key) == 5):
            raise PipelineError(f"{csv_path}:{line_number}: ministry code must be 5 digits, got {scope_key!r}")
        sha = row["reference_sha256"]
        if sha not in file_ids:
            found = conn.execute("SELECT source_file_id FROM source_file WHERE sha256 = %s", (sha,)).fetchone()
            if not found:
                raise PipelineError(f"{csv_path}:{line_number}: reference file {sha} is not registered; "
                                   "run register-file on it first")
            file_ids[sha] = found[0]
        conn.execute("""
            INSERT INTO control_total (fiscal_year, budget_stage, scope_type, scope_key, label_th, amount,
                                       reference_source_file_id, reference_note, entered_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, (fiscal_year, budget_stage, scope_type, scope_key, row["label_th"], Decimal(row["amount"]),
              file_ids[sha], row["reference_note"], entered_by))
    return len(rows)


def load_control_totals(conn: Connection, fiscal_year: int, budget_stage: str) -> ControlTotals:
    total, groups, ministries = None, {}, {}
    for scope_type, scope_key, amount in conn.execute(
        "SELECT scope_type, scope_key, amount FROM control_total WHERE fiscal_year = %s AND budget_stage = %s",
        (fiscal_year, budget_stage),
    ):
        if scope_type == "TOTAL":
            total = amount
        elif scope_type == "BUDGET_GROUP":
            groups[scope_key] = amount
        else:
            ministries[scope_key] = amount
    return ControlTotals(total, groups, ministries)


# --- import ------------------------------------------------------------------

LINE_COLUMNS = [f.name for f in fields(LineRecord)]

# A run still RUNNING after this long lost its connection before it could
# record a result (TC-IMP-114); its data was rolled back by the server.
ABANDONED_AFTER = "1 hour"


def mark_abandoned_runs(conn: Connection) -> list[int]:
    """Mark import runs that can no longer finish as FAILED. Returns their ids."""
    ids = [row[0] for row in conn.execute(f"""
        UPDATE import_run SET status = 'FAILED', finished_at = clock_timestamp(),
            error_summary = 'abandoned: no result recorded within {ABANDONED_AFTER} (connection lost?)'
        WHERE status = 'RUNNING' AND started_at < now() - interval '{ABANDONED_AFTER}'
        RETURNING import_run_id
    """)]
    conn.commit()
    return ids


def run_import(conn: Connection, path: Path) -> int:
    """Import a registered SRC-001 file. Returns the import_run_id.

    The run is recorded first and committed, so failures stay visible in
    `status`. Budget rows are written in one transaction that also creates
    the STAGED version; any ERROR rule rolls all of it back (NFR-004).
    """
    sha256 = manifest.sha256_of(path)
    found = conn.execute(
        "SELECT source_file_id, source_id, fiscal_year, budget_stage FROM source_file WHERE sha256 = %s",
        (sha256,),
    ).fetchone()
    if not found:
        raise PipelineError(f"{path}: file is not registered; run register-file first")
    source_file_id, source_id, fiscal_year, budget_stage = found
    if source_id not in SUPPORTED_SOURCES:
        raise PipelineError(f"{path}: {source_id} files cannot be imported as budget data")
    mark_abandoned_runs(conn)

    run_id = conn.execute(
        "INSERT INTO import_run (source_file_id, status, importer_version) VALUES (%s, 'RUNNING', %s) "
        "RETURNING import_run_id",
        (source_file_id, __version__),
    ).fetchone()[0]
    conn.commit()

    try:
        results, records = _validate(conn, path, source_file_id, fiscal_year, budget_stage)
        if _has_error(results):
            _finish(conn, run_id, "VALIDATION_FAILED", results, records, _error_summary(results))
            conn.commit()
            return run_id

        version_id = _write_version(conn, run_id, fiscal_year, budget_stage, records)
        results.append(check_node_sums(conn, version_id))
        if _has_error(results):
            conn.rollback()
            _finish(conn, run_id, "VALIDATION_FAILED", results, records, _error_summary(results))
        else:
            _finish(conn, run_id, "SUCCEEDED", results, records, None)
        conn.commit()
    except src_001.SourceFileError as exc:
        conn.rollback()
        _finish(conn, run_id, "FAILED", [], None, str(exc))
        conn.commit()
    except BaseException as exc:
        # Best effort: if the connection itself was lost (TC-IMP-114), the
        # server has already rolled back and the run stays RUNNING; the
        # original error is what the caller needs to see.
        try:
            conn.rollback()
            _finish(conn, run_id, "FAILED", [], None, f"{type(exc).__name__}: {exc}")
            conn.commit()
        except Exception:
            pass
        raise
    _vacuum(conn)
    return run_id


def _vacuum(conn: Connection) -> None:
    """Reclaim the row versions left by setting activity_node_id, so the next import reuses the space."""
    autocommit = conn.autocommit
    conn.autocommit = True
    try:
        conn.execute("VACUUM (ANALYZE) budget_line, budget_node")
    finally:
        conn.autocommit = autocommit


def _validate(conn, path, source_file_id, fiscal_year, budget_stage) -> tuple[list[RuleResult], list | None]:
    previous = [row[0] for row in conn.execute(
        "SELECT import_run_id FROM import_run WHERE source_file_id = %s AND status = 'SUCCEEDED'",
        (source_file_id,),
    )]
    totals = load_control_totals(conn, fiscal_year, budget_stage)
    results = [check_already_imported(previous), check_control_totals_present(totals)]

    contents = src_001.read_workbook(path)
    structure = check_structure(contents)
    results.append(structure)

    records = None
    if structure.passed:
        row_results, records = check_rows(contents.rows)
        results += row_results
    else:
        results += [skipped(rule_id, ERROR, ["VR-002"]) for rule_id in
                    ("VR-003", "VR-004", "VR-005", "VR-006", "VR-007")]

    # Sums are only meaningful when every row parsed and control totals exist.
    blocked = [r.rule_id for r in results if r.severity == ERROR and not r.passed and r.rule_id != "VR-001"]
    results += check_totals(records, totals, blocked)

    if records is not None:
        published = conn.execute("""
            SELECT ir.row_count FROM dataset_version dv JOIN import_run ir USING (import_run_id)
            WHERE dv.status = 'PUBLISHED' AND dv.fiscal_year = %s AND dv.budget_stage = %s
        """, (fiscal_year, budget_stage)).fetchone()
        results.append(check_row_count_change(len(records), published[0] if published else None))
    return results, records


def _write_version(conn, run_id, fiscal_year, budget_stage, records) -> int:
    version_id = conn.execute(
        "INSERT INTO dataset_version (import_run_id, fiscal_year, budget_stage) VALUES (%s, %s, %s) "
        "RETURNING dataset_version_id",
        (run_id, fiscal_year, budget_stage),
    ).fetchone()[0]

    columns = ["dataset_version_id", "fiscal_year", "source_sheet", *LINE_COLUMNS]
    with conn.cursor().copy(f"COPY budget_line ({', '.join(columns)}) FROM STDIN") as copy:
        for record in records:
            values = asdict(record)
            copy.write_row([version_id, fiscal_year, src_001.SHEET_NAME, *(values[c] for c in LINE_COLUMNS)])

    build_nodes(conn, version_id)
    return version_id


def _finish(conn, run_id, status, results, records, error_summary) -> None:
    for r in results:
        conn.execute(
            "INSERT INTO validation_result (import_run_id, rule_id, severity, passed, detail) "
            "VALUES (%s, %s, %s, %s, %s)",
            (run_id, r.rule_id, r.severity, r.passed, Jsonb(r.detail)),
        )
    # clock_timestamp(): now() would give the start of this long transaction.
    conn.execute("""
        UPDATE import_run SET status = %s, finished_at = clock_timestamp(), row_count = %s, total_amount = %s,
                              error_summary = %s
        WHERE import_run_id = %s
    """, (
        status,
        None if records is None else len(records),
        None if records is None else sum(r.amount for r in records),
        error_summary,
        run_id,
    ))


def _has_error(results: list[RuleResult]) -> bool:
    return any(r.severity == ERROR and not r.passed for r in results)


def _error_summary(results: list[RuleResult]) -> str:
    failed = [r.rule_id for r in results if r.severity == ERROR and not r.passed]
    return "ERROR rules failed: " + ", ".join(sorted(failed))


# --- publish -----------------------------------------------------------------

def publish(conn: Connection, dataset_version_id: int, published_by: str, note: str | None) -> int | None:
    """Publish a STAGED version and supersede the previous one in one transaction.

    Returns the superseded version id, if any. The database trigger refuses
    versions whose import did not pass (FR-020).
    """
    row = conn.execute(
        "SELECT status, fiscal_year, budget_stage FROM dataset_version WHERE dataset_version_id = %s FOR UPDATE",
        (dataset_version_id,),
    ).fetchone()
    if row is None:
        raise PipelineError(f"dataset_version {dataset_version_id} does not exist")
    status, fiscal_year, budget_stage = row
    if status != "STAGED":
        raise PipelineError(f"dataset_version {dataset_version_id} is {status}; only STAGED versions can be published")

    previous = conn.execute("""
        UPDATE dataset_version SET status = 'SUPERSEDED'
        WHERE status = 'PUBLISHED' AND fiscal_year = %s AND budget_stage = %s
        RETURNING dataset_version_id
    """, (fiscal_year, budget_stage)).fetchone()
    conn.execute("""
        UPDATE dataset_version SET status = 'PUBLISHED', published_at = now(), published_by = %s,
                                   note = coalesce(%s, note)
        WHERE dataset_version_id = %s
    """, (published_by, note, dataset_version_id))
    return previous[0] if previous else None


def relative_to_repo(path: Path) -> str:
    try:
        return path.resolve().relative_to(REPO_ROOT).as_posix()
    except ValueError:
        return str(path)


def dumps(value) -> str:
    return json.dumps(value, ensure_ascii=False, default=str)


# --- load-glossary -----------------------------------------------------------

GLOSSARY_STATUSES = {"DRAFT", "NEEDS_SOURCE", "APPROVED"}


def load_glossary(conn: Connection, csv_path: Path) -> dict[str, int]:
    """Make glossary_term match the reviewed CSV in data/glossary. Returns counts by status.

    The CSV in Git is the source of truth: a reviewer approves a term by
    setting review_status=APPROVED and reviewed_by. Terms missing from the
    CSV are removed.
    """
    with csv_path.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))

    seen: set[str] = set()
    for line_number, row in enumerate(rows, start=2):
        term_id, status = row["term_id"].strip(), row["review_status"].strip()
        if not term_id or term_id in seen:
            raise PipelineError(f"{csv_path}:{line_number}: missing or duplicate term_id {term_id!r}")
        if status not in GLOSSARY_STATUSES:
            raise PipelineError(f"{csv_path}:{line_number}: unknown review_status {status!r}")
        if status == "APPROVED" and not (row["reviewed_by"].strip() and row["reference_url"].strip()):
            raise PipelineError(f"{csv_path}:{line_number}: APPROVED terms need reviewed_by and reference_url")
        seen.add(term_id)
        conn.execute("""
            INSERT INTO glossary_term (term_id, term_th, plain_explanation_th, reference_url, reference_note,
                                       review_status, reviewed_by, updated_at)
            VALUES (%s, %s, %s, %s, %s, %s, %s, now())
            ON CONFLICT (term_id) DO UPDATE SET
                term_th = EXCLUDED.term_th,
                plain_explanation_th = EXCLUDED.plain_explanation_th,
                reference_url = EXCLUDED.reference_url,
                reference_note = EXCLUDED.reference_note,
                review_status = EXCLUDED.review_status,
                reviewed_by = EXCLUDED.reviewed_by,
                updated_at = now()
        """, (term_id, row["term_th"].strip(), row["plain_explanation_th"].strip(),
              row["reference_url"].strip() or None, row["reference_note"].strip() or None,
              status, row["reviewed_by"].strip() or None))
    conn.execute("DELETE FROM glossary_term WHERE NOT (term_id = ANY(%s))", (sorted(seen),))

    counts = {status: 0 for status in sorted(GLOSSARY_STATUSES)}
    for row in rows:
        counts[row["review_status"].strip()] += 1
    return counts
