# DATA DICTIONARY & DATA MODEL
## โครงการเปิดรัฐ (OpenState)
**พจนานุกรมข้อมูลและแบบจำลองข้อมูลงบประมาณ**

| รายการ | รายละเอียด |
|---|---|
| ชื่อโครงการ | เปิดรัฐ (OpenState) |
| ประเภทเอกสาร | Data Dictionary & Data Model |
| เวอร์ชัน | 0.3 (Draft) |
| ผู้จัดทำ | คุณากร กองประดิษฐ (ร่างโดย Claude) |
| วันที่จัดทำ | 29 ตุลาคม 2569 |
| ฐานข้อมูล | PostgreSQL |
| ขอบเขต | MVP — ปีงบประมาณ 2570 จากแหล่ง SRC-001 |
| สถานะ | Draft — รอการทบทวน |

---

## 1. วัตถุประสงค์ (Purpose)

เอกสารนี้กำหนดความหมาย โครงสร้าง และความสัมพันธ์ของข้อมูลที่ OpenState จัดเก็บ โดยอ้างอิงจากฟิลด์จริงของไฟล์ SRC-001 ที่ผ่านการสำรวจและเทียบยอดกับเอกสารทางการแล้ว (Data Source Inventory v0.5, worklog 03 และ 07)

เอกสารนี้ใช้เป็นฐานในการออกแบบฐานข้อมูล สคริปต์นำเข้า กฎตรวจสอบ และ API สำหรับส่วนแสดงผล

**หลักการออกแบบ**

1. **เก็บต้นฉบับไว้เสมอ:** ค่าในไฟล์ต้นทางต้องเก็บไว้แบบไม่แก้ไข ค่าที่ทำความสะอาดแล้วเก็บแยกเป็นอีกคอลัมน์ (NFR-016)
2. **ทุกแถวตรวจสอบย้อนกลับได้:** ทุกรายการต้องชี้ไปยังไฟล์ ชีต และแถวต้นทางได้ (BR-001, NFR-015)
3. **แยกรุ่นข้อมูล:** การนำเข้าแต่ละครั้งสร้างรุ่นข้อมูลใหม่ และต้องผ่านการตรวจสอบก่อนเผยแพร่ (FR-020, FR-024, BR-002)
4. **ความสัมพันธ์มาจากข้อมูลจริงเท่านั้น:** ลำดับชั้นสร้างจากคอลัมน์ในไฟล์ ไม่สร้างความเชื่อมโยงที่ไม่มีในต้นทาง (BR-006)
5. **รองรับหลายปีตั้งแต่ต้น:** ทุกตารางข้อมูลมี `fiscal_year` แต่ MVP ยังไม่เชื่อมรายการข้ามปี

## 2. แหล่งข้อมูลที่ใช้ (Sources in Scope)

| Source ID | ไฟล์ | บทบาทในแบบจำลอง |
|---|---|---|
| SRC-001 | `SRC-001_budget-act-2570_recurrent-capital.xlsx` Sheet `data` | ข้อมูลหลัก: รายการงบประมาณ 96,042 แถว |
| SRC-003 | พ.ร.บ. 2570 และเอกสารงบประมาณฉบับที่ 1 | ยอดควบคุม (Control Totals) สำหรับตรวจสอบตอนนำเข้า |

---

## 3. พจนานุกรมข้อมูลต้นทาง SRC-001 (Source Data Dictionary)

ไฟล์มี 1 แถวต่อ 1 รายการงบประมาณ และไม่มีคีย์ระดับแถว

