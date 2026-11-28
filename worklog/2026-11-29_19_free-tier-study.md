# Worklog 19 — ศึกษา hosting แบบ free tier

| รายการ | รายละเอียด |
|---|---|
| วันที่ | 29 พฤศจิกายน 2569 (2026-11-29) |
| ผู้ดำเนินการ | Claude (ตามคำสั่งของผู้ริเริ่มโครงการ) |
| สถานะ | ศึกษาเสร็จ — รอผู้ริเริ่มเลือก ยังไม่ได้สมัครบริการใด |

## 1. เหตุผล

ค่า VPS ยังไม่ได้รับอนุมัติ (worklog 18) ผู้ริเริ่มจึงให้ศึกษาทางเลือกที่ไม่มีค่าใช้จ่าย

## 2. ความต้องการของโครงการ (วัดจริง, worklog 17)

| รายการ | ค่า |
|---|---|
| RAM รวม | ประมาณ 320 MB |
| ฐานข้อมูล | 180–350 MB ต่อปีงบประมาณ |
| จำนวนหน้า ถ้าทำเป็นเว็บ static | ประมาณ 29,950 หน้า (node 29,707 หน้า + หน้ารายการของกิจกรรมที่มีเกิน 50 รายการ) |
| ขนาด HTML ต่อหน้า | 29–121 KB (gzip 7–15 KB); หน้าแรก 98 KB |

## 3. ผลการเปรียบเทียบ

| ทางเลือก | ผล | เหตุผลหลัก |
|---|---|---|
| A. Oracle Always Free (2 OCPU / 12 GB ARM) | เป็นไปได้ แต่เสี่ยง | Oracle เรียกคืน VM ที่ใช้ CPU, network และ memory ต่ำกว่า 20% ติดต่อกัน 7 วัน ซึ่งเว็บนี้เข้าเกณฑ์ |
| **B. Vercel Hobby + Neon Free** | **แนะนำ (ช่วงทดสอบ)** | Neon เก็บได้ 1 GB ไม่ต้องใช้บัตรเครดิต ไม่ pause เมื่อไม่มีผู้ใช้ แต่มีโควตา CPU และ CU-hours รายเดือน |
| C. Supabase Free | ไม่เหมาะ | ขนาด 500 MB และ pause เมื่อไม่มีการใช้งาน 7 วัน |
| D. Static บน GitHub Pages / Cloudflare Pages | ไม่เหมาะ | ประมาณ 1 GB ต่อปี เกินขีดจำกัดขนาดหรือจำนวนไฟล์ |

รายละเอียดและข้อจำกัดอยู่ใน Feasibility ข้อ 7.2.1

## 4. แหล่งข้อมูลที่อ่าน

**หน้าทางการ**
- https://neon.com/pricing
- https://neon.com/docs/introduction/plans.md
- https://vercel.com/pricing
- https://vercel.com/docs/limits/fair-use-guidelines
- https://vercel.com/docs/pricing/regional-pricing
- https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm
- https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits
- https://developers.cloudflare.com/pages/platform/limits

**แหล่งอื่น (ใช้ในเรื่องที่หน้าทางการไม่ได้ระบุ)**
- ข้อจำกัดการใช้งาน non-commercial ของ Vercel Hobby
- การ pause ของ Supabase
- ปัญหา "out of capacity" ของ Oracle

## 5. สิ่งที่ยังไม่ได้ยืนยัน

- Terms of Service ของ Vercel เรื่องการใช้งานเชิงพาณิชย์ และการรับเงินบริจาคตาม Feasibility ข้อ 7.3
- Vercel Hobby เลือก region สิงคโปร์ (`sin1`) ได้หรือไม่ และ Neon มี region AWS Singapore หรือไม่
- Oracle ต้องใช้บัตรเครดิตตอนสมัครหรือไม่

## 6. ถ้าเลือก B ต้องทำอะไร

1. ผู้ริเริ่มสมัครบัญชี Vercel และ Neon เอง (Claude สมัครแทนไม่ได้)
2. ปรับเว็บให้มีแคชและล้างแคชหลัง publish เพื่อไม่ให้เกินโควตา (ทบทวน AD-010)
3. รัน migration ชุดเดิมกับ Neon แล้วนำเข้าข้อมูลจากเครื่องผู้ดูแล
4. ให้หน้า Admin รันบนเครื่องผู้ดูแลเท่านั้น และไม่ deploy ขึ้น Vercel
5. Backup: ใช้ `pg_dump` จากเครื่องผู้ดูแล + ระบบย้อนข้อมูล 6 ชั่วโมงของ Neon

## 7. เอกสารที่แก้ไข

| ไฟล์ | การเปลี่ยนแปลง |
|---|---|
| `docs/Feasibility Study.md` | เพิ่มข้อ 7.2.1 ทางเลือกแบบ free tier |
