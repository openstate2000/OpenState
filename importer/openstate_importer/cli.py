"""Command line interface: `openstate-importer <command>` (Architecture 5.1)."""

import argparse
import sys
from pathlib import Path

import psycopg

from . import manifest, pipeline
from .revalidate import revalidate_web
from .config import database_url
from .pipeline import PipelineError, dumps


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(prog="openstate-importer", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)

    p = commands.add_parser("download", help="fetch files in data/manifest.json and verify SHA-256")
    p.add_argument("--verify-only", action="store_true", help="only check local copies, never download")
    p.add_argument("--source", help="limit to one source id, e.g. SRC-001")
    p.set_defaults(handler=cmd_download)

    p = commands.add_parser("register-file", help="record a downloaded file in source_file")
    p.add_argument("path", type=Path)
    p.set_defaults(handler=cmd_register_file)

    p = commands.add_parser("set-control-totals", help="load control totals typed from official documents")
    p.add_argument("csv", type=Path)
    p.add_argument("--fiscal-year", type=int, required=True)
    p.add_argument("--stage", choices=["DRAFT_BILL", "ENACTED_ACT"], required=True)
    p.add_argument("--entered-by", required=True)
    p.set_defaults(handler=cmd_set_control_totals)

    p = commands.add_parser("import", help="validate and load a registered SRC-001 file as a STAGED version")
    p.add_argument("path", type=Path)
    p.set_defaults(handler=cmd_import)

    p = commands.add_parser("status", help="show import runs, validation results and versions")
    p.add_argument("--run", type=int, help="show one import run in detail (default: latest)")
    p.set_defaults(handler=cmd_status)

    p = commands.add_parser("publish", help="publish a STAGED version")
    p.add_argument("version", type=int)
    p.add_argument("--by", required=True, help="name of the person approving publication")
    p.add_argument("--note")
    p.set_defaults(handler=cmd_publish)

    p = commands.add_parser("load-glossary", help="sync glossary terms from a reviewed CSV")
    p.add_argument("csv", type=Path)
    p.set_defaults(handler=cmd_load_glossary)

    args = parser.parse_args(argv)
    try:
        return args.handler(args)
    except PipelineError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1


def _connect() -> psycopg.Connection:
    return psycopg.connect(database_url())


def cmd_download(args) -> int:
    failed = False
    for entry in manifest.load():
        if args.source and entry.source_id != args.source:
            continue
        state = manifest.verify(entry)
        if state == "ok":
            print(f"ok        {entry.stored_path}")
            continue
        if args.verify_only:
            print(f"{state:<9} {entry.stored_path}")
            failed = True
            continue
        print(f"download  {entry.stored_path}  <- {entry.download_url}")
        try:
            manifest.download(entry)
            print(f"ok        {entry.stored_path}")
        except (OSError, ValueError) as exc:
            print(f"failed    {entry.stored_path}: {exc}", file=sys.stderr)
            failed = True
    return 1 if failed else 0


def cmd_register_file(args) -> int:
    with _connect() as conn:
        file_id, created = pipeline.register_file(conn, args.path)
    print(f"source_file_id={file_id} ({'registered' if created else 'already registered'})")
    return 0


def cmd_set_control_totals(args) -> int:
    with _connect() as conn:
        count = pipeline.set_control_totals(conn, args.csv, args.fiscal_year, args.stage, args.entered_by)
    print(f"inserted {count} control totals for {args.fiscal_year} {args.stage}")
    return 0


def cmd_import(args) -> int:
    with _connect() as conn:
        run_id = pipeline.run_import(conn, args.path)
    print(f"import_run_id={run_id}")
    with _connect() as conn:
        _print_run(conn, run_id)
        status = conn.execute("SELECT status FROM import_run WHERE import_run_id = %s", (run_id,)).fetchone()[0]
    return 0 if status == "SUCCEEDED" else 2


def cmd_status(args) -> int:
    with _connect() as conn:
        for run_id in pipeline.mark_abandoned_runs(conn):
            print(f"marked abandoned import run {run_id} as FAILED")
        print("Import runs (latest 10)")
        for row in conn.execute("""
            SELECT ir.import_run_id, sf.source_id, sf.fiscal_year, sf.budget_stage, ir.status,
                   ir.started_at, ir.finished_at, ir.row_count, ir.total_amount, dv.dataset_version_id, dv.status
            FROM import_run ir
            JOIN source_file sf USING (source_file_id)
            LEFT JOIN dataset_version dv USING (import_run_id)
            ORDER BY ir.import_run_id DESC LIMIT 10
        """):
            run_id, source, year, stage, status, started, finished, rows, total, version, vstatus = row
            print(f"  run {run_id}: {source} {year} {stage} {status} started={started:%Y-%m-%d %H:%M:%S} "
                  f"finished={'-' if finished is None else f'{finished:%H:%M:%S}'} rows={rows} "
                  f"total={'-' if total is None else f'{total:,.2f}'} "
                  f"version={'-' if version is None else f'{version} ({vstatus})'}")

        run_id = args.run or conn.execute("SELECT max(import_run_id) FROM import_run").fetchone()[0]
        if run_id is not None:
            print()
            _print_run(conn, run_id)
    return 0


def cmd_publish(args) -> int:
    with _connect() as conn:
        previous = pipeline.publish(conn, args.version, args.by, args.note)
    print(f"dataset_version {args.version} is PUBLISHED"
          + (f"; version {previous} is SUPERSEDED" if previous else ""))
    for line in revalidate_web():
        print(line)
    return 0


def cmd_load_glossary(args) -> int:
    with _connect() as conn:
        counts = pipeline.load_glossary(conn, args.csv)
    print("glossary terms: " + ", ".join(f"{status}={n}" for status, n in counts.items())
          + " (the web shows APPROVED terms only)")
    for line in revalidate_web():
        print(line)
    return 0


def _print_run(conn: psycopg.Connection, run_id: int) -> None:
    row = conn.execute("""
        SELECT ir.status, sf.stored_path, sf.sha256, ir.started_at, ir.finished_at, ir.row_count,
               ir.total_amount, ir.error_summary, ir.importer_version
        FROM import_run ir JOIN source_file sf USING (source_file_id)
        WHERE ir.import_run_id = %s
    """, (run_id,)).fetchone()
    if row is None:
        print(f"import run {run_id} not found")
        return
    status, path, sha, started, finished, rows, total, error, version = row
    print(f"Import run {run_id}: {status}")
    print(f"  file      {path}")
    print(f"  sha256    {sha}")
    print(f"  started   {started}")
    print(f"  finished  {finished}")
    print(f"  rows      {rows}")
    print(f"  total     {'-' if total is None else f'{total:,.2f}'}")
    print(f"  importer  {version}")
    if error:
        print(f"  error     {error}")
    print("  rules")
    for rule_id, severity, passed, detail in conn.execute(
        "SELECT rule_id, severity, passed, detail FROM validation_result WHERE import_run_id = %s ORDER BY rule_id",
        (run_id,),
    ):
        mark = "PASS" if passed else ("FAIL" if severity == "ERROR" else "WARN")
        print(f"    {rule_id} {severity:<7} {mark}  {'' if passed else dumps(detail)}")


if __name__ == "__main__":
    sys.exit(main())