| # | ฟิลด์ต้นทาง | คำอธิบาย (จาก `Data Dict`) | ชนิด | ค่าที่พบ | ฟิลด์ในแบบจำลอง | การแปลง |
|---|---|---|---|---|---|---|
| 1 | `min` | รหัสกระทรวง แบ่งหน่วยงานตามมาตรา | Text 5 หลัก | 33 รหัส | `ministry_code` | อ่านเป็นข้อความ ห้ามแปลงเป็นตัวเลข (เลข 0 นำหน้าจะหาย) |
| 2 | `min_name` | ชื่อกระทรวง แบ่งหน่วยงานตามมาตรา | Text | 34 ชื่อ | `ministry_name_raw` / `ministry_name` | Normalize ช่องว่าง |
| 3 | `agc` | รหัสกรม แบ่งหน่วยงานตามมาตรา | Text 5 ตัว (ตัวเลข/อักษรพิมพ์ใหญ่) | 3,289 รหัส | `agency_code` | อ่านเป็นข้อความ |
| 4 | `agc_name` | ชื่อกรม แบ่งหน่วยงานตามมาตรา | Text | 3,089 ชื่อ | `agency_name_raw` / `agency_name` | Normalize ช่องว่าง |
| 5 | `group_budget` | กลุ่มงบประมาณ | Text | 7 ค่า | `budget_group_code` | แปลงเป็นรหัสตาม 5.1 |
| 6 | `plan_name` | ชื่อแผนงาน | Text | 63 ค่า | `plan_name_raw` / `plan_name` | Normalize ช่องว่าง |
| 7 | `output_name` | ชื่อผลผลิต/โครงการ | Text | 1,868 ค่า | `output_name_raw` / `output_name` | Normalize ช่องว่าง |
| 8 | `act_name` | ชื่อกิจกรรม | Text | 3,943 ค่า | `activity_name_raw` / `activity_name` | Normalize ช่องว่าง |
| 9 | `objc` | ชื่องบรายจ่าย | Text | 5 ค่า | `expenditure_type_code` | แปลงเป็นรหัสตาม 5.2 |
| 10 | `objc_8_name` | ชื่อหมวดรายจ่ายหลัก (ใน `Data Dict` เขียนว่า `objc_8`) | Text | 7 ค่า | `expense_category_code` | แปลงเป็นรหัสตาม 5.3 |
| 11 | `cap_ncap` | จำแนกรายจ่ายประจำ-ลงทุน | Text | 2 ค่า | `economic_type_code` | แปลงเป็นรหัสตาม 5.4 |
| 12 | `item_name` | รายการ | Text | 26,974 ค่า | `item_name_raw` / `item_name` | Normalize ช่องว่าง |
| 13 | `p_total_bud` | งบประมาณ | Integer (บาท) | 200 ถึง 389,090,000,000 | `amount` | เก็บเป็น `NUMERIC(18,2)` หน่วยบาท |

**ข้อมูลที่ไม่มีในไฟล์และต้องใส่ตอนนำเข้า:** ปีงบประมาณ, สถานะเอกสาร (ร่าง/พ.ร.บ.), รุ่นข้อมูล, ลำดับแถวต้นทาง

### 3.1 ปัญหาคุณภาพข้อมูลที่ทราบ (Known Data Issues)

| ID | ปัญหา | ขนาด | วิธีจัดการ |
|---|---|---|---|
| DQ-001 | รหัสกระทรวง `80000` มี 2 ชื่อ ("ทุนหมุนเวียน", "กองทุนและเงินทุนหมุนเวียน") | 66 แถว | ถือว่าเป็นกระทรวงเดียวกัน (ยืนยันจากเอกสารฉบับที่ 1) ใช้ชื่อแสดงผลตามเอกสารฉบับที่ 1 คือ "ทุนหมุนเวียน" และเก็บชื่อเดิมไว้ทุกแถว |
| DQ-002 | รหัสกรม `80808` **ไม่ได้หมายถึงหน่วยงานเดียว** แต่เป็นรหัสรวมของกองทุน 29 กองทุน ใต้กระทรวง `80000` (ชื่อรูปแบบ "กรม X เพื่อกองทุน Y" เช่น "สำนักงานหลักประกันสุขภาพแห่งชาติ เพื่อกองทุนหลักประกันสุขภาพแห่งชาติ") | 52 แถว, 280,546,668,300 บาท | ใช้ (`agency_code`, `agency_name`) เป็นคีย์ระดับหน่วยงาน (4.2) เพื่อให้แต่ละกองทุนแยกเป็น node ของตัวเอง รหัสอื่นทั้งหมดมีชื่อเดียว จึงไม่กระทบ |
| DQ-003 | ชื่อกรมซ้ำกันข้ามรหัส (ส่วนใหญ่เป็นเทศบาลชื่อเดียวกันคนละจังหวัด) | 153 ชื่อ | ห้ามจัดกลุ่มด้วยชื่ออย่างเดียว ต้องใช้รหัสร่วมด้วยเสมอ |
| DQ-004 | ช่องว่างหัวท้ายและช่องว่างซ้อนในชื่อ | แถวที่ค่าเปลี่ยนหลัง normalize: `item_name` 8,386, `act_name` 1,183, `output_name` 294, `agc_name` 246 | Normalize ตาม 4.3 และเก็บค่าดิบใน `*_raw` |
| DQ-005 | แถวที่ทุกฟิลด์ยกเว้นจำนวนเงินเหมือนกัน (เช่น งบผูกพันข้ามปีของกลาโหม) | 63 แถว (74 แถวหลัง normalize) | เป็นรายการแยกกันจริง ห้าม dedupe และใช้ `source_row_number` เป็นตัวแยก |
| DQ-006 | `objc` กับ `objc_8_name` ไม่สัมพันธ์กันแบบหนึ่งต่อหนึ่ง | — | เก็บเป็นสองมิติอิสระ ห้ามใช้มิติหนึ่งไปอนุมานอีกมิติ |
| DQ-007 | กรมหนึ่งอาจอยู่ในหลายกลุ่มงบประมาณ | 323 กรม | กลุ่มงบประมาณเป็นคุณสมบัติของรายการ ไม่ใช่ระดับในลำดับชั้นองค์กร |
| DQ-008 | ระดับแผนงานลงไปไม่มีรหัส | — | สร้างคีย์จากเส้นทางชื่อ (4.2) |

