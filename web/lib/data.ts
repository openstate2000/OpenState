import { unstable_cache } from "next/cache";

import { pool } from "./db";

// All queries go through the `web` schema views, which only expose
// PUBLISHED versions (Architecture AD-006).
//
// Results are cached and tagged so the database is read once per published
// version, not once per page view (AD-010 revised for Vercel + Neon, where
// compute time is a monthly quota). `publish` and `load-glossary` clear the tag
// through /api/revalidate. Cached values must be JSON-safe: dates are ISO
// strings and the glossary is an array.

export const DATA_TAG = "budget-data";

// Fallback refresh in case a publish could not reach /api/revalidate.
const FALLBACK_REVALIDATE_SECONDS = 3600;

function cached<A extends unknown[], R>(name: string, read: (...args: A) => Promise<R>) {
  return unstable_cache(read, [name], { tags: [DATA_TAG], revalidate: FALLBACK_REVALIDATE_SECONDS });
}

export interface PublishedVersion {
  datasetVersionId: string;
  fiscalYear: number;
  budgetStage: "DRAFT_BILL" | "ENACTED_ACT";
  /** ISO timestamps. */
  publishedAt: string;
  importedAt: string;
  rowCount: number;
  totalAmount: string;
  sourceId: string;
  sourceNameTh: string;
  sourcePublisher: string;
  sourceLandingUrl: string;
  sourceOriginalFilename: string;
  sourceDownloadUrl: string;
  sourceSha256: string;
  sourcePublishedAt: string | null;
}

export interface AmountRow {
  code: string;
  name: string;
  amount: string;
  href?: string;
  /** Glossary entry explaining this row's name, if any. */
  termId?: string;
}

export interface HomeData {
  version: PublishedVersion;
  ministries: AmountRow[];
  budgetGroups: AmountRow[];
}

export type LevelType = "MINISTRY" | "AGENCY" | "PLAN" | "OUTPUT" | "ACTIVITY";

export interface BudgetNode {
  id: string;
  level: number;
  levelType: LevelType;
  sourceCode: string | null;
  pathKey: string;
  name: string;
  amount: string;
  lineCount: number;
  childCount: number;
}

export interface BudgetItem {
  sourceRowNumber: number;
  name: string;
  amount: string;
  budgetGroup: string;
  expenditureType: string;
  expenseCategory: string;
  economicType: string;
}

export interface NodePage {
  version: PublishedVersion;
  node: BudgetNode;
  ancestors: BudgetNode[];
  children: AmountRow[];
  items: BudgetItem[];
  /** source_row_number to continue after, when more items exist. */
  nextCursor: number | null;
  itemsAfter: number | null;
}

export const ITEMS_PAGE_SIZE = 50;

const VERSION_COLUMNS = `
  dataset_version_id::text, fiscal_year, budget_stage, published_at, imported_at, row_count,
  total_amount, source_id, source_name_th, source_publisher, source_landing_url,
  source_original_filename, source_download_url, source_sha256, source_published_at`;

const NODE_COLUMNS = `
  budget_node_id::text AS id, level, level_type, source_code, path_key, name, amount, line_count, child_count`;

function toVersion(v: any): PublishedVersion {
  return {
    datasetVersionId: v.dataset_version_id,
    fiscalYear: v.fiscal_year,
    budgetStage: v.budget_stage,
    publishedAt: new Date(v.published_at).toISOString(),
    importedAt: new Date(v.imported_at).toISOString(),
    rowCount: v.row_count,
    totalAmount: v.total_amount,
    sourceId: v.source_id,
    sourceNameTh: v.source_name_th,
    sourcePublisher: v.source_publisher,
    sourceLandingUrl: v.source_landing_url,
    sourceOriginalFilename: v.source_original_filename,
    sourceDownloadUrl: v.source_download_url,
    sourceSha256: v.source_sha256,
    sourcePublishedAt: v.source_published_at,
  };
}

function toNode(n: any): BudgetNode {
  return {
    id: n.id,
    level: n.level,
    levelType: n.level_type,
    sourceCode: n.source_code,
    pathKey: n.path_key,
    name: n.name,
    amount: n.amount,
    lineCount: n.line_count,
    childCount: n.child_count,
  };
}

export function nodeHref(fiscalYear: number, pathKey: string): string {
  return `/budget/${fiscalYear}/${pathKey}`;
}

/**
 * The published version shown for a fiscal year (or the latest year);
 * an enacted Act wins over a draft bill.
 */
async function readPublishedVersion(fiscalYear?: number): Promise<PublishedVersion | null> {
  const result = await pool().query(
    `SELECT ${VERSION_COLUMNS} FROM web.published_version
     WHERE $1::smallint IS NULL OR fiscal_year = $1
     ORDER BY fiscal_year DESC, (budget_stage = 'ENACTED_ACT') DESC
     LIMIT 1`,
    [fiscalYear ?? null],
  );
  return result.rowCount === 0 ? null : toVersion(result.rows[0]);
}

export const getPublishedVersion = cached("published-version", readPublishedVersion);

export const getHomeData = cached("home", async (): Promise<HomeData | null> => {
  const version = await readPublishedVersion();
  if (!version) {
    return null;
  }
  const db = pool();
  const [ministries, groups] = await Promise.all([
    db.query(
      `SELECT source_code AS code, name, amount, path_key FROM web.budget_node
       WHERE dataset_version_id = $1 AND level = 1
       ORDER BY amount DESC, source_code`,
      [version.datasetVersionId],
    ),
    db.query(
      `SELECT code, name_th AS name, amount FROM web.budget_group_total
       WHERE dataset_version_id = $1
       ORDER BY act_chapter`,
      [version.datasetVersionId],
    ),
  ]);

  return {
    version,
    ministries: ministries.rows.map((r) => ({
      code: r.code,
      name: r.name,
      amount: r.amount,
      href: nodeHref(version.fiscalYear, r.path_key),
    })),
    budgetGroups: groups.rows.map((r) => ({ ...r, termId: `budget_group.${r.code}` })),
  };
});

