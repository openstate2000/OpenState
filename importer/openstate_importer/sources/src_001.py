"""Reader for SRC-001: Budget Act Excel data table (sheet `data`).

Reading never cleans or drops values; it only returns the cells as found
so that validation can report problems and `*_raw` columns keep the exact
source text.
"""

import zipfile
from dataclasses import dataclass
from pathlib import Path

import openpyxl

SHEET_NAME = "data"

COLUMNS = (
    "min",
    "min_name",
    "agc",
    "agc_name",
    "group_budget",
    "plan_name",
    "output_name",
    "act_name",
    "objc",
    "objc_8_name",
    "cap_ncap",
    "item_name",
    "p_total_bud",
)


class SourceFileError(Exception):
    """The file cannot be read as an SRC-001 workbook at all."""


@dataclass(frozen=True)
class SheetContents:
    sheet_names: list[str]
    header: tuple | None
    # (Excel row number, cell values); the header is row 1.
    rows: list[tuple[int, tuple]]


def read_workbook(path: Path) -> SheetContents:
    try:
        workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
    except (zipfile.BadZipFile, OSError, KeyError, ValueError) as exc:
        raise SourceFileError(f"not a readable .xlsx file: {exc}") from exc

    try:
        sheet_names = list(workbook.sheetnames)
        if SHEET_NAME not in sheet_names:
            return SheetContents(sheet_names, None, [])

        header = None
        rows: list[tuple[int, tuple]] = []
        for row_number, values in enumerate(workbook[SHEET_NAME].iter_rows(values_only=True), start=1):
            values = _trim_trailing_empty(values)
            if row_number == 1:
                header = values
                continue
            if not values:
                continue
            rows.append((row_number, values))
        return SheetContents(sheet_names, header, rows)
    finally:
        workbook.close()


def _trim_trailing_empty(values: tuple) -> tuple:
    end = len(values)
    while end and values[end - 1] is None:
        end -= 1
    return tuple(values[:end])
