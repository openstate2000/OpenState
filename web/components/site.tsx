import Link from "next/link";

import { Term } from "@/components/Term";
import type { Glossary, PublishedVersion } from "@/lib/data";
import { formatThaiDate } from "@/lib/format";

export const STAGE_LABEL = {
  ENACTED_ACT: "ตามพระราชบัญญัติงบประมาณรายจ่าย",
  DRAFT_BILL: "ตามร่างพระราชบัญญัติงบประมาณรายจ่าย",
} as const;

export function Header() {
  return (
    <header className="site-header">
      <div className="brand-block">
        <p className="brand">
          <Link href="/">
            <span className="brand-mark" aria-hidden="true">฿</span>
            เปิดรัฐ <span lang="en">OpenState</span>
          </Link>
        </p>
        <p className="tagline">ข้อมูลงบประมาณแผ่นดินจากแหล่งทางการ อ่านง่าย ตรวจสอบได้</p>
      </div>
      <nav aria-label="เมนูหลัก" className="site-nav">
        <Link href="/">ภาพรวม</Link>
        <Link href="/about-data">ข้อมูลและวิธีการ</Link>
        <Link href="/glossary">คำอธิบายศัพท์</Link>
      </nav>
    </header>
  );
}

export function AmountTypeNote({ glossary }: { glossary: Glossary }) {
  return (
    <p className="amount-type">
      ตัวเลขนี้คือ
      <strong>
        <Term id="budget.appropriation" glossary={glossary}>
          วงเงินงบประมาณ
        </Term>
        ที่ได้รับอนุมัติ
      </strong>{" "}
      ไม่ใช่เงินที่เบิกจ่ายหรือใช้ไปแล้วจริง
    </p>
  );
}

export function UnavailableView() {
  return (
    <main className="page">
      <Header />
      <h1>ขออภัย ระบบขัดข้องชั่วคราว</h1>
      <p>ไม่สามารถแสดงข้อมูลได้ในขณะนี้ กรุณาลองใหม่อีกครั้งภายหลัง</p>
    </main>
  );
}

/** Source and dates for the published version (FR-010, FR-011). */
export function SourceBlock({ version }: { version: PublishedVersion }) {
  return (
    <section aria-labelledby="source-heading" className="source panel">
      <h2 id="source-heading">แหล่งข้อมูล</h2>
      <dl>
        <dt>หน่วยงานที่เผยแพร่</dt>
        <dd>{version.sourcePublisher}</dd>
        <dt>ชุดข้อมูล</dt>
        <dd>
          <a href={version.sourceLandingUrl} rel="noopener noreferrer">
            {version.sourceNameTh}
          </a>
        </dd>
        <dt>ไฟล์ต้นทาง</dt>
        <dd>
          <a href={version.sourceDownloadUrl} rel="noopener noreferrer">
            {version.sourceOriginalFilename}
          </a>
          <span className="exact">SHA-256: {version.sourceSha256}</span>
        </dd>
        <dt>วันที่เผยแพร่ต้นทาง</dt>
        <dd>
          {version.sourcePublishedAt
            ? formatThaiDate(new Date(`${version.sourcePublishedAt}T00:00:00+07:00`))
            : "ไม่ทราบ"}
        </dd>
        <dt>วันที่นำเข้าระบบ</dt>
        <dd>{formatThaiDate(new Date(version.importedAt), true)}</dd>
        <dt>รุ่นข้อมูล</dt>
        <dd>
          รุ่นที่ {version.datasetVersionId} ({version.rowCount.toLocaleString("en-US")} รายการ)
          เผยแพร่ในระบบเมื่อ {formatThaiDate(new Date(version.publishedAt), true)}
        </dd>
      </dl>
      <p className="note">
        ก่อนเผยแพร่ ระบบตรวจแล้วว่ายอดรวม ยอดรายกลุ่มงบประมาณ และยอดรายกระทรวงของข้อมูลรุ่นนี้
        ตรงกับยอดในเอกสารทางการของสำนักงบประมาณทุกค่า <Link href="/about-data">อ่านวิธีการ</Link>
      </p>
    </section>
  );
}