/** A node with its breadcrumb, children and (for activities) one page of items. */
export const getNodePage = cached("node", async (
  fiscalYear: number,
  pathKey: string,
  after: number | null,
): Promise<NodePage | null> => {
  const version = await readPublishedVersion(fiscalYear);
  if (!version) {
    return null;
  }
  const db = pool();
  const found = await db.query(
    `SELECT ${NODE_COLUMNS} FROM web.budget_node
     WHERE dataset_version_id = $1 AND classification_type = 'ORGANIZATION' AND path_key = $2`,
    [version.datasetVersionId, pathKey],
  );
  if (found.rowCount === 0) {
    return null;
  }
  const node = toNode(found.rows[0]);

  const [ancestors, children, items] = await Promise.all([
    db.query(
      `WITH RECURSIVE up AS (
         SELECT * FROM web.budget_node WHERE budget_node_id = $1
         UNION ALL
         SELECT n.* FROM web.budget_node n JOIN up ON n.budget_node_id = up.parent_node_id
       )
       SELECT ${NODE_COLUMNS} FROM up WHERE budget_node_id <> $1 ORDER BY level`,
      [node.id],
    ),
    db.query(
      `SELECT ${NODE_COLUMNS} FROM web.budget_node WHERE parent_node_id = $1 ORDER BY amount DESC, name`,
      [node.id],
    ),
    node.levelType === "ACTIVITY"
      ? db.query(
          // Keyset pagination on source_row_number (NFR-002); one extra row tells us if more exist.
          `SELECT l.source_row_number, l.item_name, l.amount,
                  g.name_th AS budget_group, e.name_th AS expenditure_type,
                  c.name_th AS expense_category, t.name_th AS economic_type
           FROM web.budget_line l
           JOIN web.budget_group g ON g.code = l.budget_group_code
           JOIN web.expenditure_type e ON e.code = l.expenditure_type_code
           JOIN web.expense_category c ON c.code = l.expense_category_code
           JOIN web.economic_type t ON t.code = l.economic_type_code
           WHERE l.activity_node_id = $1 AND l.source_row_number > $2
           ORDER BY l.source_row_number
           LIMIT $3`,
          [node.id, after ?? 0, ITEMS_PAGE_SIZE + 1],
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const itemRows = items.rows.slice(0, ITEMS_PAGE_SIZE);
  const hasMore = items.rows.length > ITEMS_PAGE_SIZE;
  return {
    version,
    node,
    ancestors: ancestors.rows.map(toNode),
    children: children.rows.map((r) => ({
      code: r.id,
      name: r.name,
      amount: r.amount,
      href: nodeHref(fiscalYear, r.path_key),
    })),
    items: itemRows.map((r) => ({
      sourceRowNumber: r.source_row_number,
      name: r.item_name,
      amount: r.amount,
      budgetGroup: r.budget_group,
      expenditureType: r.expenditure_type,
      expenseCategory: r.expense_category,
      economicType: r.economic_type,
    })),
    nextCursor: hasMore ? itemRows[itemRows.length - 1].source_row_number : null,
    itemsAfter: after,
  };
});

export interface GlossaryTerm {
  termId: string;
  termTh: string;
  explanation: string;
  referenceUrl: string | null;
  referenceNote: string | null;
}

export type Glossary = Map<string, GlossaryTerm>;

const readGlossary = cached("glossary", async (): Promise<GlossaryTerm[]> => {
  const result = await pool().query(
    `SELECT term_id, term_th, plain_explanation_th, reference_url, reference_note
     FROM web.glossary_term ORDER BY term_id`,
  );
  return result.rows.map((r) => ({
    termId: r.term_id,
    termTh: r.term_th,
    explanation: r.plain_explanation_th,
    referenceUrl: r.reference_url,
    referenceNote: r.reference_note,
  }));
});

/** Reviewed glossary terms only; the view hides drafts (FR-009). */
export async function getGlossary(): Promise<Glossary> {
  return new Map((await readGlossary()).map((term) => [term.termId, term]));
}

export interface ControlTotal {
  scopeType: "TOTAL" | "BUDGET_GROUP" | "MINISTRY";
  scopeKey: string | null;
  label: string;
  amount: string;
  referenceNote: string;
  referenceFilename: string;
  referenceDownloadUrl: string;
}

export const getControlTotals = cached("control-totals", async (datasetVersionId: string): Promise<ControlTotal[]> => {
  const result = await pool().query(
    `SELECT scope_type, scope_key, label_th, amount, reference_note, reference_filename, reference_download_url
     FROM web.control_total WHERE dataset_version_id = $1
     ORDER BY CASE scope_type WHEN 'TOTAL' THEN 0 WHEN 'BUDGET_GROUP' THEN 1 ELSE 2 END, amount DESC`,
    [datasetVersionId],
  );
  return result.rows.map((r) => ({
    scopeType: r.scope_type,
    scopeKey: r.scope_key,
    label: r.label_th,
    amount: r.amount,
    referenceNote: r.reference_note,
    referenceFilename: r.reference_filename,
    referenceDownloadUrl: r.reference_download_url,
  }));
});
