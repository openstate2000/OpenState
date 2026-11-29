# เปิดรัฐ (OpenState)

เว็บไซต์นำเสนอข้อมูลงบประมาณรายจ่ายประจำปีของประเทศไทยจากแหล่งทางการ ให้อ่านง่ายและตรวจสอบย้อนกลับได้

สถานะ: **Milestone 1 (Proof of Concept) เสร็จแล้ว** (28 พ.ย. 2569) — ยังไม่เปิดให้บริการสาธารณะ

เอกสารโครงการอยู่ใน [`docs/`](docs/) และบันทึกการทำงานอยู่ใน [`worklog/`](worklog/)

## โครงสร้าง

| โฟลเดอร์ | เนื้อหา |
|---|---|
| `db/migrations/` | SQL migration (dbmate) ซึ่งเป็นแหล่งความจริงเดียวของ schema |
| `db/init/` | สคริปต์ที่รันครั้งแรกตอนสร้างฐานข้อมูลใน Docker |
| `importer/` | Python CLI สำหรับนำเข้าและตรวจสอบข้อมูล |
| `web/` | เว็บ Next.js |
| `data/manifest.json` | รายการไฟล์ต้นทาง: URL และ SHA-256 |
| `data/control_totals/` | ยอดควบคุมที่พิมพ์จากเอกสารทางการ ใช้ตรวจไฟล์ที่นำเข้า |
| `data/raw/` | ไฟล์ต้นทาง ไม่ commit เข้า Git ให้ดาวน์โหลดด้วยคำสั่ง `download` |

## สิ่งที่ต้องมี

- Docker Desktop (สำหรับ PostgreSQL 17 และ dbmate)
- Python 3.12
- Node.js 20.9 ขึ้นไป

## ติดตั้งบนเครื่อง

```bash
cp .env.example .env        # แล้วแก้รหัสผ่านใน .env ให้ตรงกันทั้งสองที่
docker compose up -d db
docker compose run --rm migrate up
```

```bash
cd importer
py -3.12 -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"
```

```bash
cd web
npm install
```

## นำเข้าข้อมูลปี 2570

ทุกคำสั่งรันจากโฟลเดอร์ราก และใช้ `importer/.venv/Scripts/openstate-importer` (บน macOS/Linux คือ `importer/.venv/bin/openstate-importer`)

```bash
openstate-importer download                     # ดาวน์โหลดไฟล์ที่ขาดและตรวจ SHA-256
openstate-importer register-file data/raw/SRC-001/SRC-001_budget-act-2570_recurrent-capital.xlsx
openstate-importer register-file data/raw/SRC-003/SRC-003_budget-act-2570.pdf
openstate-importer register-file data/raw/SRC-003/SRC-003_budget-doc1-revenue-expenditure-2570.pdf
openstate-importer set-control-totals data/control_totals/2570_ENACTED_ACT.csv --fiscal-year 2570 --stage ENACTED_ACT --entered-by "<ชื่อผู้บันทึก>"
openstate-importer import data/raw/SRC-001/SRC-001_budget-act-2570_recurrent-capital.xlsx
openstate-importer status
openstate-importer publish <dataset_version_id> --by "<ชื่อผู้อนุมัติ>"
```

การนำเข้าจะสร้างรุ่นข้อมูลสถานะ `STAGED` เว็บจะแสดงข้อมูลเฉพาะหลัง `publish` และฐานข้อมูลจะปฏิเสธการ publish รุ่นที่ไม่ผ่านกฎตรวจสอบระดับ ERROR

## ติดตั้งบน Vercel + Neon (ช่วงทดสอบ)

ดู [docs/Deployment Guide (Vercel + Neon).md](docs/Deployment%20Guide%20(Vercel%20+%20Neon).md)

## เปิดเว็บ

```bash
cd web
npm run dev
```

แล้วเปิด http://localhost:3000

## ทดสอบ

```bash
cd importer
.venv/Scripts/python -m pytest
```

ชุดทดสอบที่ต้องใช้ฐานข้อมูลจะสร้างฐานข้อมูลชั่วคราวแยกจากฐานข้อมูลหลัก ให้ตั้ง `TEST_DATABASE_URL` เป็นผู้ใช้ที่สร้างฐานข้อมูลได้ เช่น `postgresql://openstate:<รหัสผ่าน>@127.0.0.1:5432/postgres` ถ้าไม่ได้ตั้ง ชุดทดสอบนี้จะถูกข้าม

```bash
cd web
npm test
```

ทดสอบ accessibility (axe), การใช้งานด้วยคีย์บอร์ด และความกว้างจอ 375/768/1280 px ด้วย Playwright กับเว็บและฐานข้อมูลบนเครื่อง (ครั้งแรกต้องรัน `npx playwright install chromium` ซึ่งดาวน์โหลดประมาณ 750 MB)

```bash
cd web
npm run test:e2e
```

วัดความเร็ว (LCP บนมือถือจำลองเน็ตช้า) และทดสอบโหลด 20 ผู้ใช้ 60 วินาที

```bash
cd web
node e2e/perf/lcp.mjs https://open-state-tau.vercel.app
node e2e/perf/load.mjs https://open-state-tau.vercel.app 20 60
```

การทดสอบกับผู้ใช้: [docs/Usability Test Kit.md](docs/Usability%20Test%20Kit.md)

## License

[MIT](LICENSE)