---

## 4. แบบจำลองข้อมูล (Data Model)

### 4.1 ภาพรวมเชิงแนวคิด (Conceptual Model)

```
source ──< source_file ──< import_run ──1 dataset_version ──< budget_line
                               │                  │
                               └──< validation_result     └──< budget_node (ลำดับชั้นสำหรับ drill-down)

control_total  (ยอดควบคุมจากเอกสารทางการ ใช้ตรวจตอนนำเข้า)
budget_group / expenditure_type / expense_category / economic_type  (ตารางรหัสอ้างอิง)
glossary_term  (คำอธิบายศัพท์ FR-009)
```

- **budget_line** คือข้อเท็จจริงระดับรายการ 1 แถวต่อ 1 แถวต้นทาง และเป็นแหล่งความจริงเดียวของจำนวนเงิน
- **budget_node** คือโครงสร้างลำดับชั้นที่คำนวณจาก budget_line เพื่อให้ส่วนแสดงผลอ่านได้เร็ว เป็นข้อมูลอนุพันธ์ที่สร้างใหม่ได้ทุกเมื่อ

### 4.2 การสร้างคีย์ (Key Strategy)

| ระดับ | คีย์ธรรมชาติ | หมายเหตุ |
|---|---|---|
| กระทรวง | `ministry_code` | จากต้นทาง |
| กรม | (`agency_code`, `agency_name`) | รหัสไม่ซ้ำข้ามกระทรวง (ตรวจแล้ว) แต่รหัส `80808` ใช้ร่วมกันหลายกองทุน (DQ-002) จึงต้องใช้ชื่อร่วมด้วย |
| แผนงาน / ผลผลิต / กิจกรรม | `path_key` | SHA-256 (hex) ของ JSON array `[level_type, …เส้นทาง]` ที่ normalize แล้ว เช่น `["ACTIVITY", agency_code, agency_name, plan_name, output_name, activity_name]` คำนวณด้วย `json_build_array` ของ PostgreSQL (ทุกระดับมี `path_key` รวมกระทรวง `["MINISTRY", ministry_code]` และหน่วยงาน `["AGENCY", agency_code, agency_name]`) การใส่ `level_type` กันคีย์ซ้ำข้ามระดับ และ JSON กันชื่อที่มีตัวคั่นปนอยู่ |
| รายการ | `(dataset_version_id, source_row_number)` | ไม่มีคีย์ธรรมชาติ (DQ-005) |

`path_key` จะคงที่ถ้านำเข้าไฟล์เดิมซ้ำ จึงใช้ทำ URL ของหน้ารายละเอียดได้ แต่ถ้าต้นทางเปลี่ยนชื่อ คีย์จะเปลี่ยนตาม และ MVP ไม่เชื่อมคีย์ข้ามปีหรือข้ามรุ่น

### 4.3 กฎการ Normalize ข้อความ

1. แปลงเป็น Unicode NFC
2. ตัดช่องว่างหัวท้าย
3. ยุบช่องว่างที่ติดกันหลายตัวให้เหลือ 1 ตัว
4. ห้ามแก้การสะกด ห้ามแปลงเลขไทย/อารบิก และห้ามตัดคำ

ค่าที่ normalize แล้วใช้ในการจัดกลุ่มและแสดงผล ส่วนค่า `*_raw` ใช้ตรวจย้อนกลับ

---

## 5. ตารางรหัสอ้างอิง (Reference Tables)

รหัสภาษาอังกฤษตั้งขึ้นโดยโครงการ ไม่ใช่รหัสทางการ ชื่อภาษาไทยต้องตรงกับค่าในไฟล์ต้นทาง

### 5.1 `budget_group` — กลุ่มงบประมาณ (หมวดใน พ.ร.บ.)

| code | name_th (ค่าในไฟล์) | หมวดใน พ.ร.บ. 2570 | ยอด 2570 (บาท) |
|---|---|---|---:|
| `CENTRAL` | งบประมาณรายจ่ายงบกลาง | 2 | 699,924,956,400 |
| `AGENCY` | งบประมาณรายจ่ายของหน่วยรับงบประมาณ | 3 | 1,332,767,053,500 |
| `INTEGRATED` | งบประมาณรายจ่ายบูรณาการ | 4 | 69,795,882,800 |
| `PERSONNEL` | งบประมาณรายจ่ายบุคลากร | 5 | 852,674,331,200 |
| `REVOLVING_FUND` | งบประมาณรายจ่ายสำหรับทุนหมุนเวียน | 6 | 299,329,427,300 |
| `DEBT_SERVICE` | งบประมาณรายจ่ายเพื่อการชำระหนี้ภาครัฐ | 7 | 462,470,308,500 |
| `TREASURY_REIMBURSEMENT` | งบประมาณรายจ่ายเพื่อชดใช้เงินคงคลัง | 8 | 71,038,040,300 |

