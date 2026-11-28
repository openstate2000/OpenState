import { RoundingNote, ShareTable, StackedBar, withShares } from "@/components/shares";
import { AmountTypeNote, Header, SourceBlock, STAGE_LABEL } from "@/components/site";
import { Term } from "@/components/Term";
import type { Glossary, HomeData } from "@/lib/data";
import { formatBaht, formatMillionBaht, parseAmount } from "@/lib/format";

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

  return (
    <main className="page">
      <Header />

      <section aria-labelledby="total-heading" className="total">
        <h1 id="total-heading">
          งบประมาณรายจ่ายประจำ
          <Term id="budget.fiscal_year" glossary={glossary}>
            ปีงบประมาณ
          </Term>{" "}
          พ.ศ. {version.fiscalYear}
        </h1>
        <p className="stage">{STAGE_LABEL[version.budgetStage]}</p>
        <p className="total-amount">
          {formatMillionBaht(total)}
          <span className="exact">{formatBaht(total)}</span>
        </p>
        <AmountTypeNote glossary={glossary} />
      </section>

      <section aria-labelledby="ministry-heading">
        <h2 id="ministry-heading">จำแนกตามกระทรวงและหน่วยงานเทียบเท่า</h2>
        <p className="explain">
          แบ่งตามกระทรวงหรือกลุ่มหน่วยงานที่ได้รับงบประมาณ ตามรหัสกระทรวงในข้อมูลของสำนักงบประมาณ ({ministries.length}{" "}
          กลุ่ม) สัดส่วนคิดจากงบประมาณทั้งประเทศ เลือกชื่อเพื่อดูรายละเอียดลงไปถึงระดับรายการ
        </p>
        <StackedBar rows={ministries} label="แผนภูมิแท่งสัดส่วนงบประมาณรายกระทรวง" />
        <ShareTable rows={ministries} caption="งบประมาณรายกระทรวง เรียงจากมากไปน้อย" nameHeader="กระทรวง / หน่วยงาน" />
        <RoundingNote rows={ministries} />
      </section>

      <section aria-labelledby="group-heading">
        <h2 id="group-heading">
          จำแนกตาม
          <Term id="budget_group" glossary={glossary}>
            กลุ่มงบประมาณ
          </Term>
        </h2>
        <p className="explain">กลุ่มงบประมาณตามหมวดในพระราชบัญญัติงบประมาณรายจ่าย</p>
        <StackedBar rows={groups} label="แผนภูมิแท่งสัดส่วนงบประมาณรายกลุ่มงบประมาณ" />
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
