// Number formatting and shares (SRS FR-003).
// Amounts arrive from PostgreSQL NUMERIC(18,2) as strings and are handled as
// BigInt satang so no floating-point rounding happens before display.

export type Satang = bigint;

export function parseAmount(value: string): Satang {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) {
    throw new Error(`invalid amount: ${value}`);
  }
  const fraction = (match[2] ?? "").padEnd(2, "0");
  return BigInt(match[1]) * 100n + BigInt(fraction);
}

/** Integer division rounding half up; both arguments must be non-negative. */
function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/**
 * Share of `part` in `total` in hundredths of a percent, rounded half up
 * from the exact amounts. Returns null when the total is zero, because a
 * share cannot be computed (FR-003).
 */
export function shareBasisPoints(part: Satang, total: Satang): bigint | null {
  if (total === 0n) {
    return null;
  }
  return divideHalfUp(part * 10000n, total);
}

export const SHARE_UNAVAILABLE = "ไม่สามารถคำนวณสัดส่วนได้";

export function formatShare(basisPoints: bigint | null): string {
  if (basisPoints === null) {
    return SHARE_UNAVAILABLE;
  }
  const whole = basisPoints / 100n;
  const fraction = (basisPoints % 100n).toString().padStart(2, "0");
  return `${groupDigits(whole)}.${fraction}%`;
}

/** Sum of displayed shares; differs from 100.00% only because of rounding. */
export function sumOfShares(shares: (bigint | null)[]): bigint | null {
  if (shares.some((s) => s === null)) {
    return null;
  }
  return shares.reduce<bigint>((acc, s) => acc + (s as bigint), 0n);
}

export function formatBaht(amount: Satang): string {
  const whole = amount / 100n;
  const fraction = amount % 100n;
  return fraction === 0n
    ? `${groupDigits(whole)} บาท`
    : `${groupDigits(whole)}.${fraction.toString().padStart(2, "0")} บาท`;
}

/** Millions of baht with one decimal, rounded half up. */
export function formatMillionBaht(amount: Satang): string {
  const tenthsOfMillion = divideHalfUp(amount, 100n * 100_000n);
  const whole = tenthsOfMillion / 10n;
  const fraction = tenthsOfMillion % 10n;
  return fraction === 0n
    ? `${groupDigits(whole)} ล้านบาท`
    : `${groupDigits(whole)}.${fraction} ล้านบาท`;
}

export function groupDigits(value: bigint): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

const THAI_MONTHS = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

/** Thai date in the Buddhist calendar, e.g. "30 กันยายน 2569". */
export function formatThaiDate(date: Date, withTime = false): string {
  const local = new Date(date.getTime() + 7 * 60 * 60 * 1000); // Asia/Bangkok, no DST
  const text = `${local.getUTCDate()} ${THAI_MONTHS[local.getUTCMonth()]} ${local.getUTCFullYear() + 543}`;
  if (!withTime) {
    return text;
  }
  const hh = local.getUTCHours().toString().padStart(2, "0");
  const mm = local.getUTCMinutes().toString().padStart(2, "0");
  return `${text} ${hh}:${mm} น.`;
}
