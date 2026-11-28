"""Unit tests for reading and validation rules (no database needed)."""

from decimal import Decimal

import pytest

from conftest import REAL_SRC_001, numbered, row, write_workbook
from openstate_importer.normalize import normalize_text
from openstate_importer.sources import src_001
from openstate_importer.validate import (
    ControlTotals,
    check_control_totals_present,
    check_row_count_change,
    check_rows,
    check_structure,
    check_totals,
)


def by_rule(results):
    return {r.rule_id: r for r in results}


# --- UT: normalization (Data Dictionary 4.3) ---------------------------------

def test_normalize_trims_and_collapses_whitespace():
    assert normalize_text("  กรม  ทาง   หลวง \n") == "กรม ทาง หลวง"


def test_normalize_composes_unicode_and_keeps_digits():
    decomposed = "é"
    assert normalize_text(decomposed) == "é"
    assert normalize_text("ผลผลิตที่ ๑ และ 2") == "ผลผลิตที่ ๑ และ 2"


# --- VR-002 structure (TC-IMP-102 to 104) ------------------------------------

def test_missing_data_sheet_fails_vr002(tmp_path):
    path = write_workbook(tmp_path / "f.xlsx", [row()], sheet="Sheet1")
    result = check_structure(src_001.read_workbook(path))
    assert not result.passed and "not found" in result.detail["reason"]


def test_renamed_column_fails_vr002(tmp_path):
    header = list(src_001.COLUMNS[:-1]) + ["total"]
    path = write_workbook(tmp_path / "f.xlsx", [row()], header=header)
    assert not check_structure(src_001.read_workbook(path)).passed


def test_swapped_columns_fail_vr002(tmp_path):
    header = list(src_001.COLUMNS)
    header[0], header[2] = header[2], header[0]
    path = write_workbook(tmp_path / "f.xlsx", [row()], header=header)
    assert not check_structure(src_001.read_workbook(path)).passed


def test_valid_header_passes_vr002(tmp_path):
    path = write_workbook(tmp_path / "f.xlsx", [row()])
    contents = src_001.read_workbook(path)
    assert check_structure(contents).passed
    assert contents.rows[0][0] == 2


def test_not_an_excel_file_raises(tmp_path):
    path = tmp_path / "fake.xlsx"
    path.write_text("not a workbook")
    with pytest.raises(src_001.SourceFileError):
        src_001.read_workbook(path)


# --- VR-003 to VR-007 (TC-IMP-105 to 109) ------------------------------------

def test_valid_rows_produce_records():
    results, records = check_rows(numbered([row(), row(p_total_bud=2500)]))
    assert all(r.passed for r in results)
    assert [r.amount for r in records] == [1000, 2500]
    assert records[0].source_row_number == 2
    assert records[0].budget_group_code == "AGENCY"
    assert records[0].economic_type_code == "RECURRENT"


def test_blank_name_fails_vr003():
    results, records = check_rows(numbered([row(), row(agc_name="   ")]))
    vr003 = by_rule(results)["VR-003"]
    assert not vr003.passed and vr003.detail["samples"] == [{"row": 3, "columns": ["agc_name"]}]
    assert records is None


def test_empty_sheet_fails_vr003():
    results, records = check_rows([])
    assert not by_rule(results)["VR-003"].passed and records is None


@pytest.mark.parametrize("value", ["1000", 1000, "2000", "ABCDE"])
def test_bad_ministry_code_fails_vr004(value):
    results, _ = check_rows(numbered([row(min=value)]))
    assert not by_rule(results)["VR-004"].passed


def test_bad_agency_code_fails_vr004():
    results, _ = check_rows(numbered([row(agc="2001a")]))
    assert not by_rule(results)["VR-004"].passed


@pytest.mark.parametrize("value", [-100, 0, 100.5, "100", True])
def test_bad_amount_fails_vr005(value):
    results, _ = check_rows(numbered([row(p_total_bud=value)]))
    assert not by_rule(results)["VR-005"].passed


def test_integral_float_amount_is_accepted():
    _, records = check_rows(numbered([row(p_total_bud=1000.0)]))
    assert records[0].amount == 1000


def test_unknown_budget_group_fails_vr006():
    results, _ = check_rows(numbered([row(group_budget="งบประมาณรายจ่ายใหม่")]))
    vr006 = by_rule(results)["VR-006"]
    assert not vr006.passed and vr006.detail["group_budget"] == ["งบประมาณรายจ่ายใหม่"]