### 5.2 `expenditure_type` — งบรายจ่าย (`objc`)

| code | name_th |
|---|---|
| `PERSONNEL` | งบบุคลากร |
| `OPERATING` | งบดำเนินงาน |
| `INVESTMENT` | งบลงทุน |
| `SUBSIDY` | งบเงินอุดหนุน |
| `OTHER` | งบรายจ่ายอื่น |

### 5.3 `expense_category` — หมวดรายจ่ายหลัก (`objc_8_name`)

| code | name_th |
|---|---|
| `SALARY_WAGE` | เงินเดือน ค่าจ้างประจำ |
| `PERSONNEL_COST` | ค่าใช้จ่ายงบบุคลากร |
| `COMPENSATION_SUPPLIES` | ค่าตอบแทนใช้สอยและวัสดุ |
| `UTILITIES` | ค่าสาธารณูปโภค |
| `EQUIPMENT_LAND_CONSTRUCTION` | ค่าครุภัณฑ์ ที่ดิน และสิ่งก่อสร้าง |
| `GRANT` | เงินอุดหนุน |
| `OTHER` | รายจ่ายอื่น |

ชื่อหมวดนี้มี 7 ค่าในไฟล์ แม้ฟิลด์จะชื่อ `objc_8`

### 5.4 `economic_type` — รายจ่ายประจำ/ลงทุน (`cap_ncap`)

| code | name_th |
|---|---|
| `RECURRENT` | รายจ่ายประจำ |
| `CAPITAL` | รายจ่ายลงทุน |

ถ้าพบค่าที่ไม่อยู่ในตารางรหัสอ้างอิง การนำเข้าต้องล้มเหลว (VR-006) ห้ามสร้างรหัสใหม่อัตโนมัติ

---

## 6. ตารางข้อมูล (Logical Tables)

ชนิดข้อมูลอิงตาม PostgreSQL คอลัมน์ `created_at` / `updated_at` ไม่ได้ระบุซ้ำทุกตาราง

### 6.1 `source` — แหล่งข้อมูล

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `source_id` | `text` PK | No | เช่น `SRC-001` (ตรงกับ Data Source Inventory) |
| `name_th` | `text` | No | ชื่อชุดข้อมูล |
| `publisher` | `text` | No | หน่วยงานเผยแพร่ |
| `landing_url` | `text` | No | หน้าประกาศ |
| `format` | `text` | No | `xlsx`, `pdf` |

### 6.2 `source_file` — ไฟล์ที่ดาวน์โหลด

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `source_file_id` | `bigint` PK | No | |
| `source_id` | `text` FK → source | No | |
| `fiscal_year` | `smallint` | No | ปี พ.ศ. เช่น `2570` |
| `budget_stage` | `text` | No | `DRAFT_BILL` (ร่าง) หรือ `ENACTED_ACT` (พ.ร.บ.) — BR-004 |
| `original_filename` | `text` | No | ชื่อไฟล์ตามหน้าประกาศ |
| `stored_path` | `text` | No | เช่น `data/raw/SRC-001/…xlsx` |
| `download_url` | `text` | No | ลิงก์ดาวน์โหลด |
| `resolved_url` | `text` | Yes | URL หลัง redirect |
| `size_bytes` | `bigint` | No | |
| `sha256` | `char(64)` UNIQUE | No | ใช้กันนำเข้าซ้ำ (FR-015) |
| `http_etag` | `text` | Yes | |
| `http_last_modified` | `timestamptz` | Yes | |
| `published_at` | `date` | Yes | วันที่เผยแพร่ต้นทาง (FR-011) |
| `downloaded_at` | `timestamptz` | No | |

### 6.3 `import_run` — ประวัติการนำเข้า (FR-014)

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `import_run_id` | `bigint` PK | No | |
| `source_file_id` | `bigint` FK | No | |
| `started_at` | `timestamptz` | No | |
| `finished_at` | `timestamptz` | Yes | |
| `status` | `text` | No | `RUNNING`, `FAILED`, `VALIDATION_FAILED`, `SUCCEEDED` |
| `row_count` | `integer` | Yes | จำนวนแถวที่อ่านได้ |
| `total_amount` | `numeric(18,2)` | Yes | ผลรวมจำนวนเงิน |
| `error_summary` | `text` | Yes | สรุปสาเหตุเมื่อล้มเหลว (ห้ามแสดงต่อสาธารณะ — NFR-003) |
| `importer_version` | `text` | No | เวอร์ชันสคริปต์นำเข้า |

### 6.4 `validation_result` — ผลการตรวจสอบ

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `import_run_id` | `bigint` FK | No | |
| `rule_id` | `text` | No | เช่น `VR-008` |
| `severity` | `text` | No | `ERROR` (ห้ามเผยแพร่) หรือ `WARNING` (เผยแพร่ได้แต่ต้องบันทึก) |
| `passed` | `boolean` | No | |
| `detail` | `jsonb` | Yes | ค่าที่คาดหวัง/ที่พบ, ตัวอย่างแถว |

