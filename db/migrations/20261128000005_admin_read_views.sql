-- migrate:up

-- The admin dashboard (SRS 6.4) reads through these views as a member of
-- admin_ro. It is read-only: publishing stays in the importer CLI, where the
-- database guard applies (Architecture AD-007).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'admin_ro') THEN
        CREATE ROLE admin_ro NOLOGIN;
    END IF;
END;
$$;

CREATE SCHEMA admin;

CREATE VIEW admin.source_file AS
SELECT sf.source_file_id, sf.source_id, s.name_th AS source_name_th, sf.fiscal_year, sf.budget_stage,
       sf.original_filename, sf.stored_path, sf.download_url, sf.size_bytes, sf.sha256,
       sf.published_at, sf.downloaded_at, sf.registered_at
FROM source_file sf
JOIN source s USING (source_id);

CREATE VIEW admin.import_run AS
SELECT ir.import_run_id, ir.source_file_id, sf.source_id, sf.stored_path, sf.fiscal_year, sf.budget_stage,
       ir.status, ir.started_at, ir.finished_at, ir.row_count, ir.total_amount, ir.error_summary,
       ir.importer_version,
       dv.dataset_version_id, dv.status AS version_status,
       (SELECT count(*) FROM validation_result vr
        WHERE vr.import_run_id = ir.import_run_id AND NOT vr.passed AND vr.severity = 'ERROR') AS failed_errors,
       (SELECT count(*) FROM validation_result vr
        WHERE vr.import_run_id = ir.import_run_id AND NOT vr.passed AND vr.severity = 'WARNING') AS warnings
FROM import_run ir
JOIN source_file sf USING (source_file_id)
LEFT JOIN dataset_version dv USING (import_run_id);

CREATE VIEW admin.validation_result AS
SELECT import_run_id, rule_id, severity, passed, detail FROM validation_result;

CREATE VIEW admin.dataset_version AS
SELECT dv.dataset_version_id, dv.import_run_id, dv.fiscal_year, dv.budget_stage, dv.status, dv.created_at,
       dv.published_at, dv.published_by, dv.note, ir.row_count, ir.total_amount
FROM dataset_version dv
JOIN import_run ir USING (import_run_id);

CREATE VIEW admin.glossary_term AS
SELECT term_id, term_th, review_status, reviewed_by, reference_note, updated_at FROM glossary_term;

GRANT USAGE ON SCHEMA admin TO admin_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA admin TO admin_ro;

-- migrate:down

DROP SCHEMA admin CASCADE;
