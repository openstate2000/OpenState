-- migrate:up

-- Publishing guard (FR-020, TC-IMP-115): a version may become PUBLISHED only
-- when its import run SUCCEEDED and no ERROR rule failed. Enforced here so
-- that a direct SQL update cannot bypass the importer CLI.
-- Status transitions: STAGED -> PUBLISHED -> SUPERSEDED, and any -> WITHDRAWN.
CREATE FUNCTION dataset_version_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'dataset_version rows must not be deleted (SRS 5.4); withdraw instead';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'STAGED' THEN
            RAISE EXCEPTION 'new dataset_version must start as STAGED';
        END IF;
        RETURN NEW;
    END IF;

    IF NEW.import_run_id <> OLD.import_run_id
        OR NEW.fiscal_year <> OLD.fiscal_year
        OR NEW.budget_stage <> OLD.budget_stage THEN
        RAISE EXCEPTION 'dataset_version identity columns are immutable';
    END IF;

    IF NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;

    IF NOT (
        (OLD.status = 'STAGED' AND NEW.status = 'PUBLISHED')
        OR (OLD.status = 'PUBLISHED' AND NEW.status = 'SUPERSEDED')
        OR (NEW.status = 'WITHDRAWN')
    ) THEN
        RAISE EXCEPTION 'invalid dataset_version status change % -> %', OLD.status, NEW.status;
    END IF;

    IF NEW.status = 'PUBLISHED' THEN
        IF NOT EXISTS (
            SELECT 1 FROM import_run
            WHERE import_run_id = NEW.import_run_id AND status = 'SUCCEEDED'
        ) THEN
            RAISE EXCEPTION 'cannot publish version %: import run did not succeed', NEW.dataset_version_id;
        END IF;
        IF EXISTS (
            SELECT 1 FROM validation_result
            WHERE import_run_id = NEW.import_run_id AND severity = 'ERROR' AND NOT passed
        ) THEN
            RAISE EXCEPTION 'cannot publish version %: an ERROR validation rule failed', NEW.dataset_version_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER dataset_version_guard
    BEFORE INSERT OR UPDATE OR DELETE ON dataset_version
    FOR EACH ROW EXECUTE FUNCTION dataset_version_guard();

-- Budget data is written only by the importer, inside the transaction that
-- creates its STAGED version (NFR-016). Afterwards it is read-only.
CREATE FUNCTION budget_data_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    version_status text;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION '% rows must not be deleted', TG_TABLE_NAME;
    END IF;

    SELECT status INTO version_status
    FROM dataset_version WHERE dataset_version_id = NEW.dataset_version_id;

    IF version_status <> 'STAGED' THEN
        RAISE EXCEPTION '% rows of a % version are read-only', TG_TABLE_NAME, version_status;
    END IF;

    IF TG_OP = 'UPDATE' AND NOT EXISTS (
        SELECT 1 FROM dataset_version
        WHERE dataset_version_id = NEW.dataset_version_id
          AND xmin = (txid_current() % 4294967296)::text::xid
    ) THEN
        RAISE EXCEPTION '% rows may only change in the import transaction that created them', TG_TABLE_NAME;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER budget_line_guard
    BEFORE INSERT OR UPDATE OR DELETE ON budget_line
    FOR EACH ROW EXECUTE FUNCTION budget_data_guard();

CREATE TRIGGER budget_node_guard
    BEFORE INSERT OR UPDATE OR DELETE ON budget_node
    FOR EACH ROW EXECUTE FUNCTION budget_data_guard();

-- Control totals are evidence for validation; correct them by inserting a
-- new fiscal year/stage set, never by editing in place.
CREATE FUNCTION control_total_guard() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'control_total rows are immutable';
END;
$$;

CREATE TRIGGER control_total_guard
    BEFORE UPDATE OR DELETE ON control_total
    FOR EACH ROW EXECUTE FUNCTION control_total_guard();

-- migrate:down

DROP TRIGGER control_total_guard ON control_total;
DROP FUNCTION control_total_guard();
DROP TRIGGER budget_node_guard ON budget_node;
DROP TRIGGER budget_line_guard ON budget_line;
DROP FUNCTION budget_data_guard();
DROP TRIGGER dataset_version_guard ON dataset_version;
DROP FUNCTION dataset_version_guard();