def test_agency_under_two_ministries_fails_vr007():
    results, _ = check_rows(numbered([row(), row(min="21000", min_name="กระทรวงสาธารณสุข")]))
    assert not by_rule(results)["VR-007"].passed


# --- VR-012 and known data issues --------------------------------------------

def test_unknown_name_variant_warns_vr012_but_imports():
    results, records = check_rows(numbered([row(), row(agc_name="ชื่ออื่น")]))
    vr012 = by_rule(results)["VR-012"]
    assert vr012.severity == "WARNING" and not vr012.passed
    assert records is not None


def test_known_variants_dq001_dq002_do_not_warn():
    rows = [
        row(min="80000", min_name="ทุนหมุนเวียน", agc="80808", agc_name="กรม ก เพื่อกองทุน ก"),
        row(min="80000", min_name="กองทุนและเงินทุนหมุนเวียน", agc="80808", agc_name="กรม ข เพื่อกองทุน ข"),
    ]
    results, records = check_rows(numbered(rows))
    assert by_rule(results)["VR-012"].passed
    assert {r.ministry_name for r in records} == {"ทุนหมุนเวียน"}
    assert records[1].ministry_name_raw == "กองทุนและเงินทุนหมุนเวียน"


def test_raw_values_are_kept_and_names_normalized():
    _, records = check_rows(numbered([row(item_name="  ค่า  ไฟฟ้า ")]))
    assert records[0].item_name_raw == "  ค่า  ไฟฟ้า "
    assert records[0].item_name == "ค่า ไฟฟ้า"


def test_rows_identical_except_amount_are_kept_dq005():
    _, records = check_rows(numbered([row(p_total_bud=100), row(p_total_bud=200), row(p_total_bud=100)]))
    assert len(records) == 3


# --- VR-008 to VR-011 (TC-IMP-110 to 112) ------------------------------------

def sample_records():
    _, records = check_rows(numbered([
        row(p_total_bud=1000),
        row(min="21000", min_name="กระทรวงสาธารณสุข", agc="21001", agc_name="สำนักงานปลัดกระทรวงสาธารณสุข",
            p_total_bud=3000),
    ]))
    return records


def test_matching_totals_pass():
    totals = ControlTotals(Decimal(4000), {"AGENCY": Decimal(4000)}, {"20000": Decimal(1000), "21000": Decimal(3000)})
    results = check_totals(sample_records(), totals, [])
    assert all(r.passed for r in results)


def test_amount_plus_100_fails_vr008_to_vr010():
    records = sample_records()
    totals = ControlTotals(Decimal(3900), {"AGENCY": Decimal(3900)}, {"20000": Decimal(900), "21000": Decimal(3000)})
    results = by_rule(check_totals(records, totals, []))
    assert not results["VR-008"].passed
    assert not results["VR-009"].passed
    assert results["VR-010"].detail["mismatches"] == [{"key": "20000", "expected": "900", "found": "1000"}]


def test_moving_100_between_ministries_fails_only_vr010():
    records = sample_records()
    totals = ControlTotals(Decimal(4000), {"AGENCY": Decimal(4000)}, {"20000": Decimal(1100), "21000": Decimal(2900)})
    results = by_rule(check_totals(records, totals, []))
    assert results["VR-008"].passed and results["VR-009"].passed
    assert not results["VR-010"].passed and results["VR-010"].detail["mismatch_count"] == 2


def test_missing_control_totals_fail_vr011_and_skip_sums():
    totals = ControlTotals(None, {}, {})
    assert not check_control_totals_present(totals).passed
    results = check_totals(sample_records(), totals, ["VR-011"])
    assert all(not r.passed and r.detail["skipped_because"] == ["VR-011"] for r in results)


# --- VR-013 (TC-IMP-116) -----------------------------------------------------

def test_row_count_change_over_10_percent_warns():
    assert check_row_count_change(1000, None).passed
    assert check_row_count_change(1100, 1000).passed
    result = check_row_count_change(1101, 1000)
    assert result.severity == "WARNING" and not result.passed


# --- Real file (TC-DATA checks that do not need the database) -----------------

@pytest.mark.real_data
def test_real_src001_passes_row_rules():
    if not REAL_SRC_001.is_file():
        pytest.skip("real SRC-001 file not downloaded")
    contents = src_001.read_workbook(REAL_SRC_001)
    assert check_structure(contents).passed
    results, records = check_rows(contents.rows)
    failed = [r.rule_id for r in results if not r.passed]
    assert failed == []
    assert len(records) == 96_042
    assert sum(r.amount for r in records) == 3_788_000_000_000