PK: (`import_run_id`, `rule_id`)

### 6.5 `dataset_version` — รุ่นข้อมูล (FR-024, NFR-017)

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `dataset_version_id` | `bigint` PK | No | |
| `import_run_id` | `bigint` FK UNIQUE | No | 1 การนำเข้าที่สำเร็จ = 1 รุ่น |
| `fiscal_year` | `smallint` | No | |
| `budget_stage` | `text` | No | คัดลอกมาจาก source_file |
| `status` | `text` | No | `STAGED`, `PUBLISHED`, `SUPERSEDED`, `WITHDRAWN` |
| `published_at` | `timestamptz` | Yes | |
| `published_by` | `text` | Yes | ผู้ดูแลที่อนุมัติ |
| `note` | `text` | Yes | |

**ข้อบังคับ:**
- มีรุ่นที่ `PUBLISHED` ได้ไม่เกิน 1 รุ่นต่อ (`fiscal_year`, `budget_stage`) ใช้ partial unique index
- รุ่นจะเป็น `PUBLISHED` ได้เมื่อ import_run เป็น `SUCCEEDED` และไม่มี validation_result ที่เป็น `ERROR` ซึ่งไม่ผ่าน (FR-020)
- การเผยแพร่รุ่นใหม่ต้องเปลี่ยนรุ่นเดิมเป็น `SUPERSEDED` ภายใน transaction เดียว เพื่อไม่ให้ข้อมูลสาธารณะเสียหาย (NFR-004)
- ห้ามลบรุ่นเก่า (SRS 5.4)

### 6.6 `budget_line` — รายการงบประมาณ (Fact Table)

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `budget_line_id` | `bigint` PK | No | |
| `dataset_version_id` | `bigint` FK | No | |
| `fiscal_year` | `smallint` | No | ซ้ำจาก dataset_version เพื่อให้ query ง่าย |
| `source_sheet` | `text` | No | `data` |
| `source_row_number` | `integer` | No | เลขแถวใน Excel (แถวหัวตาราง = 1) |
| `ministry_code` | `text` | No | `min` |
| `ministry_name_raw` | `text` | No | |
| `ministry_name` | `text` | No | normalize แล้ว และรวมชื่อตาม DQ-001 |
| `agency_code` | `text` | No | `agc` |
| `agency_name_raw` | `text` | No | |
| `agency_name` | `text` | No | |
| `budget_group_code` | `text` FK | No | 5.1 |
| `plan_name_raw` / `plan_name` | `text` | No | |
| `output_name_raw` / `output_name` | `text` | No | |
| `activity_name_raw` / `activity_name` | `text` | No | |
| `expenditure_type_code` | `text` FK | No | 5.2 |
| `expense_category_code` | `text` FK | No | 5.3 |
| `economic_type_code` | `text` FK | No | 5.4 |
| `item_name_raw` / `item_name` | `text` | No | |
| `amount` | `numeric(18,2)` | No | หน่วยบาท ต้องมากกว่า 0 |
| `amount_type` | `text` | No | `APPROPRIATION` (วงเงินงบประมาณ) — แยกจากยอดเบิกจ่ายในอนาคต (BR-007) |
| `activity_node_id` | `bigint` FK → budget_node | Yes | node ระดับกิจกรรมของรายการนี้ ใช้ดึงรายการทีละหน้า (NFR-002) ใส่ค่าตอนสร้าง budget_node ใน transaction เดียวกับการนำเข้า |

UNIQUE: (`dataset_version_id`, `source_row_number`)

### 6.7 `budget_node` — ลำดับชั้นสำหรับ Drill-down

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `budget_node_id` | `bigint` PK | No | ตรงกับ `node_id` ใน SRS 5.1 |
| `dataset_version_id` | `bigint` FK | No | |
| `classification_type` | `text` | No | MVP มีค่าเดียวคือ `ORGANIZATION` |
| `parent_node_id` | `bigint` FK → budget_node | Yes | ว่างเมื่อเป็นระดับบนสุด |
| `level` | `smallint` | No | 1–5 ตาม 6.7.1 |
| `level_type` | `text` | No | `MINISTRY`, `AGENCY`, `PLAN`, `OUTPUT`, `ACTIVITY` |
| `source_code` | `text` | Yes | มีเฉพาะ MINISTRY และ AGENCY |
| `path_key` | `char(64)` | No | 4.2 |
| `name` | `text` | No | ชื่อที่ normalize แล้ว |
| `amount` | `numeric(18,2)` | No | ผลรวม `budget_line.amount` ใต้ node นี้ |
| `line_count` | `integer` | No | จำนวนรายการใต้ node นี้ |
| `child_count` | `integer` | No | ใช้แสดง "ไม่มีรายละเอียดเพิ่มเติม" (FR-005) |

