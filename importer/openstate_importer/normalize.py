"""Text normalization rules (Data Dictionary 4.3)."""

import re
import unicodedata

_WHITESPACE = re.compile(r"\s+")


def normalize_text(value: str) -> str:
    """NFC, trim, and collapse runs of whitespace to one space.

    Spelling, digits and word breaks are never changed.
    """
    return _WHITESPACE.sub(" ", unicodedata.normalize("NFC", value)).strip()
