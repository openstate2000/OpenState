"""Grade the OpenState usability test responses exported from Google Forms.

    importer/.venv/Scripts/python usability/grade_responses.py responses.csv [--ut05 ut05_review.csv]

A task counts as successful only when the answer is right, the tester did not
give up, and nobody helped (Testing & Validation Plan 7.7). UT-05 is a free-text
explanation: the script makes a keyword guess and lists every answer so a person
can confirm it; pass a reviewed CSV (columns: respondent, pass = 1/0) with
--ut05 to override the guesses.
"""

import argparse
import csv
import re
import sys
import unicodedata
from pathlib import Path

TASKS = ["UT-01", "UT-02", "UT-03", "UT-04", "UT-05", "UT-06"]
TARGET_TESTERS = 6
TARGET_SUCCESS = 0.80


def norm(text: str) -> str:
    text = unicodedata.normalize("NFC", text or "")
    return re.sub(r"\s+", "", text).replace(",", "").replace("ํา", "ำ")


def column(row: dict, prefix: str) -> str:
    """The value of the column whose title starts with prefix (Google Forms keeps full titles)."""
    for key, value in row.items():
        if key and key.strip().startswith(prefix):
            return (value or "").strip()
    return ""


FOLLOW_UPS = ("ใช้เวลา", "ต้องให้คนอื่นช่วย")


def answer(row: dict, code: str) -> str:
    """The answer to a task question, not its time/help follow-ups."""
    for key, value in row.items():
        if key and key.strip().startswith(code + " ") and not any(f in key for f in FOLLOW_UPS):
            return (value or "").strip()
    return ""


def gave_up(answer: str) -> bool:
    return "หาไม่เจอ" in norm(answer)


# --- Answer checks (expected values: docs/Usability Test Kit.md section 4) ------

def ok_ut01(a: str) -> bool:
    n = norm(a)
    return "3788000000000" in n or ("3788000" in n and "ล้าน" in n) or ("3.788" in n and "ล้านล้าน" in n)


def ok_ut02(a: str) -> bool:
    return bool(re.search(r"(?<![\d.])9\.(49|5)(?!\d)", norm(a)))


def ok_ut03(amount: str, plan: str) -> bool:
    n = norm(amount)
    amount_ok = "116499969200" in n or (("116500" in n or "116499.9" in n or "116499" in n) and "ล้าน" in n) \
        or ("116.5" in n and "พันล้าน" in n)
    return amount_ok and "โลจิสติกส์" in norm(plan)


def ok_ut04(a: str) -> bool:
    return "สำนักงบประมาณ" in norm(a)


UT05_KEYWORDS = ("แยก", "สำรอง", "ฉุกเฉิน", "จัดสรร", "ส่วนกลาง", "จำเป็น", "เร่งด่วน")


def guess_ut05(a: str) -> bool:
    n = norm(a)
    return not gave_up(a) and any(k in n for k in UT05_KEYWORDS)


def ok_ut06(a: str) -> bool:
    return norm(a) == norm("วงเงินที่ได้รับอนุมัติให้ใช้ได้")


def independent(row: dict, task: str) -> bool:
    time = column(row, f"{task} ใช้เวลา")
    helped = column(row, f"{task} ต้องให้คนอื่นช่วย")
    return "หาไม่เจอ" not in time and helped.startswith("ไม่ต้อง")


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--ut05", type=Path, help="reviewed UT-05 results: columns respondent, pass (1/0)")
    args = parser.parse_args()

    with args.csv.open(encoding="utf-8-sig", newline="") as handle:
        rows = [r for r in csv.DictReader(handle) if column(r, "ความยินยอม").startswith("ยินยอม")]

    reviewed = {}
    if args.ut05:
        with args.ut05.open(encoding="utf-8-sig", newline="") as handle:
            reviewed = {r["respondent"].strip(): r["pass"].strip() == "1" for r in csv.DictReader(handle)}

    results = []
    for i, row in enumerate(rows, start=1):
        rid = f"P{i}"
        answers = {
            "UT-01": ok_ut01(answer(row, "UT-01")),
            "UT-02": ok_ut02(answer(row, "UT-02")),
            "UT-03": ok_ut03(answer(row, "UT-03a"), answer(row, "UT-03b")),
            "UT-04": ok_ut04(answer(row, "UT-04")),
            "UT-05": reviewed.get(rid, guess_ut05(answer(row, "UT-05"))),
            "UT-06": ok_ut06(answer(row, "UT-06")),
        }
        success = {t: answers[t] and independent(row, t) for t in TASKS}
        results.append((rid, row, success))

    n = len(results)
    print(f"# ผลการทดสอบผู้ใช้ OpenState\n\nผู้ทดสอบที่ยินยอม: {n} คน (เป้าหมาย ≥ {TARGET_TESTERS})\n")
    if n == 0:
        return 0

    print("| ผู้ทดสอบ | กลุ่ม | อุปกรณ์ | " + " | ".join(TASKS) + " | สำเร็จ | ง่าย (1–5) | หน้าตา (1–5) |")
    print("|---|---|---|" + "---|" * len(TASKS) + "---|---|---|")
    for rid, row, success in results:
        marks = " | ".join("✓" if success[t] else "✗" for t in TASKS)
        print(f"| {rid} | {column(row, 'กลุ่ม')} | {column(row, 'อุปกรณ์')} | {marks} | {sum(success.values())}/6 | "
              f"{column(row, 'Q1')} | {column(row, 'Q2')} |")

    total = sum(sum(s.values()) for _, _, s in results)
    rate = total / (n * len(TASKS))
    print("\n| งาน | สำเร็จ |\n|---|---|")
    for t in TASKS:
        k = sum(s[t] for _, _, s in results)
        print(f"| {t} | {k}/{n} ({k / n:.0%}) |")
    print(f"\n**อัตราสำเร็จรวม: {total}/{n * len(TASKS)} = {rate:.1%}** "
          f"({'ผ่าน' if rate >= TARGET_SUCCESS else 'ไม่ผ่าน'}เกณฑ์ ≥ {TARGET_SUCCESS:.0%}; "
          f"จำนวนผู้ทดสอบ{'ครบ' if n >= TARGET_TESTERS else 'ยังไม่ครบ'})")

    for label, prefix in (("ความง่าย", "Q1"), ("ความชอบหน้าตา", "Q2")):
        scores = [int(column(r, prefix)) for _, r, _ in results if column(r, prefix).isdigit()]
        if scores:
            print(f"- คะแนน{label}เฉลี่ย: {sum(scores) / len(scores):.1f} / 5 ({len(scores)} คน)")

    print("\n## UT-05 ต้องให้คนตรวจ (ระบบเดาจากคำสำคัญ)\n")
    for rid, row, _ in results:
        source = "ตรวจแล้ว" if rid in reviewed else "เดา"
        verdict = reviewed.get(rid, guess_ut05(answer(row, "UT-05")))
        print(f"- {rid} [{source}: {'ผ่าน' if verdict else 'ไม่ผ่าน'}]: {answer(row, 'UT-05')}")

    for title, prefix in (("ตรงไหนที่สับสน", "Q3"), ("อยากได้อะไรเพิ่ม", "Q4"), ("จะใช้ไหม", "Q5")):
        print(f"\n## {title}\n")
        for rid, row, _ in results:
            text = column(row, prefix)
            if text:
                print(f"- {rid}: {text}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
