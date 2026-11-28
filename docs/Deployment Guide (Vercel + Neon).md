# DEPLOYMENT GUIDE — Vercel + Neon
## โครงการเปิดรัฐ (OpenState)

| รายการ | รายละเอียด |
|---|---|
| ประเภทเอกสาร | คู่มือติดตั้ง |
| เวอร์ชัน | 0.1 (Draft) |
| วันที่จัดทำ | 29 พฤศจิกายน 2569 |
| ใช้กับ | ช่วงทดสอบกับผู้ใช้ (Feasibility ข้อ 7.2.1 ทางเลือก B) ไม่มีค่าใช้จ่าย |

---

## 1. ภาพรวม

| ส่วน | อยู่ที่ไหน | หมายเหตุ |
|---|---|---|
| เว็บสาธารณะ | Vercel (Hobby, ฟรี) | โฟลเดอร์ `web/` ได้ URL `https://<ชื่อ>.vercel.app` เพราะยังไม่ได้อนุมัติค่าโดเมน |
| ฐานข้อมูล | Neon (Free) | PostgreSQL 18 (project จริงสร้างเป็นรุ่น 18 ส่วนบนเครื่องใช้ 17 และ migration ใช้ได้ทั้งสองรุ่น), region AWS Singapore, 1 GB |
| importer | เครื่องผู้ดูแล | เชื่อมต่อ Neon ผ่าน `.env.neon` |
| หน้า Admin | เครื่องผู้ดูแลเท่านั้น | ไม่ deploy ขึ้น Vercel (บน Vercel `/admin` ตอบ 404) |
| Backup | เครื่องผู้ดูแล | `deploy/backup-neon.sh` + ย้อนข้อมูลได้ 6 ชั่วโมงใน Neon |

ข้อมูลลับทั้งหมดเก็บใน `.env.neon` ที่ราก repo ซึ่งอยู่ใน `.gitignore` **ห้าม commit และห้ามส่งในแชต**

## 2. สิ่งที่ผู้ดูแลต้องทำเอง

Claude สมัครบัญชีและใส่รหัสผ่านแทนไม่ได้ ผู้ดูแลต้องทำขั้นต่อไปนี้เอง

