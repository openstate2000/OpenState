# Worklog 23 — ตั้งค่าฐานข้อมูล Neon และนำเข้าข้อมูล

| รายการ | รายละเอียด |
|---|---|
| วันที่ | 29 พฤศจิกายน 2569 (2026-11-29) |
| ผู้ดำเนินการ | Claude (ตามคำสั่งของผู้ริเริ่มโครงการ) |
| สถานะ | ฐานข้อมูล Neon พร้อม — รอ deploy เว็บขึ้น Vercel |

## 1. ข้อมูลเชื่อมต่อ

- ผู้ริเริ่มส่ง connection string ของ `neondb_owner` มาในแชต
- Claude เขียนค่าลง `.env.neon` ซึ่งไม่ถูก commit (อยู่ใน `.gitignore`) โดยไม่แสดงค่า และตัดพารามิเตอร์ `channel_binding` ออก เพราะ dbmate และ node-postgres ไม่รองรับ ส่วน `sslmode=require` ยังคงไว้
- **ข้อเสนอ:** รหัสผ่านของ `neondb_owner` อยู่ในประวัติแชตแล้ว ควรรีเซ็ตใน Neon แล้วแก้ `NEON_OWNER_URL` และ `DATABASE_URL` ใน `.env.neon` ให้ตรง
- รหัสผ่านของ role ที่เว็บและ Admin ใช้สุ่มขึ้นในเครื่อง ไม่เคยแสดงที่ใด

## 2. สิ่งที่ทำ

| ขั้น | ผล |
|---|---|
| project | region `ap-southeast-1` (สิงคโปร์), **PostgreSQL 18.7** (ชื่อ host อยู่ใน `.env.neon` เท่านั้น) |
| `deploy/neon_setup.py` | migration ครบ 5 ไฟล์; สร้าง `openstate_web` (ใน `web_ro`) และ `openstate_admin` (ใน `admin_ro`) แล้วเขียน URL ลง `.env.neon` |
| ลงทะเบียนไฟล์ + ยอดควบคุม | 5 ไฟล์ และยอดควบคุม 41 ค่า |
| `import` | SUCCEEDED: 96,042 แถว, 3,788,000,000,000 บาท, กฎ ERROR ผ่านทุกข้อ, ใช้เวลา 1 นาที 26 วินาทีผ่านอินเทอร์เน็ต |
| `publish 1` | PUBLISHED (`published_by` = "Claude (on instruction of Kunakorn Kongpradit)") |
| `load-glossary` | DRAFT 14, NEEDS_SOURCE 6, APPROVED 0 |
| ล้างแคชเว็บ | แจ้งเตือนว่าล้างไม่ได้ ซึ่งเป็นปกติเพราะยังไม่มี URL ของ Vercel |

## 3. ตรวจผล

| ตรวจ | ผล |
|---|---|
| อ่านผ่าน role `openstate_web` และ pooler (แบบเดียวกับที่เว็บจะใช้) | รุ่นที่เผยแพร่ 1 รุ่น, node 33 / 3,317 / 4,479 / 5,663 / 16,215, ยอดควบคุม 41 ค่า |
| `openstate_web` อ่านตารางจริง | ถูกปฏิเสธ (ถูกต้อง) |
| `openstate_admin` อ่าน `admin.import_run` | ได้ run 1 SUCCEEDED |
| ขนาดฐานข้อมูล | 350 MB จากโควตา 1 GB |
| `deploy/backup-neon.sh` | ได้ไฟล์ขนาด 8.4 MB |

## 4. ปัญหาที่พบและแก้

| ปัญหา | วิธีแก้ |
|---|---|
| Neon เป็น PostgreSQL 18 แต่สคริปต์ backup ใช้ `pg_dump` 17 ซึ่งสำรองเซิร์ฟเวอร์ที่ใหม่กว่าไม่ได้ | เปลี่ยน `deploy/backup-neon.sh` เป็น image `postgres:18` แล้วทดสอบผ่าน; แก้คู่มือให้ระบุรุ่น 18 |

## 5. ขั้นต่อไป

ผู้ริเริ่มทำ Deployment Guide ข้อ 5 ด้วยตัวเอง เพราะต้องล็อกอินและวางค่าลับ

1. `cd web` แล้ว `npx vercel@65.16.0 login` และ `npx vercel@65.16.0 link`
2. `vercel env add` ค่า `WEB_DATABASE_URL`, `REVALIDATE_SECRET`, `PG_POOL_MAX` จาก `.env.neon`
3. `npx vercel@65.16.0 deploy --prod`
4. แจ้ง URL ที่ได้ แล้ว Claude จะตั้ง `OPENSTATE_REVALIDATE_URLS` และตรวจหลังติดตั้ง (ข้อ 6–7)
