# Worklog 09 — จัดทำ System Architecture Document (เอกสารลำดับ 5)

| รายการ | รายละเอียด |
|---|---|
| วันที่ | 30 ตุลาคม 2569 (2026-10-30) |
| ผู้ดำเนินการ | Claude (ตามคำสั่งของผู้ริเริ่มโครงการ) |
| สถานะ | ร่าง v0.1 เสร็จ — รอผู้ริเริ่มทบทวน |

## 1. การตัดสินใจที่ได้รับจากผู้ริเริ่มโครงการ

| หัวข้อ | การตัดสินใจ |
|---|---|
| Data Dictionary & Data Model v0.1 | ผ่านตามที่เสนอ รวมถึง 5 ประเด็นใน worklog 08 ข้อ 3 |
| ภาษาสคริปต์นำเข้า | **Python** (ปิด DM-003) |
| Hosting | **VPS ของโครงการ** — ค่าใช้จ่ายต้องขออนุมัติก่อนเช่า |

## 2. สิ่งที่ทำ

สร้างเอกสาร `docs/System Architecture Document.md` (v0.1) ซึ่งมีเนื้อหาดังนี้

1. การตัดสินใจหลัก AD-001 ถึง AD-008 แยกสถานะ "ยืนยันแล้ว" และ "เสนอ"
2. ภาพรวมระบบ 5 องค์ประกอบ: `web` (Next.js), `importer` (Python CLI), `db` (PostgreSQL), `reverse-proxy` (เสนอ Caddy), `backup` (`pg_dump`)
3. โครงสร้าง repository: `docs/`, `worklog/`, `db/migrations/`, `importer/`, `web/`, `data/raw/`
4. ขั้นตอนนำเข้า 7 ขั้นผ่านคำสั่ง CLI (`register-file` → `set-control-totals` → `import` → `status` → `publish`) แต่ละขั้นผูกกับ FR
5. การอ่านข้อมูลของเว็บผ่าน view ที่กรองเฉพาะรุ่น `PUBLISHED` ด้วย role อ่านอย่างเดียว พร้อมแคชที่ล้างเมื่อ publish
6. รายการหน้าเว็บและ URL ร่าง
7. ความปลอดภัย, การติดตั้งด้วย Docker Compose, backup, monitoring
8. การจับคู่องค์ประกอบกับ Milestone 1–3
9. ประเด็นเปิด OI-001 ถึง OI-008

## 3. ข้อเสนอที่ควรทบทวน (สถานะ "เสนอ" ในเอกสาร)

| ID | ข้อเสนอ | เหตุผลโดยย่อ |
|---|---|---|
| AD-005 | Schema เป็นไฟล์ SQL migration ล้วน | มีสองภาษา จึงควรมีแหล่งความจริงของ schema ที่เดียว |
| AD-006 | เว็บอ่านผ่าน view + role อ่านอย่างเดียว | บังคับ "ไม่แสดงข้อมูลที่ยังไม่เผยแพร่" ที่ระดับฐานข้อมูล |
| AD-008 | PoC ดาวน์โหลดไฟล์ด้วยมือ ส่วนอัตโนมัติทำใน M3 | ลดความซับซ้อน และรอผลตรวจทางกฎหมาย |
| — | Caddy เป็น reverse proxy | ออกใบรับรอง HTTPS อัตโนมัติ ตั้งค่าน้อย |

## 4. เอกสารที่แก้ไข

| ไฟล์ | การเปลี่ยนแปลง |
|---|---|
| `docs/System Architecture Document.md` | **สร้างใหม่** v0.1 |
| `docs/Feasibility Study.md` | ตาราง 5.2: ภาษา, Data Processing และ Deployment ตัดสินใจแล้ว |
| `docs/Software Requirements Specification (SRS).md` | PR-009: บันทึกการเลือก Python และ VPS |
| `docs/Data Dictionary & Data Model.md` | DM-003: ปิดแล้ว |

## 5. ขั้นต่อไป

- [ ] ผู้ริเริ่มทบทวน System Architecture Document
- [ ] จัดทำ Testing & Validation Plan (เอกสารลำดับ 7) ซึ่งเป็นเอกสารสุดท้ายในแผน
- [ ] ก่อนเริ่มเขียนโค้ด: ตัดสินใจ OI-003 (เก็บข้อมูลดิบใน Git), OI-004 (เครื่องมือ migration/DB library), OI-008 (`git init`, License)
