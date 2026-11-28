"""Reference codes and known data issues.

The Thai names must match the seed rows in db/migrations exactly; a test
checks this against the database.
"""

BUDGET_GROUP = {
    "งบประมาณรายจ่ายงบกลาง": "CENTRAL",
    "งบประมาณรายจ่ายของหน่วยรับงบประมาณ": "AGENCY",
    "งบประมาณรายจ่ายบูรณาการ": "INTEGRATED",
    "งบประมาณรายจ่ายบุคลากร": "PERSONNEL",
    "งบประมาณรายจ่ายสำหรับทุนหมุนเวียน": "REVOLVING_FUND",
    "งบประมาณรายจ่ายเพื่อการชำระหนี้ภาครัฐ": "DEBT_SERVICE",
    "งบประมาณรายจ่ายเพื่อชดใช้เงินคงคลัง": "TREASURY_REIMBURSEMENT",
}

EXPENDITURE_TYPE = {
    "งบบุคลากร": "PERSONNEL",
    "งบดำเนินงาน": "OPERATING",
    "งบลงทุน": "INVESTMENT",
    "งบเงินอุดหนุน": "SUBSIDY",
    "งบรายจ่ายอื่น": "OTHER",
}

EXPENSE_CATEGORY = {
    "เงินเดือน ค่าจ้างประจำ": "SALARY_WAGE",
    "ค่าใช้จ่ายงบบุคลากร": "PERSONNEL_COST",
    "ค่าตอบแทนใช้สอยและวัสดุ": "COMPENSATION_SUPPLIES",
    "ค่าสาธารณูปโภค": "UTILITIES",
    "ค่าครุภัณฑ์ ที่ดิน และสิ่งก่อสร้าง": "EQUIPMENT_LAND_CONSTRUCTION",
    "เงินอุดหนุน": "GRANT",
    "รายจ่ายอื่น": "OTHER",
}

ECONOMIC_TYPE = {
    "รายจ่ายประจำ": "RECURRENT",
    "รายจ่ายลงทุน": "CAPITAL",
}

# DQ-001: ministry 80000 appears under two names; Budget Document No. 1
# uses "ทุนหมุนเวียน", so that is the display name.
MINISTRY_DISPLAY_NAME = {"80000": "ทุนหมุนเวียน"}

# Codes known to carry several names (DQ-001, DQ-002). VR-012 warns about
# any other code with more than one name.
KNOWN_MULTI_NAME_MINISTRY_CODES = frozenset({"80000"})
KNOWN_MULTI_NAME_AGENCY_CODES = frozenset({"80808"})
