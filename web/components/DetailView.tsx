import Link from "next/link";

import { RoundingNote, ShareTable, StackedBar, withShares } from "@/components/shares";
import { AmountTypeNote, Header, SourceBlock } from "@/components/site";
import type { BudgetNode, Glossary, LevelType, NodePage } from "@/lib/data";
import { nodeHref } from "@/lib/data";
import { formatBaht, formatMillionBaht, formatShare, parseAmount, shareBasisPoints } from "@/lib/format";

export const LEVEL_LABEL: Record<LevelType, string> = {
  MINISTRY: "กระทรวง",
  AGENCY: "หน่วยงาน",
  PLAN: "แผนงาน",
  OUTPUT: "ผลผลิต / โครงการ",
  ACTIVITY: "กิจกรรม",
};

const CHILD_LABEL: Record<LevelType, string> = {
  MINISTRY: "หน่วยงาน",
  AGENCY: "แผนงาน",
  PLAN: "ผลผลิต / โครงการ",
  OUTPUT: "กิจกรรม",
  ACTIVITY: "รายการ",
};

function Breadcrumb({ page }: { page: NodePage }) {
  const year = page.version.fiscalYear;
  return (
    <nav aria-label="ตำแหน่งปัจจุบัน" className="breadcrumb">
      <ol>
        <li>
          <Link href="/">งบประมาณ พ.ศ. {year}</Link>
        </li>
        {page.ancestors.map((a) => (
          <li key={a.id}>
            <Link href={nodeHref(year, a.pathKey)}>{a.name}</Link>
          </li>
        ))}
        <li aria-current="page">{page.node.name}</li>
      </ol>
    </nav>
  );
}

function ShareFacts({ node, parent, total }: { node: BudgetNode; parent: BudgetNode | undefined; total: bigint }) {
  const amount = parseAmount(node.amount);
  return (
    <dl className="facts">
      {parent ? (
        <>
          <dt>สัดส่วนใน{LEVEL_LABEL[parent.levelType]} {parent.name}</dt>
          <dd>{formatShare(shareBasisPoints(amount, parseAmount(parent.amount)))}</dd>
        </>
      ) : null}
      <dt>สัดส่วนในงบประมาณทั้งประเทศ</dt>
      <dd>{formatShare(shareBasisPoints(amount, total))}</dd>
      <dt>จำนวนรายการงบประมาณ</dt>
      <dd>{node.lineCount.toLocaleString("en-US")} รายการ</dd>
    </dl>
  );
}

function ItemTable({ page }: { page: NodePage }) {
  const { node, items, nextCursor, itemsAfter, version } = page;
  const href = nodeHref(version.fiscalYear, node.pathKey);
  const activityTotal = parseAmount(node.amount);
  return (
    <section aria-labelledby="items-heading">
      <h2 id="items-heading">รายการงบประมาณ</h2>
      <p className="explain">
        ทั้งหมด {node.lineCount.toLocaleString("en-US")} รายการ แสดงทีละไม่เกิน 50 รายการ ตามลำดับแถวในไฟล์ต้นทาง
        ใช้ "แถวในไฟล์" เพื่อเปิดตรวจกับไฟล์ Excel ของสำนักงบประมาณได้
      </p>
      <div className="table-scroll">
        <table className="share-table items">
          <caption>รายการในกิจกรรม {node.name}</caption>
          <thead>
            <tr>
              <th scope="col">แถวในไฟล์</th>
              <th scope="col">รายการ</th>
              <th scope="col" className="num">จำนวนเงิน</th>
              <th scope="col" className="num">สัดส่วนในกิจกรรม</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const amount = parseAmount(item.amount);
              return (
                <tr key={item.sourceRowNumber}>
                  <td>{item.sourceRowNumber}</td>
                  <th scope="row">
                    {item.name}
                    <span className="exact">
                      {item.expenditureType} · {item.expenseCategory} · {item.economicType} · {item.budgetGroup}
                    </span>
                  </th>
                  <td className="num">{formatBaht(amount)}</td>
                  <td className="num">{formatShare(shareBasisPoints(amount, activityTotal))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <nav aria-label="หน้ารายการ" className="pager">
        {itemsAfter !== null ? <Link href={href}>« หน้าแรกของรายการ</Link> : null}
        {nextCursor !== null ? <Link href={`${href}?after=${nextCursor}`}>รายการถัดไป »</Link> : null}
      </nav>
    </section>
  );
}

export function DetailView({ page, glossary }: { page: NodePage; glossary: Glossary }) {
  const { node, version } = page;
  const total = parseAmount(version.totalAmount);
  const amount = parseAmount(node.amount);
  const parent = page.ancestors[page.ancestors.length - 1];
  const children = withShares(page.children, amount);
  const childLabel = CHILD_LABEL[node.levelType];

  return (
    <main className="page">
      <Header />
      <Breadcrumb page={page} />

      <section aria-labelledby="node-heading" className="total">
        <p className="level">
          {LEVEL_LABEL[node.levelType]}
          {node.sourceCode ? ` · รหัส ${node.sourceCode}` : ""} · ปีงบประมาณ พ.ศ. {version.fiscalYear}
        </p>
        <h1 id="node-heading">{node.name}</h1>
        <p className="total-amount">
          {formatMillionBaht(amount)}
          <span className="exact">{formatBaht(amount)}</span>
        </p>
        <ShareFacts node={node} parent={parent} total={total} />
        <AmountTypeNote glossary={glossary} />
      </section>

      {children.length > 0 ? (
        <section aria-labelledby="children-heading">
          <h2 id="children-heading">จำแนกตาม{childLabel}</h2>
          <p className="explain">
            {children.length.toLocaleString("en-US")} {childLabel} สัดส่วนคิดจากยอดของ{LEVEL_LABEL[node.levelType]}นี้
          </p>
          <StackedBar rows={children} label={`แผนภูมิแท่งสัดส่วนงบประมาณราย${childLabel}`} />
          <ShareTable
            rows={children}
            caption={`งบประมาณราย${childLabel} เรียงจากมากไปน้อย`}
            nameHeader={childLabel}
            shareHeader={`สัดส่วนใน${LEVEL_LABEL[node.levelType]}`}
          />
          <RoundingNote rows={children} />
        </section>
      ) : null}

      {node.levelType === "ACTIVITY" ? <ItemTable page={page} /> : null}

      {children.length === 0 && node.levelType !== "ACTIVITY" ? (
        <p className="note">ไม่มีรายละเอียดเพิ่มเติมที่ตรวจสอบได้ในข้อมูลต้นทาง</p>
      ) : null}

      <SourceBlock version={version} />
    </main>
  );
}
