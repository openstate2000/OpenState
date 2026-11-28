import { adminPool } from "./db";

// Queries for the admin dashboard (SRS 6.4), through the `admin` schema views.

export interface AdminRun {
  importRunId: number;
  sourceId: string;
  storedPath: string;
  fiscalYear: number;
  budgetStage: string;
  status: string;
  startedAt: Date;
  finishedAt: Date | null;
  rowCount: number | null;
  totalAmount: string | null;
  errorSummary: string | null;
  importerVersion: string;
  datasetVersionId: number | null;
  versionStatus: string | null;
  failedErrors: number;
  warnings: number;
}

export interface AdminRule {
  ruleId: string;
  severity: string;
  passed: boolean;
  detail: unknown;
}

function toRun(r: Record<string, unknown>): AdminRun {
  return {
    importRunId: Number(r.import_run_id),
    sourceId: r.source_id as string,
    storedPath: r.stored_path as string,
    fiscalYear: r.fiscal_year as number,
    budgetStage: r.budget_stage as string,
    status: r.status as string,
    startedAt: r.started_at as Date,
    finishedAt: r.finished_at as Date | null,
    rowCount: r.row_count as number | null,
    totalAmount: r.total_amount as string | null,
    errorSummary: r.error_summary as string | null,
    importerVersion: r.importer_version as string,
    datasetVersionId: r.dataset_version_id === null ? null : Number(r.dataset_version_id),
    versionStatus: r.version_status as string | null,
    failedErrors: Number(r.failed_errors),
    warnings: Number(r.warnings),
  };
}

export async function getAdminOverview() {
  const db = adminPool();
  const [versions, runs, files, glossary] = await Promise.all([
    db.query(`SELECT dataset_version_id, import_run_id, fiscal_year, budget_stage, status, created_at,
                     published_at, published_by, note, row_count, total_amount
              FROM admin.dataset_version ORDER BY dataset_version_id DESC`),
    db.query(`SELECT * FROM admin.import_run ORDER BY import_run_id DESC LIMIT 50`),
    db.query(`SELECT source_file_id, source_id, source_name_th, fiscal_year, budget_stage, original_filename,
                     stored_path, size_bytes, sha256, published_at, registered_at
              FROM admin.source_file ORDER BY source_file_id`),
    db.query(`SELECT review_status, count(*)::int AS n FROM admin.glossary_term GROUP BY review_status`),
  ]);
  return {
    versions: versions.rows,
    runs: runs.rows.map(toRun),
    files: files.rows,
    glossary: Object.fromEntries(glossary.rows.map((r) => [r.review_status, r.n])) as Record<string, number>,
  };
}

export async function getAdminRun(importRunId: number): Promise<{ run: AdminRun; rules: AdminRule[] } | null> {
  const db = adminPool();
  const [run, rules] = await Promise.all([
    db.query(`SELECT * FROM admin.import_run WHERE import_run_id = $1`, [importRunId]),
    db.query(`SELECT rule_id, severity, passed, detail FROM admin.validation_result
              WHERE import_run_id = $1 ORDER BY rule_id`, [importRunId]),
  ]);
  if (run.rowCount === 0) {
    return null;
  }
  return {
    run: toRun(run.rows[0]),
    rules: rules.rows.map((r) => ({ ruleId: r.rule_id, severity: r.severity, passed: r.passed, detail: r.detail })),
  };
}