UNIQUE: (`dataset_version_id`, `classification_type`, `path_key`)

#### 6.7.1 ลำดับชั้นมุมมองหลัก `ORGANIZATION`

| Level | level_type | ที่มา | จำนวน node (2570) |
|---|---|---|---:|
| 1 | `MINISTRY` | `min` | 33 |
| 2 | `AGENCY` | `agc` + `agc_name` | 3,317 |
| 3 | `PLAN` | + `plan_name` | 4,479 |
| 4 | `OUTPUT` | + `output_name` | 5,663 |
| 5 | `ACTIVITY` | + `act_name` | 16,215 |
| (ใบ) | รายการ | `budget_line` ที่ผูกกับ ACTIVITY | 96,042 |

- รายการ (budget_line) ไม่ได้สร้างเป็น node แต่ดึงด้วย `activity` node ทีละหน้า (NFR-002)
- กลุ่มงบประมาณ งบรายจ่าย หมวดรายจ่าย และประจำ/ลงทุน ใช้เป็นตัวกรองหรือแถบสัดส่วนภายใน node ได้ เพราะเป็นคุณสมบัติของรายการ
- จำนวน node ข้างต้นนับจากชื่อที่ normalize แล้ว และนับหน่วยงานด้วยรหัสคู่ชื่อ จึงต่างจากจำนวนรหัสใน worklog 03 (3,289 รหัส → 3,317 node เพราะ DQ-002)
- กิจกรรมหนึ่งมีรายการได้สูงสุด 1,521 รายการ จึงต้องแบ่งหน้าเมื่อแสดงรายการ

### 6.8 `control_total` — ยอดควบคุมจากเอกสารทางการ

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `control_total_id` | `bigint` PK | No | |
| `fiscal_year` | `smallint` | No | |
| `budget_stage` | `text` | No | |
| `scope_type` | `text` | No | `TOTAL`, `BUDGET_GROUP`, `MINISTRY` |
| `scope_key` | `text` | Yes | เช่น `CENTRAL` หรือ `08000` (ว่างเมื่อเป็น TOTAL) |
| `amount` | `numeric(18,2)` | No | |
| `reference_source_file_id` | `bigint` FK | No | เอกสารทางการที่ใช้อ้างอิง |
| `reference_note` | `text` | No | เช่น "พ.ร.บ. มาตรา 4" หรือ "ฉบับที่ 1 หน้า 9" |
| `entered_by` | `text` | No | ผู้บันทึก |

ยอดควบคุมบันทึกด้วยมือจากเอกสารทางการ ไม่ได้คำนวณจากไฟล์ที่นำเข้า จึงใช้ตรวจไฟล์ได้อย่างเป็นอิสระ สำหรับปี 2570 ต้องบันทึก 1 + 7 + 33 = 41 ค่า

### 6.9 `glossary_term` — คำอธิบายศัพท์ (FR-009)

| คอลัมน์ | ชนิด | Null | คำอธิบาย |
|---|---|---|---|
| `term_id` | `text` PK | No | เช่น `budget_group.CENTRAL` |
| `term_th` | `text` | No | ศัพท์ทางการ |
| `plain_explanation_th` | `text` | No | คำอธิบายภาษาง่าย |
| `reference_url` | `text` | Yes | แหล่งอ้างอิงของคำอธิบาย |

---

### 6.10 คอลัมน์และข้อบังคับที่เพิ่มตอนเขียน migration (Milestone 1)

นอกจาก `budget_line.activity_node_id` ข้างต้น migration ชุดแรกยังเพิ่มรายการต่อไปนี้ (`db/migrations/`)

| ตาราง | สิ่งที่เพิ่ม | เหตุผล |
|---|---|---|
| `budget_group` | `act_chapter` | เรียงกลุ่มงบตามหมวดใน พ.ร.บ. |
| `source_file` | `registered_at` | แยกเวลาลงทะเบียนในระบบออกจาก `downloaded_at` |
| `dataset_version` | `created_at` | เวลาสร้างรุ่น `STAGED` |
| `control_total` | `label_th`, `entered_at` | ชื่อตามเอกสารต้นทางเพื่อให้ตรวจด้วยตาได้ และเวลาบันทึก |
| `dataset_version` | trigger: รุ่นใหม่ต้องเริ่มที่ `STAGED`, เปลี่ยนสถานะได้เฉพาะ STAGED→PUBLISHED→SUPERSEDED หรือ →WITHDRAWN, ห้ามลบ, publish ได้เฉพาะเมื่อ import_run `SUCCEEDED` และไม่มีกฎ ERROR ที่ไม่ผ่าน | FR-020, SRS 5.4 |
| `budget_line`, `budget_node` | trigger: ห้ามลบ และแก้ได้เฉพาะใน transaction ที่สร้างรุ่นนั้น | NFR-016 |
| `control_total` | trigger: ห้ามแก้และห้ามลบ | ยอดควบคุมเป็นหลักฐานที่ใช้ตรวจ |
| schema `web` | view ที่กรองเฉพาะรุ่น `PUBLISHED` และ role `web_ro` | AD-006 |

