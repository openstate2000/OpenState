# Worklog 20 — เตรียมระบบสำหรับ Vercel + Neon

| รายการ | รายละเอียด |
|---|---|
| วันที่ | 29 พฤศจิกายน 2569 (2026-11-29) |
| ผู้ดำเนินการ | Claude (ตามการตัดสินใจของผู้ริเริ่มโครงการ) |
| สถานะ | โค้ดและคู่มือพร้อมแล้ว — **รอผู้ริเริ่มสมัคร Neon และ Vercel** แล้วทำตามคู่มือ |

## 1. การตัดสินใจ

ผู้ริเริ่มเลือกทางเลือก B: Vercel Hobby + Neon Free สำหรับช่วงทดสอบกับผู้ใช้ (AD-011)

## 2. ผลการตรวจสอบเพิ่ม

| เรื่อง | ผล | แหล่ง |
|---|---|---|
| Vercel Hobby เพื่อการค้า | ข้อตกลงระบุว่าใช้ Hobby ได้เฉพาะ "personal or non-commercial use" แต่ไม่ได้นิยามคำนี้และไม่ได้พูดถึงเงินบริจาค → **ไม่ใส่ลิงก์รับบริจาคระหว่างใช้ Hobby** | https://vercel.com/legal/terms (ข้อ 4) |
| Neon region สิงคโปร์ | มี `aws-ap-southeast-1` และเลือกได้เฉพาะตอนสร้าง project | https://neon.com/docs/introduction/regions |
| Vercel Hobby เลือก region `sin1` | **ยังยืนยันไม่ได้** เปิดหน้าเอกสารไม่ได้ ต้องดูใน dashboard หลัง deploy | https://vercel.com/docs/regions |

## 3. สิ่งที่เปลี่ยน

| ส่วน | การเปลี่ยนแปลง |
|---|---|
| แคชข้อมูล (AD-010 แก้ใหม่) | `web/lib/data.ts` แคชผลการอ่านด้วย `unstable_cache` tag `budget-data` (หมดอายุเองใน 1 ชั่วโมง) โดยค่าในแคชเป็น JSON ล้วน: วันที่เป็น ISO string และ glossary เป็น array |
| `POST /api/revalidate` | ล้างแคช ต้องส่ง `Authorization: Bearer <REVALIDATE_SECRET>` ถ้าไม่ได้ตั้ง secret endpoint จะตอบ 404 |
| importer | `publish` และ `load-glossary` เรียก URL ใน `OPENSTATE_REVALIDATE_URLS` ถ้าเรียกไม่สำเร็จจะแสดงคำเตือนแต่ไม่ล้มเหลว; `OPENSTATE_ENV_FILE` เลือกไฟล์ env ได้ (เช่น `.env.neon`) |
| เว็บ | `PG_POOL_MAX` กำหนดขนาด pool (บน Vercel ใช้ 1); สร้าง `standalone` เฉพาะตอนไม่ได้อยู่บน Vercel; `OPENSTATE_ENV_FILE` ให้หน้า Admin บนเครื่องชี้ไป Neon ได้ |
| `web/vercel.json` | ขอ region `sin1` |
| `deploy/neon_setup.py` | รัน migration บน Neon, สร้าง role `openstate_web`/`openstate_admin` ด้วยรหัสผ่านสุ่ม และเขียน URL ลง `.env.neon` โดยไม่แสดงรหัสผ่าน รันซ้ำได้ |
| `deploy/backup-neon.sh` | `pg_dump` จาก Neon ผ่าน image `postgres:17` |
| เอกสาร | สร้าง `docs/Deployment Guide (Vercel + Neon).md`; Architecture v0.5 (AD-010 แก้, AD-011); Feasibility 7.2.1 (ผลการตัดสินใจ); README |
| `.gitignore` | `.env.neon`, `.vercel/` |

## 4. ผลการทดสอบ

| ทดสอบ | ผล |
|---|---|
| แคชค้างจนกว่าจะล้าง | แก้ฐานข้อมูลตรง ๆ แล้วหน้าเว็บยังแสดงค่าเดิม; รัน `load-glossary` แล้ว revalidate ได้ HTTP 200 และหน้าเว็บอัปเดตทันที |
| secret ผิด | `/api/revalidate` ตอบ 401 |
| `neon_setup.py` (ทดลองกับฐานข้อมูลจำลองบนเครื่อง) | migration ผ่าน, สร้าง/อัปเดต role ได้, รันซ้ำได้, เขียน `.env.neon` ครบ 9 ค่า |
| importer (ชุดเร็ว) | 61 ผ่าน |
| web | 25 ผ่าน; `next build` ผ่านทั้งโหมดปกติ (มี standalone) และโหมด `VERCEL=1` |

## 5. ปัญหาระหว่างทำ

| ปัญหา | ผล / วิธีแก้ |
|---|---|
| การทดลอง `neon_setup.py` กับ PostgreSQL บนเครื่องเปลี่ยนรหัสผ่านของ role `openstate_web` และ `openstate_admin` บนเครื่องด้วย เพราะ role ใช้ร่วมกันทั้ง cluster | ตั้งรหัสผ่านกลับเป็นค่าใน `.env` แล้ว ตรวจแล้วว่า health และ admin login ใช้ได้ บน Neon ไม่มีปัญหานี้เพราะเป็นคนละ cluster |
| Python escape ทำให้ regex ใน `next.config.ts` เสียระหว่างแก้ และ dev server หยุดทำงาน | เขียนไฟล์ใหม่ทั้งไฟล์แล้ว start ใหม่ |
| dbmate ต้องใช้ SSL เป็นค่าเริ่มต้น | ใช้ `sslmode=disable` เฉพาะตอนทดลองบนเครื่อง ส่วน Neon ใช้ `sslmode=require` |

## 6. ขั้นต่อไป (ผู้ริเริ่ม)

1. สมัคร Neon แล้วสร้าง project (PostgreSQL 17, AWS Singapore) และใส่ `NEON_OWNER_URL` ใน `.env.neon` (คู่มือข้อ 2)
2. สมัคร Vercel (Hobby)
3. แจ้ง Claude เพื่อรัน `deploy/neon_setup.py` และนำเข้าข้อมูล หรือทำเองตามคู่มือข้อ 3–4
4. `vercel login` และตั้งค่า env บน Vercel ต้องทำเอง เพราะต้องล็อกอินและวางค่าลับ (คู่มือข้อ 5)
