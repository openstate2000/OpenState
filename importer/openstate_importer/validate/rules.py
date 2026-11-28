"""Validation rules that run before anything is written to budget tables.

VR-014 needs the built hierarchy, so it lives in build_nodes.py.
"""

import re
from collections import defaultdict
from dataclasses import dataclass, field
from decimal import Decimal

from .. import reference
from ..normalize import normalize_text
from ..sources.src_001 import COLUMNS, SHEET_NAME, SheetContents

ERROR = "ERROR"
WARNING = "WARNING"

# Keep failure details small enough to read in `status`.
MAX_SAMPLES = 20

MINISTRY_CODE = re.compile(r"\d{5}")
AGENCY_CODE = re.compile(r"[0-9A-Z]{5}")

NAME_COLUMNS = ("min_name", "agc_name", "plan_name", "output_name", "act_name", "item_name")

_COL = {name: index for index, name in enumerate(COLUMNS)}

_CODE_LOOKUPS = {
    "group_budget": reference.BUDGET_GROUP,
    "objc": reference.EXPENDITURE_TYPE,
    "objc_8_name": reference.EXPENSE_CATEGORY,
    "cap_ncap": reference.ECONOMIC_TYPE,
}


@dataclass(frozen=True)
class RuleResult:
    rule_id: str
    severity: str
    passed: bool
    detail: dict = field(default_factory=dict)


@dataclass(frozen=True)
class ControlTotals:
    total: Decimal | None
    budget_group: dict[str, Decimal]
    ministry: dict[str, Decimal]


@dataclass(frozen=True)
class LineRecord:
    source_row_number: int
    ministry_code: str
    ministry_name_raw: str
    ministry_name: str
    agency_code: str
    agency_name_raw: str
    agency_name: str
    budget_group_code: str
    plan_name_raw: str
    plan_name: str
    output_name_raw: str
    output_name: str
    activity_name_raw: str
    activity_name: str
    expenditure_type_code: str
    expense_category_code: str
    economic_type_code: str
    item_name_raw: str
    item_name: str
    amount: int


def skipped(rule_id: str, severity: str, because: list[str]) -> RuleResult:
    """A rule that could not run because earlier rules failed; counts as not passed."""
    return RuleResult(rule_id, severity, False, {"skipped_because": because})


def check_already_imported(previous_successful_run_ids: list[int]) -> RuleResult:
    """VR-001: the file's SHA-256 has not been imported successfully before."""
    return RuleResult(
        "VR-001",
        ERROR,
        not previous_successful_run_ids,
        {"previous_successful_import_run_ids": previous_successful_run_ids},
    )


def check_control_totals_present(totals: ControlTotals) -> RuleResult:
    """VR-011: TOTAL, every budget group and at least one ministry exist."""
    missing_groups = sorted(set(reference.BUDGET_GROUP.values()) - set(totals.budget_group))
    passed = totals.total is not None and not missing_groups and bool(totals.ministry)
    return RuleResult(
        "VR-011",
        ERROR,
        passed,
        {
            "has_total": totals.total is not None,
            "missing_budget_groups": missing_groups,
            "ministry_count": len(totals.ministry),
        },
    )


def check_structure(contents: SheetContents) -> RuleResult:
    """VR-002: sheet `data` exists and the header is the 13 expected columns in order."""
    if contents.header is None:
        return RuleResult(
            "VR-002", ERROR, False,
            {"reason": f"sheet '{SHEET_NAME}' not found", "sheets": contents.sheet_names},
        )
    header = [None if value is None else str(value) for value in contents.header]
    passed = header == list(COLUMNS)
    return RuleResult("VR-002", ERROR, passed, {} if passed else {"expected": list(COLUMNS), "found": header})


