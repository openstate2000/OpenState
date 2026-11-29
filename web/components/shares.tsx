import Link from "next/link";

import { Term } from "@/components/Term";
import type { AmountRow, Glossary } from "@/lib/data";
import { formatBaht, formatMillionBaht, formatShare, parseAmount, shareBasisPoints, sumOfShares } from "@/lib/format";

export interface ShareRow extends AmountRow {
  rank: number;
  satang: bigint;
  share: bigint | null;
}

export function withShares(rows: AmountRow[], total: bigint): ShareRow[] {
  return rows.map((row, index) => {
    const satang = parseAmount(row.amount);
    return { ...row, rank: index + 1, satang, share: shareBasisPoints(satang, total) };
  });
}

export function RoundingNote({ rows }: { rows: ShareRow[] }) {
  const sum = sumOfShares(rows.map((r) => r.share));
  if (sum === null || sum === 10000n) {
    return null;
  }
  return (
    <p className="note">
      สัดส่วนที่แสดงรวมกันได้ {formatShare(sum)} ไม่ใช่ 100.00% พอดี เพราะแต่ละค่าปัดเศษเป็นทศนิยม 2 ตำแหน่ง
      (ปัดครึ่งขึ้น) จากจำนวนเงินเต็ม ระบบไม่ปรับตัวเลขให้รวมได้ 100%
    </p>
  );
}

/** Bar length in percent of the largest row, so small rows stay comparable. */
function barWidth(row: ShareRow, largest: bigint): string {
  if (largest === 0n) {
    return "0%";
  }
  const tenths = (row.satang * 1000n) / largest; // 0..1000
  return `${Math.max(Number(tenths) / 10, 0.4)}%`;
}

/**
 * Ranked horizontal bar chart and table in one (FR-002, FR-004). Every bar
 * sits next to its name, amount and share as text, so nothing depends on
 * colour or on matching a legend (NFR-011).
 *
 * Rows that lead to a detail page are clickable anywhere: the single link in
 * the name cell is stretched over the row with CSS, so keyboard and screen
 * reader users still meet one ordinary link per row.
 */
export function ShareTable({
  rows,
  caption,
  nameHeader,
  shareHeader = "สัดส่วน",
  glossary,
}: {
  rows: ShareRow[];
  caption: string;
  nameHeader: string;
  shareHeader?: string;
  glossary?: Glossary;
}) {
  const largest = rows.reduce((max, r) => (r.satang > max ? r.satang : max), 0n);
  return (
    <table className="share-table">
      <caption>
        {caption}
        <span className="exact">ความยาวแท่งเทียบกับรายการที่มากที่สุดในตารางนี้</span>
      </caption>
      <thead>
        <tr>
          <th scope="col" className="rank">ลำดับ</th>
          <th scope="col">{nameHeader}</th>
          <th scope="col" className="num">จำนวนเงิน</th>
          <th scope="col" className="num">{shareHeader}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.code} className={row.href ? "linked" : undefined}>
            <td className="rank">{row.rank}</td>
            <th scope="row">
              {row.href ? (
                <Link href={row.href}>{row.name}</Link>
              ) : row.termId && glossary ? (
                <Term id={row.termId} glossary={glossary}>
                  {row.name}
                </Term>
              ) : (
                row.name
              )}
              <span className="bar" aria-hidden="true">
                <span className="bar-fill" style={{ width: barWidth(row, largest) }} />
              </span>
            </th>
            <td className="num">
              {formatMillionBaht(row.satang)}
              <span className="exact">{formatBaht(row.satang)}</span>
            </td>
            <td className="num share">
              {formatShare(row.share)}
              {row.href ? (
                <span className="row-arrow" aria-hidden="true">
                  ›
                </span>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
