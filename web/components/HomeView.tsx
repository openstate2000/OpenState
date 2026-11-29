import { RoundingNote, ShareTable, withShares } from "@/components/shares";
import { AmountTypeNote, Header, SourceBlock, STAGE_LABEL } from "@/components/site";
import { Term } from "@/components/Term";
import type { Glossary, HomeData } from "@/lib/data";
import { formatBaht, formatMillionBaht, formatShare, parseAmount } from "@/lib/format";

export function EmptyView() {
  return (
    <main className="page">
      <Header />
      <p>ยังไม่มีข้อมูลงบประมาณที่ผ่านการตรวจสอบและเผยแพร่</p>
    </main>
  );
}

export function HomeView({ data, glossary }: { data: HomeData; glossary: Glossary }) {
  const { version } = data;
  const total = parseAmount(version.totalAmount);
  const ministries = withShares(data.ministries, total);
  const groups = withShares(data.budgetGroups, total);
  const largest = ministries[0];

  return (
    <main className="page">
      <Header />
        <section aria-labelledby="total-heading" className="hero">
          <p className="eyebrow">{STAGE_LABEL[version.budgetStage]}</p>
          <h1 id="total-heading">
            งบประมาณรายจ่ายประจำ
            <Term id="budget.fiscal_year" glossary={glossary}>
              ปีงบประมาณ
            </Term>{" "}
            พ.ศ. {version.fiscalYear}
          </h1>
          <p className="total-amount">
            {formatMillionBaht(total)}
            <span className="exact">{formatBaht(total)}</span>
          </p>
          <AmountTypeNote glossary={glossary} />

          <ul className="stats" aria-label="ตัวเลขสรุป">
            <li>
              <span className="stat-value">{ministries.length}</span>
              <span className="stat-label">กระทรวงและหน่วยงานเทียบเท่า</span>
            </li>
            <li>
              <span className="stat-value">{version.rowCount.toLocaleString("en-US")}</span>
              <span className="stat-label">รายการงบประมาณที่ตรวจสอบย้อนกลับได้</span>
            </li>
            {largest ? (
              <li>
                <span className="stat-value">{formatShare(largest.share)}</span>
                <span className="stat-label">สัดส่วนของ{largest.name} ซึ่งได้มากที่สุด</span>
              </li>
            ) : null}
          </ul>
        </section>

        <section aria-labelledby="ministry-heading" className="panel">
          <h2 id="ministry-heading">จำแนกตามกระทรวงและหน่วยงานเทียบเท่า</h2>
          <p className="explain">
            เรียงจากมากไปน้อย สัดส่วนคิดจากงบประมาณทั้งประเทศ เลือกชื่อเพื่อดูรายละเอียดลงไปถึงระดับรายการ
          </p>
          <ShareTable rows={ministries} caption="งบประมาณรายกระทรวง" nameHeader="กระทรวง / หน่วยงาน" />
          <RoundingNote rows={ministries} />
        </section>

        <section aria-labelledby="group-heading" className="panel">
          <h2 id="group-heading">
            จำแนกตาม
            <Term id="budget_group" glossary={glossary}>
              กลุ่มงบประมาณ
            </Term>
          </h2>
          <p className="explain">ตามหมวดในพระราชบัญญัติงบประมาณรายจ่าย กดที่ชื่อเพื่ออ่านคำอธิบาย</p>
          <ShareTable
            rows={groups}
            caption="งบประมาณรายกลุ่มงบประมาณ เรียงตามหมวดใน พ.ร.บ."
            nameHeader="กลุ่มงบประมาณ"
            glossary={glossary}
          />
          <RoundingNote rows={groups} />
        </section>

        <SourceBlock version={version} />
    </main>
  );
}