def check_rows(rows: list[tuple[int, tuple]]) -> tuple[list[RuleResult], list[LineRecord] | None]:
    """VR-003 to VR-007 and VR-012.

    Returns line records only when none of these ERROR rules failed.
    """
    empty, bad_ministry, bad_agency, bad_amount = [], [], [], []
    unknown_codes: dict[str, set[str]] = defaultdict(set)
    agency_ministries: dict[str, set[str]] = defaultdict(set)
    ministry_names: dict[str, set[str]] = defaultdict(set)
    agency_names: dict[str, set[str]] = defaultdict(set)
    records: list[LineRecord] = []

    for row_number, values in rows:
        values = tuple(values) + (None,) * (len(COLUMNS) - len(values))
        row_ok = True

        empty_columns = [name for name in COLUMNS if _is_empty(values[_COL[name]])]
        if empty_columns:
            empty.append({"row": row_number, "columns": empty_columns})
            row_ok = False

        ministry_code, agency_code = values[_COL["min"]], values[_COL["agc"]]
        if not (isinstance(ministry_code, str) and MINISTRY_CODE.fullmatch(ministry_code)):
            bad_ministry.append({"row": row_number, "value": repr(ministry_code)})
            row_ok = False
        if not (isinstance(agency_code, str) and AGENCY_CODE.fullmatch(agency_code)):
            bad_agency.append({"row": row_number, "value": repr(agency_code)})
            row_ok = False

        amount = _parse_amount(values[_COL["p_total_bud"]])
        if amount is None:
            bad_amount.append({"row": row_number, "value": repr(values[_COL["p_total_bud"]])})
            row_ok = False

        codes = {}
        for column, lookup in _CODE_LOOKUPS.items():
            raw = values[_COL[column]]
            codes[column] = lookup.get(normalize_text(raw)) if isinstance(raw, str) else None
            if codes[column] is None:
                if not _is_empty(raw):
                    unknown_codes[column].add(str(raw))
                row_ok = False

        if not row_ok:
            continue

        raw_names = {column: str(values[_COL[column]]) for column in NAME_COLUMNS}
        names = {column: normalize_text(text) for column, text in raw_names.items()}

        agency_ministries[agency_code].add(ministry_code)
        ministry_names[ministry_code].add(names["min_name"])
        agency_names[agency_code].add(names["agc_name"])

        records.append(LineRecord(
            source_row_number=row_number,
            ministry_code=ministry_code,
            ministry_name_raw=raw_names["min_name"],
            ministry_name=reference.MINISTRY_DISPLAY_NAME.get(ministry_code, names["min_name"]),
            agency_code=agency_code,
            agency_name_raw=raw_names["agc_name"],
            agency_name=names["agc_name"],
            budget_group_code=codes["group_budget"],
            plan_name_raw=raw_names["plan_name"],
            plan_name=names["plan_name"],
            output_name_raw=raw_names["output_name"],
            output_name=names["output_name"],
            activity_name_raw=raw_names["act_name"],
            activity_name=names["act_name"],
            expenditure_type_code=codes["objc"],
            expense_category_code=codes["objc_8_name"],
            economic_type_code=codes["cap_ncap"],
            item_name_raw=raw_names["item_name"],
            item_name=names["item_name"],
            amount=amount,
        ))

    if not rows:
        vr003 = RuleResult("VR-003", ERROR, False, {"reason": "sheet has no data rows"})
    else:
        vr003 = RuleResult("VR-003", ERROR, not empty, _failures(empty))

    multi_ministry_agencies = {code: sorted(m) for code, m in agency_ministries.items() if len(m) > 1}
    results = [
        vr003,
        RuleResult("VR-004", ERROR, not bad_ministry and not bad_agency,
                   {**_failures(bad_ministry, "ministry"), **_failures(bad_agency, "agency")}),
        RuleResult("VR-005", ERROR, not bad_amount, _failures(bad_amount)),
        RuleResult("VR-006", ERROR, not unknown_codes,
                   {column: sorted(found)[:MAX_SAMPLES] for column, found in unknown_codes.items()}),
        RuleResult("VR-007", ERROR, not multi_ministry_agencies,
                   {"agencies_under_several_ministries": _first(multi_ministry_agencies)}),
        _check_name_variants(ministry_names, agency_names),
    ]

    if any(r.severity == ERROR and not r.passed for r in results):
        return results, None
    return results, records


def check_totals(records: list[LineRecord] | None, totals: ControlTotals, blocked_by: list[str]) -> list[RuleResult]:
    """VR-008 to VR-010: file sums equal control totals from official documents."""
    if records is None or blocked_by:
        return [skipped(rule_id, ERROR, blocked_by) for rule_id in ("VR-008", "VR-009", "VR-010")]

    by_group: dict[str, int] = defaultdict(int)
    by_ministry: dict[str, int] = defaultdict(int)
    for r in records:
        by_group[r.budget_group_code] += r.amount
        by_ministry[r.ministry_code] += r.amount
    total = sum(by_group.values())

    return [
        RuleResult("VR-008", ERROR, Decimal(total) == totals.total,
                   {"expected": str(totals.total), "found": str(total)}),
        _compare_scopes("VR-009", by_group, totals.budget_group),
        _compare_scopes("VR-010", by_ministry, totals.ministry),
    ]


def check_row_count_change(row_count: int, published_row_count: int | None) -> RuleResult:
    """VR-013: warn when the row count moves more than 10% from the published version."""
    if published_row_count is None:
        return RuleResult("VR-013", WARNING, True, {"published_row_count": None, "row_count": row_count})
    change = abs(row_count - published_row_count) / published_row_count
    return RuleResult(
        "VR-013", WARNING, change <= 0.10,
        {"published_row_count": published_row_count, "row_count": row_count, "change_ratio": round(change, 4)},
    )


def _is_empty(value) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def _parse_amount(value) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if value > 0 else None
    if isinstance(value, float) and value.is_integer() and value > 0:
        return int(value)
    return None


def _check_name_variants(ministry_names, agency_names) -> RuleResult:
    """VR-012: a code with several names, other than the known cases."""
    ministries = {c: sorted(n) for c, n in ministry_names.items()
                  if len(n) > 1 and c not in reference.KNOWN_MULTI_NAME_MINISTRY_CODES}
    agencies = {c: sorted(n) for c, n in agency_names.items()
                if len(n) > 1 and c not in reference.KNOWN_MULTI_NAME_AGENCY_CODES}
    return RuleResult(
        "VR-012", WARNING, not ministries and not agencies,
        {"ministry_codes": _first(ministries), "agency_codes": _first(agencies)},
    )


def _compare_scopes(rule_id: str, found: dict[str, int], expected: dict[str, Decimal]) -> RuleResult:
    mismatches = []
    for key in sorted(set(found) | set(expected)):
        f, e = found.get(key), expected.get(key)
        if f is None or e is None or Decimal(f) != e:
            mismatches.append({
                "key": key,
                "expected": None if e is None else str(e),
                "found": None if f is None else str(f),
            })
    return RuleResult(rule_id, ERROR, not mismatches, {
        "checked": len(expected),
        "mismatch_count": len(mismatches),
        "mismatches": mismatches[:MAX_SAMPLES],
    })


def _failures(samples: list, prefix: str = "") -> dict:
    if not samples:
        return {}
    key = f"{prefix}_" if prefix else ""
    return {f"{key}count": len(samples), f"{key}samples": samples[:MAX_SAMPLES]}


def _first(mapping: dict) -> dict:
    return dict(list(mapping.items())[:MAX_SAMPLES])