กฎที่ไม่ได้ตรวจเพราะกฎก่อนหน้าไม่ผ่าน (เช่น VR-008 เมื่อ VR-005 ไม่ผ่าน) บันทึกเป็น `passed = false` พร้อม `detail.skipped_because`

### 6.11 สิ่งที่เพิ่มใน Milestone 2 (migration 0004–0005)

| ตาราง / view | สิ่งที่เพิ่ม | เหตุผล |
|---|---|---|
| `glossary_term` | `reference_note`, `review_status` (`DRAFT`, `NEEDS_SOURCE`, `APPROVED`), `reviewed_by`, `updated_at` และ constraint ว่าคำที่ `APPROVED` ต้องมีผู้ตรวจและ `reference_url` | FR-009: คำอธิบายต้องผ่านคนตรวจก่อนแสดง |
| `web.glossary_term` | แสดงเฉพาะ `APPROVED` | ไม่ให้ร่างหลุดขึ้นเว็บ |
| `web.control_total` | ยอดควบคุมของรุ่นที่เผยแพร่ พร้อมเอกสารอ้างอิง | หน้า about-data (TC-WEB-011) |
| `source` | แถว `SRC-007` (พ.ร.บ.วิธีการงบประมาณ 2561) | แหล่งอ้างอิงของ glossary |
| schema `admin` + role `admin_ro` | view อ่านอย่างเดียว: `source_file`, `import_run` (นับกฎที่ไม่ผ่าน), `validation_result`, `dataset_version`, `glossary_term` | หน้า Admin (SRS 6.4, AD-009) |

เนื้อหา glossary เก็บใน `data/glossary/glossary_th.csv` ใน Git (แหล่งความจริง) แล้วซิงก์ด้วยคำสั่ง `load-glossary` (ปิด DM-005 บางส่วน: ร่างแล้ว รอตรวจ)

## 7. กฎตรวจสอบตอนนำเข้า (Validation Rules)

| ID | กฎ | Severity | SRS |
|---|---|---|---|
| VR-001 | `sha256` ของไฟล์ไม่เคยนำเข้าสำเร็จมาก่อน | ERROR | FR-015 |
| VR-002 | มี Sheet `data` และหัวคอลัมน์ตรงกับ 13 ฟิลด์ตามลำดับในข้อ 3 | ERROR | FR-017 |
| VR-003 | ทุกฟิลด์ไม่ว่าง | ERROR | FR-018 |
| VR-004 | `min` ตรงรูปแบบ `^\d{5}$` และ `agc` ตรงรูปแบบ `^[0-9A-Z]{5}$` | ERROR | FR-018 |
| VR-005 | `p_total_bud` เป็นจำนวนเต็มบวก | ERROR | FR-018 |
| VR-006 | ค่า `group_budget`, `objc`, `objc_8_name`, `cap_ncap` อยู่ในตารางรหัสอ้างอิง | ERROR | FR-018 |
| VR-007 | `agc` หนึ่งรหัสอยู่ใต้ `min` เดียว | ERROR | FR-019 |
| VR-008 | ผลรวมทั้งไฟล์เท่ากับ control_total `TOTAL` | ERROR | FR-019 |
| VR-009 | ผลรวมรายกลุ่มงบประมาณเท่ากับ control_total `BUDGET_GROUP` ทุกกลุ่ม | ERROR | FR-019 |
| VR-010 | ผลรวมรายกระทรวงเท่ากับ control_total `MINISTRY` ทุกกระทรวง | ERROR | FR-019 |
| VR-011 | ต้องมี control_total ของปีและสถานะนั้นครบก่อนนำเข้า | ERROR | FR-019 |
| VR-012 | รหัสเดียวกันมีหลายชื่อ นอกเหนือจากกรณีที่ทราบแล้ว (DQ-001, DQ-002) | WARNING | — |
| VR-013 | จำนวนแถวต่างจากรุ่นที่เผยแพร่อยู่เกิน 10% | WARNING | FR-021 |
| VR-014 | ผลรวมของ node ทุกระดับเท่ากับผลรวมของรายการลูก (ตรวจหลังสร้าง budget_node) | ERROR | FR-019 |

ผลทดลองตรวจกับไฟล์ SRC-001 ปี 2570 ด้วยสคริปต์สำรวจ (29 ต.ค. 2569): VR-002 ถึง VR-010 ผ่านทั้งหมด ส่วน VR-001, VR-011, VR-013 และ VR-014 ต้องมีฐานข้อมูลก่อนจึงจะตรวจได้

---

## 8. การคำนวณที่ส่วนแสดงผลใช้