1. สมัคร **Neon** (Free) ที่ https://neon.com
2. สร้าง project ชื่อ `openstate` เลือก PostgreSQL รุ่นที่ Neon เสนอ (project จริงเป็นรุ่น 18) และ region **AWS Asia Pacific (Singapore)** ซึ่งเปลี่ยนภายหลังไม่ได้
3. เปิด Connection details แล้วปิด "Connection pooling" เพื่อให้ได้ URL ตรง (ไม่มี `-pooler`) และคัดลอก connection string ของ owner role ที่ลงท้ายด้วย `sslmode=require`
4. สร้างไฟล์ `.env.neon` ที่ราก repo แล้วใส่บรรทัดเดียวนี้

   ```
   NEON_OWNER_URL=postgresql://<owner>:<password>@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

5. สมัคร **Vercel** (Hobby) ที่ https://vercel.com

## 3. เตรียมฐานข้อมูล Neon

รันจากรากของ repo ด้วย Git Bash และต้องเปิด Docker Desktop ไว้

```bash
importer/.venv/Scripts/python deploy/neon_setup.py
```

สคริปต์ทำงานดังนี้
- รัน migration ทั้งหมดด้วย dbmate
- สร้าง role `openstate_web` (อ่านอย่างเดียวผ่าน `web_ro`) และ `openstate_admin` (อ่านอย่างเดียวผ่าน `admin_ro`) ด้วยรหัสผ่านสุ่ม
- เขียน `DATABASE_URL`, `WEB_DATABASE_URL` (ผ่าน pooler), `ADMIN_DATABASE_URL`, `REVALIDATE_SECRET` และ `PG_POOL_MAX=1` ลง `.env.neon` โดยไม่แสดงรหัสผ่าน

รันซ้ำได้เสมอ สคริปต์จะใช้รหัสผ่านเดิมและรันเฉพาะ migration ใหม่

## 4. นำเข้าข้อมูลขึ้น Neon

ใช้คำสั่งชุดเดียวกับ README แต่ใส่ `OPENSTATE_ENV_FILE=.env.neon` นำหน้า

```bash
export OPENSTATE_ENV_FILE=.env.neon
C=importer/.venv/Scripts/openstate-importer
$C download --verify-only
$C register-file data/raw/SRC-001/SRC-001_budget-act-2570_recurrent-capital.xlsx
$C register-file data/raw/SRC-003/SRC-003_budget-act-2570.pdf
$C register-file data/raw/SRC-003/SRC-003_budget-doc1-revenue-expenditure-2570.pdf
$C register-file data/raw/SRC-007/SRC-007_budget-procedures-act-2561-th.pdf
$C register-file data/raw/SRC-007/SRC-007_budget-procedures-act-2561-en.pdf
$C set-control-totals data/control_totals/2570_ENACTED_ACT.csv --fiscal-year 2570 --stage ENACTED_ACT --entered-by "<ชื่อผู้บันทึก>"
$C import data/raw/SRC-001/SRC-001_budget-act-2570_recurrent-capital.xlsx
$C status
$C publish <dataset_version_id> --by "<ชื่อผู้อนุมัติ>"
$C load-glossary data/glossary/glossary_th.csv
```

ตอนนี้ `publish` จะแจ้งว่าล้างแคชเว็บไม่ได้ เพราะยังไม่มี URL ของ Vercel ข้อความนี้ปกติ (ข้อ 6 จะแก้)

## 5. Deploy เว็บขึ้น Vercel

ใช้ Vercel CLI รุ่น 65.16.0 โดยไม่ต้องติดตั้งลงเครื่อง และยังไม่ต้องมี GitHub

```bash
cd web
npx vercel@65.16.0 login
npx vercel@65.16.0 link
```

ตอน `link` ให้ตั้งชื่อ project (เช่น `openstate`) และยืนยันว่าโฟลเดอร์ปัจจุบัน (`web`) คือ root ของ project

ตั้งค่า environment ของ Production โดย CLI จะถามค่าทีละตัว ให้วางค่าจาก `.env.neon` ลงในหน้าต่าง terminal เอง

```bash
npx vercel@65.16.0 env add WEB_DATABASE_URL production
npx vercel@65.16.0 env add REVALIDATE_SECRET production
npx vercel@65.16.0 env add PG_POOL_MAX production
```

**ห้ามตั้ง `ADMIN_MODE` และ `ADMIN_DATABASE_URL` บน Vercel**

จากนั้น deploy

```bash
npx vercel@65.16.0 deploy --prod
```

`web/vercel.json` ขอให้ Function รันที่ `sin1` (สิงคโปร์) **ยังไม่ได้ยืนยันว่า Hobby ใช้ค่านี้ได้** หลัง deploy ให้เปิด Project → Settings → Functions เพื่อดู region ถ้าเป็น `iad1` (สหรัฐฯ) เว็บยังใช้งานได้ แต่จะช้าลงเพราะฐานข้อมูลอยู่สิงคโปร์

### 5.1 วิธีที่ใช้จริง (29 พ.ย. 2569): เชื่อม GitHub ผ่าน dashboard

ติดตั้งจริงด้วยการ import repository `openstate2000/OpenState` ใน dashboard ของ Vercel (project `open-state`, Root Directory = `web`) แทนการใช้ CLI ทุกครั้งที่ push ขึ้น `main` Vercel จะ deploy ใหม่เอง

การตั้งตัวแปร: Settings → Environments → Production → Environment Variables → **Add Environment Variable** แล้วเพิ่ม 3 ตัวตามข้อ 5 ทีละตัว จากนั้น **Redeploy** เพราะค่าที่เพิ่มใหม่จะมีผลหลัง deploy ใหม่เท่านั้น

**ห้ามใช้ปุ่ม "Import .env" กับไฟล์ `.env.neon`** เพราะจะอัปโหลดรหัสผ่านเจ้าของฐานข้อมูลและรหัสผ่านของ Admin ขึ้น Vercel ไปด้วย

ผลจริง: Function รันที่ `sin1` (สิงคโปร์) ตามที่ `vercel.json` กำหนด ซึ่งยืนยันว่า Hobby ใช้ region นี้ได้

## 6. เชื่อมการล้างแคชหลัง publish

แก้ `.env.neon` ให้ชี้ URL จริง

```
OPENSTATE_REVALIDATE_URLS=https://<ชื่อ>.vercel.app/api/revalidate
```

ทดสอบด้วย `$C load-glossary data/glossary/glossary_th.csv` ซึ่งควรแสดง `web cache refreshed: ... (HTTP 200)`

ถ้าล้างแคชไม่สำเร็จ หน้าเว็บจะอัปเดตเองภายใน 1 ชั่วโมง

## 7. ตรวจหลังติดตั้ง

| ตรวจ | วิธี | ผลที่ควรได้ |
|---|---|---|
| เว็บทำงาน | เปิด `https://<ชื่อ>.vercel.app/` | ยอดรวม 3,788,000 ล้านบาท |
| health | `/api/health` | `{"status":"ok","publishedVersions":1}` |
| Admin ไม่หลุด | `/admin` | 404 |
| revalidate ต้องใช้ secret | `curl -X POST https://<ชื่อ>.vercel.app/api/revalidate` | 401 |
| HTTPS | เปิดด้วย `http://` | Vercel redirect ไป `https://` เอง |

