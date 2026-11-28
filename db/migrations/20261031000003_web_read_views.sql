-- migrate:up

-- The web app reads only through these views, as a member of web_ro
-- (Architecture AD-006). Unpublished versions are filtered out here, so the
-- web code cannot show them by mistake (BR-002, NFR-008).
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_ro') THEN
        CREATE ROLE web_ro NOLOGIN;
    END IF;
END;
$$;

CREATE SCHEMA web;

CREATE VIEW web.published_version AS
SELECT
    dv.dataset_version_id,
    dv.fiscal_year,
    dv.budget_stage,
    dv.published_at,
    ir.finished_at AS imported_at,
    ir.row_count,
    ir.total_amount,
    sf.source_id,
    s.name_th AS source_name_th,
    s.publisher AS source_publisher,
    s.landing_url AS source_landing_url,
    sf.original_filename AS source_original_filename,
    sf.download_url AS source_download_url,
    sf.sha256 AS source_sha256,
    sf.published_at AS source_published_at
FROM dataset_version dv
JOIN import_run ir ON ir.import_run_id = dv.import_run_id
JOIN source_file sf ON sf.source_file_id = ir.source_file_id
JOIN source s ON s.source_id = sf.source_id
WHERE dv.status = 'PUBLISHED';

CREATE VIEW web.budget_node AS
SELECT
    n.budget_node_id,
    n.dataset_version_id,
    n.classification_type,
    n.parent_node_id,
    n.level,
    n.level_type,
    n.source_code,
    n.path_key,
    n.name,
    n.amount,
    n.line_count,
    n.child_count
FROM budget_node n
JOIN dataset_version dv ON dv.dataset_version_id = n.dataset_version_id
WHERE dv.status = 'PUBLISHED';

CREATE VIEW web.budget_line AS
SELECT
    l.budget_line_id,
    l.dataset_version_id,
    l.activity_node_id,
    l.fiscal_year,
    l.source_sheet,
    l.source_row_number,
    l.ministry_code,
    l.agency_code,
    l.budget_group_code,
    l.expenditure_type_code,
    l.expense_category_code,
    l.economic_type_code,
    l.item_name,
    l.amount,
    l.amount_type
FROM budget_line l
JOIN dataset_version dv ON dv.dataset_version_id = l.dataset_version_id
WHERE dv.status = 'PUBLISHED';

CREATE VIEW web.budget_group_total AS
SELECT
    l.dataset_version_id,
    g.code,
    g.name_th,
    g.act_chapter,
    sum(l.amount) AS amount,
    count(*) AS line_count
FROM web.budget_line l
JOIN budget_group g ON g.code = l.budget_group_code
GROUP BY l.dataset_version_id, g.code, g.name_th, g.act_chapter;

CREATE VIEW web.budget_group AS SELECT code, name_th, act_chapter FROM budget_group;
CREATE VIEW web.expenditure_type AS SELECT code, name_th FROM expenditure_type;
CREATE VIEW web.expense_category AS SELECT code, name_th FROM expense_category;
CREATE VIEW web.economic_type AS SELECT code, name_th FROM economic_type;
CREATE VIEW web.glossary_term AS SELECT term_id, term_th, plain_explanation_th, reference_url FROM glossary_term;

GRANT USAGE ON SCHEMA web TO web_ro;
GRANT SELECT ON ALL TABLES IN SCHEMA web TO web_ro;

-- migrate:down

DROP SCHEMA web CASCADE;
