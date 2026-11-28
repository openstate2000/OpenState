"""Build budget_node (ORGANIZATION hierarchy) from budget_line and check VR-014.

Runs inside the import transaction, after budget_line rows are loaded.
"""

from psycopg import Connection

from .validate import ERROR, RuleResult

# (level, level_type, columns of budget_line that make up the path, code column, name column)
LEVELS = (
    (1, "MINISTRY", ("ministry_code",), "ministry_code", "ministry_name"),
    (2, "AGENCY", ("agency_code", "agency_name"), "agency_code", "agency_name"),
    (3, "PLAN", ("agency_code", "agency_name", "plan_name"), None, "plan_name"),
    (4, "OUTPUT", ("agency_code", "agency_name", "plan_name", "output_name"), None, "output_name"),
    (5, "ACTIVITY", ("agency_code", "agency_name", "plan_name", "output_name", "activity_name"), None, "activity_name"),
)


def path_key_sql(level_type: str, columns: tuple[str, ...], alias: str = "l") -> str:
    """SQL for path_key: SHA-256 (hex) of the JSON array [level_type, *path].

    The JSON encoding keeps names containing separators unambiguous, and the
    result is stable when the same file is imported again (TC-DATA-012).
    """
    parts = ", ".join(f"{alias}.{column}" for column in columns)
    return f"encode(sha256(convert_to(json_build_array('{level_type}', {parts})::text, 'UTF8')), 'hex')"


def build_nodes(conn: Connection, dataset_version_id: int) -> None:
    # Rows loaded in this transaction have no planner statistics yet; without
    # ANALYZE the parent joins below fall back to nested loops over every line.
    conn.execute("ANALYZE budget_line")
    for level, level_type, path, code_column, name_column in LEVELS:
        key = path_key_sql(level_type, path)
        code = f"l.{code_column}" if code_column else "NULL"
        if level == 1:
            parent_select, parent_join, parent_group = "NULL::bigint", "", ""
        else:
            _, parent_type, parent_path, _, _ = LEVELS[level - 2]
            parent_select = "p.budget_node_id"
            parent_join = (
                "JOIN budget_node p ON p.dataset_version_id = l.dataset_version_id "
                f"AND p.classification_type = 'ORGANIZATION' AND p.level = {level - 1} "
                f"AND p.path_key = {path_key_sql(parent_type, parent_path)}"
            )
            parent_group = "p.budget_node_id, "
        # The code column and, below MINISTRY, the name column are part of the path.
        group_columns = ", ".join(f"l.{column}" for column in path)
        # A ministry is keyed by code alone; min() keeps its name deterministic
        # if a code ever has several names (VR-012 warns about that case).
        name = f"min(l.{name_column})" if level == 1 else f"l.{name_column}"

        conn.execute(f"""
            INSERT INTO budget_node (
                dataset_version_id, classification_type, parent_node_id, level, level_type,
                source_code, path_key, name, amount, line_count
            )
            SELECT l.dataset_version_id, 'ORGANIZATION', {parent_select}, {level}, '{level_type}',
                   {code}, {key}, {name}, sum(l.amount), count(*)
            FROM budget_line l
            {parent_join}
            WHERE l.dataset_version_id = %(v)s
            GROUP BY {parent_group}l.dataset_version_id, {group_columns}
        """, {"v": dataset_version_id})
        conn.execute("ANALYZE budget_node")

    conn.execute("""
        UPDATE budget_node n SET child_count = c.child_count
        FROM (
            SELECT parent_node_id, count(*) AS child_count
            FROM budget_node
            WHERE dataset_version_id = %(v)s AND parent_node_id IS NOT NULL
            GROUP BY parent_node_id
        ) c
        WHERE n.budget_node_id = c.parent_node_id
    """, {"v": dataset_version_id})

    _, _, activity_path, _, _ = LEVELS[-1]
    conn.execute(f"""
        UPDATE budget_line l SET activity_node_id = n.budget_node_id
        FROM budget_node n
        WHERE l.dataset_version_id = %(v)s
          AND n.dataset_version_id = l.dataset_version_id
          AND n.classification_type = 'ORGANIZATION'
          AND n.level = 5
          AND n.path_key = {path_key_sql("ACTIVITY", activity_path)}
    """, {"v": dataset_version_id})


def check_node_sums(conn: Connection, dataset_version_id: int) -> RuleResult:
    """VR-014: every node equals the sum of its children, and activities equal their lines."""
    row = conn.execute("""
        WITH children AS (
            SELECT parent_node_id, sum(amount) AS amount, sum(line_count) AS line_count, count(*) AS n
            FROM budget_node
            WHERE dataset_version_id = %(v)s AND parent_node_id IS NOT NULL
            GROUP BY parent_node_id
        ),
        lines AS (
            SELECT activity_node_id, sum(amount) AS amount, count(*) AS line_count
            FROM budget_line
            WHERE dataset_version_id = %(v)s
            GROUP BY activity_node_id
        )
        SELECT
            (SELECT count(*) FROM budget_node n LEFT JOIN children c ON c.parent_node_id = n.budget_node_id
             WHERE n.dataset_version_id = %(v)s AND n.level < 5
               AND (c.amount IS DISTINCT FROM n.amount OR c.line_count IS DISTINCT FROM n.line_count
                    OR c.n IS DISTINCT FROM n.child_count)) AS parent_mismatches,
            (SELECT count(*) FROM budget_node n LEFT JOIN lines s ON s.activity_node_id = n.budget_node_id
             WHERE n.dataset_version_id = %(v)s AND n.level = 5
               AND (s.amount IS DISTINCT FROM n.amount OR s.line_count IS DISTINCT FROM n.line_count
                    OR n.child_count <> 0)) AS activity_mismatches,
            (SELECT count(*) FROM budget_line
             WHERE dataset_version_id = %(v)s AND activity_node_id IS NULL) AS unlinked_lines,
            (SELECT coalesce(sum(amount), 0) FROM budget_node
             WHERE dataset_version_id = %(v)s AND level = 1) AS root_total,
            (SELECT coalesce(sum(amount), 0) FROM budget_line
             WHERE dataset_version_id = %(v)s) AS line_total,
            (SELECT json_object_agg(level_type, n) FROM (
                SELECT level_type, count(*) AS n FROM budget_node
                WHERE dataset_version_id = %(v)s GROUP BY level_type) t) AS node_counts
    """, {"v": dataset_version_id}).fetchone()

    parent_mismatches, activity_mismatches, unlinked, root_total, line_total, node_counts = row
    passed = parent_mismatches == 0 and activity_mismatches == 0 and unlinked == 0 and root_total == line_total
    return RuleResult("VR-014", ERROR, passed, {
        "parent_mismatches": parent_mismatches,
        "activity_mismatches": activity_mismatches,
        "unlinked_lines": unlinked,
        "root_total": str(root_total),
        "line_total": str(line_total),
        "node_counts": node_counts,
    })
