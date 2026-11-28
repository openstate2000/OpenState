-- migrate:up

-- Reference tables (Data Dictionary section 5). Codes are defined by the
-- project; name_th must match the value in the source file exactly.

CREATE TABLE budget_group (
    code text PRIMARY KEY,
    name_th text NOT NULL UNIQUE,
    act_chapter smallint NOT NULL
);

INSERT INTO budget_group (code, name_th, act_chapter) VALUES
    ('CENTRAL', 'งบประมาณรายจ่ายงบกลาง', 2),
    ('AGENCY', 'งบประมาณรายจ่ายของหน่วยรับงบประมาณ', 3),
    ('INTEGRATED', 'งบประมาณรายจ่ายบูรณาการ', 4),
    ('PERSONNEL', 'งบประมาณรายจ่ายบุคลากร', 5),
    ('REVOLVING_FUND', 'งบประมาณรายจ่ายสำหรับทุนหมุนเวียน', 6),
    ('DEBT_SERVICE', 'งบประมาณรายจ่ายเพื่อการชำระหนี้ภาครัฐ', 7),
    ('TREASURY_REIMBURSEMENT', 'งบประมาณรายจ่ายเพื่อชดใช้เงินคงคลัง', 8);

CREATE TABLE expenditure_type (
    code text PRIMARY KEY,
    name_th text NOT NULL UNIQUE
);

INSERT INTO expenditure_type (code, name_th) VALUES
    ('PERSONNEL', 'งบบุคลากร'),
    ('OPERATING', 'งบดำเนินงาน'),
    ('INVESTMENT', 'งบลงทุน'),
    ('SUBSIDY', 'งบเงินอุดหนุน'),
    ('OTHER', 'งบรายจ่ายอื่น');

CREATE TABLE expense_category (
    code text PRIMARY KEY,
    name_th text NOT NULL UNIQUE
);

INSERT INTO expense_category (code, name_th) VALUES
    ('SALARY_WAGE', 'เงินเดือน ค่าจ้างประจำ'),
    ('PERSONNEL_COST', 'ค่าใช้จ่ายงบบุคลากร'),
    ('COMPENSATION_SUPPLIES', 'ค่าตอบแทนใช้สอยและวัสดุ'),
    ('UTILITIES', 'ค่าสาธารณูปโภค'),
    ('EQUIPMENT_LAND_CONSTRUCTION', 'ค่าครุภัณฑ์ ที่ดิน และสิ่งก่อสร้าง'),
    ('GRANT', 'เงินอุดหนุน'),
    ('OTHER', 'รายจ่ายอื่น');

CREATE TABLE economic_type (
    code text PRIMARY KEY,
    name_th text NOT NULL UNIQUE
);

INSERT INTO economic_type (code, name_th) VALUES
    ('RECURRENT', 'รายจ่ายประจำ'),
    ('CAPITAL', 'รายจ่ายลงทุน');

-- Sources and files (Data Dictionary 6.1, 6.2)

CREATE TABLE source (
    source_id text PRIMARY KEY CHECK (source_id ~ '^SRC-\d{3}$'),
    name_th text NOT NULL,
    publisher text NOT NULL,
    landing_url text NOT NULL,
    format text NOT NULL CHECK (format IN ('xlsx', 'pdf'))
);

INSERT INTO source (source_id, name_th, publisher, landing_url, format) VALUES
    ('SRC-001', 'ข้อมูลพระราชบัญญัติงบประมาณรายจ่ายประจำปี จำแนกรายจ่ายประจำ-รายจ่ายลงทุน (Excel Data Table)',
     'สำนักงบประมาณ', 'https://www.bb.go.th/topic-detail.php?catID=0&id=19164&mid=1130', 'xlsx'),
    ('SRC-003', 'เอกสารประกอบงบประมาณและพระราชบัญญัติงบประมาณรายจ่าย',
     'สำนักงบประมาณ', 'https://www.bb.go.th/', 'pdf');

CREATE TABLE source_file (
    source_file_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_id text NOT NULL REFERENCES source,
    fiscal_year smallint NOT NULL CHECK (fiscal_year BETWEEN 2500 AND 2700),
    budget_stage text NOT NULL CHECK (budget_stage IN ('DRAFT_BILL', 'ENACTED_ACT')),
    original_filename text NOT NULL,
    stored_path text NOT NULL,
    download_url text NOT NULL,
    resolved_url text,
    size_bytes bigint NOT NULL CHECK (size_bytes > 0),
    sha256 char(64) NOT NULL UNIQUE CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    http_etag text,
    http_last_modified timestamptz,
    published_at date,
    downloaded_at timestamptz NOT NULL,
    registered_at timestamptz NOT NULL DEFAULT now()
);

-- Import runs and validation (Data Dictionary 6.3, 6.4)

CREATE TABLE import_run (
    import_run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_file_id bigint NOT NULL REFERENCES source_file,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    status text NOT NULL CHECK (status IN ('RUNNING', 'FAILED', 'VALIDATION_FAILED', 'SUCCEEDED')),
    row_count integer,
    total_amount numeric(18, 2),
    error_summary text,
    importer_version text NOT NULL,
    CHECK ((status = 'RUNNING') = (finished_at IS NULL))
);

CREATE INDEX import_run_source_file_idx ON import_run (source_file_id);

CREATE TABLE validation_result (
    import_run_id bigint NOT NULL REFERENCES import_run,
    rule_id text NOT NULL CHECK (rule_id ~ '^VR-\d{3}$'),
    severity text NOT NULL CHECK (severity IN ('ERROR', 'WARNING')),
    passed boolean NOT NULL,
    detail jsonb,
    PRIMARY KEY (import_run_id, rule_id)
);

-- Dataset versions (Data Dictionary 6.5)

