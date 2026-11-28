-- migrate:up

-- SRC-007: Budget Procedures Act B.E. 2561, used as the reference for
-- glossary definitions (Data Source Inventory SRC-007).
INSERT INTO source (source_id, name_th, publisher, landing_url, format) VALUES
    ('SRC-007', 'พระราชบัญญัติวิธีการงบประมาณ พ.ศ. 2561', 'สำนักงบประมาณ',
     'https://www.bb.go.th/topic-detail.php?id=5649&mid=791&catID=0', 'pdf');

-- Glossary entries are drafted, then reviewed by a person before the web
-- shows them (FR-009: plain language must not change the official meaning).
ALTER TABLE glossary_term
    ADD COLUMN reference_note text,
    ADD COLUMN review_status text NOT NULL DEFAULT 'DRAFT'
        CHECK (review_status IN ('DRAFT', 'NEEDS_SOURCE', 'APPROVED')),
    ADD COLUMN reviewed_by text,
    ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
    ADD CONSTRAINT glossary_term_approved_has_reviewer
        CHECK (review_status <> 'APPROVED' OR (reviewed_by IS NOT NULL AND reference_url IS NOT NULL));

CREATE OR REPLACE VIEW web.glossary_term AS
SELECT term_id, term_th, plain_explanation_th, reference_url, reference_note
FROM glossary_term
WHERE review_status = 'APPROVED';

-- Control totals behind each published version, for the about-data page.
CREATE VIEW web.control_total AS
SELECT
    pv.dataset_version_id,
    ct.scope_type,
    ct.scope_key,
    ct.label_th,
    ct.amount,
    ct.reference_note,
    sf.original_filename AS reference_filename,
    sf.download_url AS reference_download_url
FROM web.published_version pv
JOIN control_total ct ON ct.fiscal_year = pv.fiscal_year AND ct.budget_stage = pv.budget_stage
JOIN source_file sf ON sf.source_file_id = ct.reference_source_file_id;

GRANT SELECT ON web.glossary_term, web.control_total TO web_ro;

-- migrate:down

DROP VIEW web.control_total;
DROP VIEW web.glossary_term;
CREATE VIEW web.glossary_term AS
SELECT term_id, term_th, plain_explanation_th, reference_url FROM glossary_term;
GRANT SELECT ON web.glossary_term TO web_ro;
ALTER TABLE glossary_term
    DROP CONSTRAINT glossary_term_approved_has_reviewer,
    DROP COLUMN updated_at,
    DROP COLUMN reviewed_by,
    DROP COLUMN review_status,
    DROP COLUMN reference_note;
DELETE FROM source WHERE source_id = 'SRC-007';
