#!/bin/sh
# TC-OPS-001: restore a backup into a scratch database and check the published
# figures, without touching the live database.
#   deploy/restore-check.sh backups/openstate-<stamp>.dump
set -eu
dump="$1"
COMPOSE="docker compose -f ${COMPOSE_FILE:-docker-compose.prod.yml}"
scratch="openstate_restore_check"
psql() { $COMPOSE exec -T db psql -v ON_ERROR_STOP=1 -U openstate "$@"; }

sha256sum -c "$dump.sha256"
psql -d postgres -c "DROP DATABASE IF EXISTS $scratch WITH (FORCE)" -c "CREATE DATABASE $scratch"
$COMPOSE exec -T db pg_restore -U openstate -d "$scratch" --no-owner --exit-on-error < "$dump"
psql -d "$scratch" -At -F ' | ' <<'SQL'
SELECT 'published versions', count(*) FROM dataset_version WHERE status = 'PUBLISHED';
SELECT 'lines / total', count(*), sum(amount) FROM budget_line l
  JOIN dataset_version v USING (dataset_version_id) WHERE v.status = 'PUBLISHED';
SELECT 'control totals matched',
       count(*) FILTER (WHERE ok), count(*)
FROM (
  SELECT ct.amount = coalesce(sum(l.amount), 0) AS ok
  FROM control_total ct
  JOIN dataset_version v ON v.status = 'PUBLISHED' AND v.fiscal_year = ct.fiscal_year AND v.budget_stage = ct.budget_stage
  LEFT JOIN budget_line l ON l.dataset_version_id = v.dataset_version_id AND (
       ct.scope_type = 'TOTAL'
    OR (ct.scope_type = 'BUDGET_GROUP' AND l.budget_group_code = ct.scope_key)
    OR (ct.scope_type = 'MINISTRY' AND l.ministry_code = ct.scope_key))
  GROUP BY ct.control_total_id, ct.amount
) t;
SELECT 'node sums (VR-014) mismatches', count(*) FROM budget_node n
  JOIN dataset_version v USING (dataset_version_id)
  LEFT JOIN (SELECT parent_node_id, sum(amount) s FROM budget_node GROUP BY 1) c ON c.parent_node_id = n.budget_node_id
  WHERE v.status = 'PUBLISHED' AND n.level < 5 AND c.s IS DISTINCT FROM n.amount;
SQL
psql -d postgres -c "DROP DATABASE $scratch WITH (FORCE)"
