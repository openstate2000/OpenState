import Link from "next/link";

import { Term } from "@/components/Term";
import type { AmountRow, Glossary } from "@/lib/data";
import { formatBaht, formatMillionBaht, formatShare, parseAmount, shareBasisPoints, sumOfShares } from "@/lib/format";

// Segments narrower than this get no number inside the bar; the table
// below lists every segment as text (FR-004, NFR-011).
const MIN_LABELLED_SHARE = 300n; // 3.00%
// On narrow screens only segments from this share up keep their number.
const MIN_LABELLED_SHARE_NARROW = 600n; // 6.00%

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

export function StackedBar({ rows, label }: { rows: ShareRow[]; label: string }) {
  return (
    <div className="stacked-bar" role="img" aria-label={`${label} ดูตัวเลขของแต่ละส่วนในตารางด้านล่าง`}>
      {rows.map((row) => (
        <div
          key={row.code}
          className={`segment tone-${(row.rank - 1) % 6}${row.share !== null && row.share < MIN_LABELLED_SHARE_NARROW ? " minor" : ""}`}
          style={{ flexGrow: Number(row.satang / 100n) }}
          title={`${row.rank}. ${row.name}: ${formatMillionBaht(row.satang)} (${formatShare(row.share)})`}
        >
          {row.share !== null && row.share >= MIN_LABELLED_SHARE ? <span>{row.rank}</span> : null}
        </div>
      ))}
    </div>
  );
}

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
  return (
    <table className="share-table">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">ลำดับ</th>
          <th scope="col">{nameHeader}</th>
          <th scope="col" className="num">จำนวนเงิน</th>
          <th scope="col" className="num">{shareHeader}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.code}>
            <td>
              <span className={`swatch tone-${(row.rank - 1) % 6}`} aria-hidden="true" />
              {row.rank}
            </td>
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
            </th>
            <td className="num">
              {formatMillionBaht(row.satang)}
              <span className="exact">{formatBaht(row.satang)}</span>
            </td>
            <td className="num">{formatShare(row.share)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