CREATE TABLE dataset_version (
    dataset_version_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    import_run_id bigint NOT NULL UNIQUE REFERENCES import_run,
    fiscal_year smallint NOT NULL,
    budget_stage text NOT NULL CHECK (budget_stage IN ('DRAFT_BILL', 'ENACTED_ACT')),
    status text NOT NULL DEFAULT 'STAGED'
        CHECK (status IN ('STAGED', 'PUBLISHED', 'SUPERSEDED', 'WITHDRAWN')),
    created_at timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz,
    published_by text,
    note text,
    CHECK (status <> 'PUBLISHED' OR (published_at IS NOT NULL AND published_by IS NOT NULL))
);

-- At most one published version per fiscal year and stage.
CREATE UNIQUE INDEX dataset_version_one_published_idx
    ON dataset_version (fiscal_year, budget_stage)
    WHERE status = 'PUBLISHED';

-- Fact table (Data Dictionary 6.6)

CREATE TABLE budget_line (
    budget_line_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    dataset_version_id bigint NOT NULL REFERENCES dataset_version,
    fiscal_year smallint NOT NULL,
    source_sheet text NOT NULL,
    source_row_number integer NOT NULL CHECK (source_row_number >= 2),
    ministry_code text NOT NULL,
    ministry_name_raw text NOT NULL,
    ministry_name text NOT NULL,
    agency_code text NOT NULL,
    agency_name_raw text NOT NULL,
    agency_name text NOT NULL,
    budget_group_code text NOT NULL REFERENCES budget_group,
    plan_name_raw text NOT NULL,
    plan_name text NOT NULL,
    output_name_raw text NOT NULL,
    output_name text NOT NULL,
    activity_name_raw text NOT NULL,
    activity_name text NOT NULL,
    expenditure_type_code text NOT NULL REFERENCES expenditure_type,
    expense_category_code text NOT NULL REFERENCES expense_category,
    economic_type_code text NOT NULL REFERENCES economic_type,
    item_name_raw text NOT NULL,
    item_name text NOT NULL,
    amount numeric(18, 2) NOT NULL CHECK (amount > 0),
    amount_type text NOT NULL DEFAULT 'APPROPRIATION' CHECK (amount_type IN ('APPROPRIATION')),
    activity_node_id bigint,
    UNIQUE (dataset_version_id, source_row_number)
);

-- Drill-down hierarchy (Data Dictionary 6.7)

CREATE TABLE budget_node (
    budget_node_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    dataset_version_id bigint NOT NULL REFERENCES dataset_version,
    classification_type text NOT NULL CHECK (classification_type IN ('ORGANIZATION')),
    parent_node_id bigint REFERENCES budget_node,
    level smallint NOT NULL CHECK (level BETWEEN 1 AND 5),
    level_type text NOT NULL CHECK (level_type IN ('MINISTRY', 'AGENCY', 'PLAN', 'OUTPUT', 'ACTIVITY')),
    source_code text,
    path_key char(64) NOT NULL CHECK (path_key ~ '^[0-9a-f]{64}$'),
    name text NOT NULL,
    amount numeric(18, 2) NOT NULL CHECK (amount > 0),
    line_count integer NOT NULL CHECK (line_count > 0),
    child_count integer NOT NULL DEFAULT 0 CHECK (child_count >= 0),
    UNIQUE (dataset_version_id, classification_type, path_key),
    CHECK ((level = 1) = (parent_node_id IS NULL)),
    CHECK ((level_type IN ('MINISTRY', 'AGENCY')) = (source_code IS NOT NULL))
);

CREATE INDEX budget_node_parent_idx ON budget_node (parent_node_id);
CREATE INDEX budget_node_version_level_idx ON budget_node (dataset_version_id, level);

ALTER TABLE budget_line
    ADD CONSTRAINT budget_line_activity_node_fk FOREIGN KEY (activity_node_id) REFERENCES budget_node;

CREATE INDEX budget_line_activity_node_idx ON budget_line (activity_node_id, source_row_number);

-- Control totals entered by hand from official documents (Data Dictionary 6.8)

CREATE TABLE control_total (
    control_total_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fiscal_year smallint NOT NULL,
    budget_stage text NOT NULL CHECK (budget_stage IN ('DRAFT_BILL', 'ENACTED_ACT')),
    scope_type text NOT NULL CHECK (scope_type IN ('TOTAL', 'BUDGET_GROUP', 'MINISTRY')),
    scope_key text,
    label_th text NOT NULL,
    amount numeric(18, 2) NOT NULL CHECK (amount > 0),
    reference_source_file_id bigint NOT NULL REFERENCES source_file,
    reference_note text NOT NULL,
    entered_by text NOT NULL,
    entered_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((scope_type = 'TOTAL') = (scope_key IS NULL))
);

CREATE UNIQUE INDEX control_total_scope_idx
    ON control_total (fiscal_year, budget_stage, scope_type, coalesce(scope_key, ''));

-- Glossary (Data Dictionary 6.9); content is still open (DM-005)

CREATE TABLE glossary_term (
    term_id text PRIMARY KEY,
    term_th text NOT NULL,
    plain_explanation_th text NOT NULL,
    reference_url text
);

-- migrate:down

DROP TABLE glossary_term;
DROP TABLE control_total;
ALTER TABLE budget_line DROP CONSTRAINT budget_line_activity_node_fk;
DROP TABLE budget_node;
DROP TABLE budget_line;
DROP TABLE dataset_version;
DROP TABLE validation_result;
DROP TABLE import_run;
DROP TABLE source_file;
DROP TABLE source;
DROP TABLE economic_type;
DROP TABLE expense_category;
DROP TABLE expenditure_type;
DROP TABLE budget_group;
