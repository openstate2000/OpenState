# Worklog 16 — ทดสอบที่เหลือของเงื่อนไข C-1

| รายการ | รายละเอียด |
|---|---|
| วันที่ | 28 พฤศจิกายน 2569 (2026-11-28) |
| ผู้ดำเนินการ | Claude (ตามคำสั่งของผู้ริเริ่มโครงการ) |
| สถานะ | เสร็จ — **C-1 ผ่านแล้ว**, Milestone 2 ได้ Go ตาม Feasibility ข้อ 12.1 |

## 1. Test ที่เพิ่ม

| Test | ไฟล์ | วิธีตรวจ | ผล |
|---|---|---|---|
| TC-DATA-010 | `importer/tests/test_real_import.py` | อ่านไฟล์ Excel ตรงด้วย openpyxl (ไม่ผ่านตัวอ่านของ importer) แล้วเทียบคอลัมน์ `*_raw` ทั้ง 6 คอลัมน์ทุกตัวอักษร กับ 500 แถวที่สุ่ม (seed คงที่ 2570) รวมกับทุกแถวที่ค่าเปลี่ยนหลัง normalize (มากกว่า 8,000 แถว) | ผ่าน ไม่มีค่าที่ต่างกัน |
| TC-DATA-011 | `importer/tests/test_real_import.py` | สุ่ม 100 รายการ แล้วไล่ `budget_line` → `dataset_version` → `import_run` → `source_file` ตรวจว่าชี้ไปที่ไฟล์และ SHA-256 ที่ถูกต้อง จากนั้นเปิดแถว `source_row_number` ใน Excel ตรวจรหัส รหัสอ้างอิง จำนวนเงิน และชื่อดิบทุกช่อง | ผ่าน ตรงกันทุกช่อง |
| TC-IMP-114 | `importer/tests/test_pipeline.py` | ให้ฐานข้อมูลตัดการเชื่อมต่อของ importer (`pg_terminate_backend`) หลังเขียน `budget_line` และ `budget_node` แล้ว แต่ก่อน commit | ผ่าน ไม่มี `dataset_version`, `budget_line`, `budget_node` หรือ `validation_result` ค้าง |

## 2. โค้ดที่แก้

`importer/openstate_importer/pipeline.py`: ย้าย `conn.rollback()` ในส่วนจัดการข้อผิดพลาดทั่วไปเข้าไปอยู่ใน `try` เดิม ถ้าการเชื่อมต่อขาด การ rollback จะล้มเหลวด้วย และจะบังข้อผิดพลาดตัวจริง แก้แล้วผู้เรียกจะเห็นข้อผิดพลาดเดิม

## 3. ข้อสังเกต

เมื่อการเชื่อมต่อขาดกลางคัน `import_run` ที่ commit ไว้ตั้งแต่ต้นจะค้างสถานะ `RUNNING` เพราะไม่มีการเชื่อมต่อให้บันทึกผล ข้อมูลไม่เสียหาย แต่ `status` จะแสดงรายการนี้เป็นกำลังรันตลอดไป **เสนอให้ทำใน M2:** ให้ `status` หรือ `import` ถัดไปเปลี่ยน run ที่ค้างนานเป็น `FAILED`

## 4. ผลการทดสอบรวม

| ชุด | ผล |
|---|---|
| `test_rules.py` + `test_pipeline.py` | 55 ผ่าน (16 วินาที) |
| `test_real_import.py` | 9 ผ่าน (5 นาที 34 วินาที) |
| **รวม importer** | **64 ผ่าน, 0 ข้าม** |

## 5. เอกสารที่แก้ไข

| ไฟล์ | การเปลี่ยนแปลง |
|---|---|
| `docs/Feasibility Study.md` | C-1: ผ่านแล้ว; Milestone 2: Go |

## 6. ขั้นต่อไป

- [ ] เริ่ม Milestone 2 (หน้ารายละเอียด/drill-down, glossary, หน้า about-data, responsive, หน้า Admin, ติดตั้ง Production, backup, health check)
- [ ] ก่อนติดตั้ง Production ต้องประเมินค่า VPS และโดเมนให้ผู้ริเริ่มอนุมัติ (C-3)
- [ ] `git init` / GitHub (รอคำสั่ง)