## 8. หน้า Admin บนเครื่องผู้ดูแล

```bash
OPENSTATE_ENV_FILE=.env.neon npm --prefix web run dev:admin
```

แล้วเปิด http://127.0.0.1:3001/admin

## 9. Backup

```bash
sh deploy/backup-neon.sh
```

ไฟล์จะอยู่ที่ `backups/` (ไม่ commit) ควรทำหลังทุก publish และอย่างน้อยสัปดาห์ละครั้ง ส่วน Neon ย้อนข้อมูลได้เองเพียง 6 ชั่วโมง

ตรวจไฟล์ backup ด้วยการกู้คืนลงฐานข้อมูลบนเครื่อง (`deploy/restore-check.sh` ใช้กับ Docker Compose บนเครื่องได้)

## 10. ข้อจำกัดของ free tier ที่ต้องเฝ้าดู

| บริการ | โควตาต่อเดือน | ถ้าเกิน | วิธีลดการใช้ |
|---|---|---|---|
| Neon | 100 CU-hours, egress 5 GB, 1 GB | compute หยุดจนถึงรอบถัดไป | แคชข้อมูลทำให้ฐานข้อมูลถูกอ่านเฉพาะหลัง publish หรือทุก 1 ชั่วโมง |
| Vercel Hobby | Active CPU 4 ชั่วโมง, 1 ล้าน invocation, ส่งข้อมูล 100 GB | ฟีเจอร์หยุดจนครบ 30 วัน ซื้อเพิ่มไม่ได้ | แคชข้อมูลลดเวลาต่อหน้า |

- ดูการใช้งานได้ที่ Neon → Usage และ Vercel → Usage
- **ห้ามใส่ลิงก์รับบริจาคหรือโฆษณาบน Vercel Hobby:** ข้อตกลงของ Vercel ให้ใช้ Hobby เฉพาะ "personal or non-commercial use" และไม่ได้ระบุเรื่องเงินบริจาค ถ้าจะรับบริจาค ให้ย้ายไปแผนเสียเงินหรือ VPS ก่อน
- Neon หยุด compute หลังว่าง 5 นาที คำขอแรกที่แคชหมดอายุจึงช้ากว่าปกติ

## 11. ย้อนกลับหรือเลิกใช้

- ปิดเว็บ: Vercel → Project → Settings → Delete หรือ Pause
- ฐานข้อมูล: ทำ backup (ข้อ 9) ก่อนลบ project ใน Neon
- ย้ายไป VPS ภายหลัง: ใช้ `docker-compose.prod.yml` ตามเดิม (System Architecture 7.2) แล้วกู้คืนจาก backup หรือนำเข้าใหม่จาก `data/raw/`