| ค่า | สูตร | หมายเหตุ |
|---|---|---|
| สัดส่วนของ node | `node.amount / parent.amount × 100` | ใช้ฐานเดียวกันเสมอ ปัดเศษตาม SRS FR-003 |
| สัดส่วนต่อทั้งประเทศ | `node.amount / ยอดรวมรุ่นข้อมูล × 100` | ต้องบอกผู้ใช้ว่าใช้ฐานไหน |
| ยอดตามมิติย่อย | `SUM(budget_line.amount) GROUP BY <มิติ>` ภายใต้ node | เช่น ประจำ/ลงทุนของกรม |

ห้ามรวมยอดข้ามรุ่นข้อมูลหรือข้ามปีงบประมาณ (BR-003, BR-005)

---

## 9. การแมปกับ SRS 5.1

| ฟิลด์ SRS 5.1 | ตำแหน่งในแบบจำลอง |
|---|---|
| `fiscal_year` | `dataset_version.fiscal_year`, `budget_line.fiscal_year` |
| `source_id` | `source_file.source_id` |
| `dataset_version` | `dataset_version.dataset_version_id` |
| `publication_status` | `dataset_version.budget_stage` + `dataset_version.status` |
| `amount` | `budget_line.amount`, `budget_node.amount` |
| `amount_unit` | คงที่เป็นบาท ระบุไว้ในพจนานุกรม (ไม่เก็บเป็นคอลัมน์จนกว่าจะมีแหล่งที่ใช้หน่วยอื่น) |
| `currency` | คงที่เป็น THB (เหตุผลเดียวกัน) |
| `amount_type` | `budget_line.amount_type` |
| `classification_type` | `budget_node.classification_type` |
| `node_id` / `parent_node_id` / `level` | `budget_node.*` |
| `source_code` | `budget_node.source_code` |
| `category_name` | `budget_node.name` |
| `source_reference` | `budget_line` → `dataset_version` → `import_run` → `source_file` (+ `source_row_number`) |
| `published_at` | `source_file.published_at` |
| `imported_at` | `import_run.finished_at` |

## 10. การรองรับหลายปีในอนาคต

- ทุกตารางข้อมูลมี `fiscal_year` และการนำเข้าแต่ละปีเป็นรุ่นแยกกัน จึงเก็บหลายปีพร้อมกันได้โดยไม่ต้องแก้ schema
- **ยังไม่ทราบว่ารหัสกระทรวง/กรมคงที่ข้ามปีหรือไม่** ต้องสำรวจไฟล์ปีอื่นก่อน จึงยังไม่สร้างตารางหน่วยงานกลางที่ใช้ร่วมกันข้ามปี
- การติดตามโครงการผูกพันข้ามปี ต้องหาคีย์ที่เชื่อมรายการระหว่างปีได้ ซึ่งยังไม่มีในข้อมูลปัจจุบัน ข้อมูลผูกพันปรากฏอยู่แค่ในชื่อรายการ (DQ-005)
- เอกสารงบประมาณฉบับที่ 1 มียอดรายกระทรวงปี 2568–2569 ใช้เป็นยอดควบคุมได้เมื่อนำเข้าปีย้อนหลัง

## 11. ประเด็นที่ยังเปิดอยู่ (Open Issues)

| ID | ประเด็น | ผลกระทบ |
|---|---|---|
| DM-001 | ยอดประจำ/ลงทุนยังไม่ได้เทียบกับเอกสารทางการ — ยอดจากข้อมูลรุ่นที่ 1: รายจ่ายประจำ 3,001,803,943,300 บาท (79.25%), รายจ่ายลงทุน 786,196,056,700 บาท (20.75%); เอกสารงบประมาณฉบับที่ 1 ไม่มีตารางนี้ (ตรวจ 29 พ.ย. 2569) ต้องใช้เอกสารอื่น เช่น งบประมาณโดยสังเขป | ยังไม่มี control_total ของมิตินี้ |
| DM-002 | ~~ชื่อของ `agc` 80808~~ — ตรวจแล้ว เป็นรหัสรวมของ 29 กองทุน (DQ-002) | ปิดแล้ว |
| DM-006 | ชื่อแสดงผลของกองทุนใต้ 80808 ยาว (รูปแบบ "กรม X เพื่อกองทุน Y") อาจต้องมีชื่อย่อ | UX หน้า drill-down |
| DM-003 | ~~ภาษาของสคริปต์นำเข้า~~ — เลือก Python แล้ว (30 ต.ค. 2569) | ปิดแล้ว |
| DM-004 | ความคงที่ของรหัสหน่วยงานข้ามปี | การรองรับหลายปี |
| DM-005 | เนื้อหาคำอธิบายศัพท์ (glossary) ยังไม่ได้จัดทำ | FR-009 |

---

**Document Status:** Draft — รอการทบทวนจากผู้ริเริ่มโครงการ
