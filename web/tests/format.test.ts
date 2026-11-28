import { describe, expect, it } from "vitest";

import {
  SHARE_UNAVAILABLE,
  formatBaht,
  formatMillionBaht,
  formatShare,
  formatThaiDate,
  parseAmount,
  shareBasisPoints,
  sumOfShares,
} from "../lib/format";

describe("parseAmount", () => {
  it("reads NUMERIC strings as satang", () => {
    expect(parseAmount("3788000000000.00")).toBe(378800000000000n);
    expect(parseAmount("12.5")).toBe(1250n);
    expect(parseAmount("7")).toBe(700n);
  });

  it("rejects anything else", () => {
    expect(() => parseAmount("-1")).toThrow();
    expect(() => parseAmount("1e5")).toThrow();
  });
});

describe("shares (FR-003, TC-WEB-002, TC-WEB-003)", () => {
  it("rounds half up to two decimals from exact amounts", () => {
    expect(formatShare(shareBasisPoints(1n, 3n))).toBe("33.33%");
    expect(formatShare(shareBasisPoints(2n, 3n))).toBe("66.67%");
    // 1/8 = 12.5% exactly; 1/800 = 0.125% -> 0.13% (half up, not half even)
    expect(formatShare(shareBasisPoints(1n, 800n))).toBe("0.13%");
    expect(formatShare(shareBasisPoints(3n, 800n))).toBe("0.38%");
  });

  it("uses the real 2570 figures", () => {
    const total = parseAmount("3788000000000");
    expect(formatShare(shareBasisPoints(parseAmount("359525666000"), total))).toBe("9.49%");
    expect(formatShare(shareBasisPoints(parseAmount("699924956400"), total))).toBe("18.48%");
  });

  it("does not force displayed shares to add up to 100%", () => {
    const shares = [1n, 1n, 1n].map((p) => shareBasisPoints(p, 3n));
    expect(formatShare(sumOfShares(shares))).toBe("99.99%");
  });

  it("reports a zero total instead of 0%", () => {
    expect(shareBasisPoints(5n, 0n)).toBeNull();
    expect(formatShare(null)).toBe(SHARE_UNAVAILABLE);
    expect(sumOfShares([null])).toBeNull();
  });
});

describe("amount formatting", () => {
  it("formats the 2570 total with its unit", () => {
    const total = parseAmount("3788000000000.00");
    expect(formatMillionBaht(total)).toBe("3,788,000 ล้านบาท");
    expect(formatBaht(total)).toBe("3,788,000,000,000 บาท");
  });

  it("rounds millions half up to one decimal", () => {
    expect(formatMillionBaht(parseAmount("585713700"))).toBe("585.7 ล้านบาท");
    expect(formatMillionBaht(parseAmount("50000"))).toBe("0.1 ล้านบาท");
    expect(formatMillionBaht(parseAmount("49999"))).toBe("0 ล้านบาท");
  });

  it("keeps satang when present", () => {
    expect(formatBaht(parseAmount("1234.05"))).toBe("1,234.05 บาท");
  });
});

describe("formatThaiDate", () => {
  it("uses Bangkok time and the Buddhist year", () => {
    expect(formatThaiDate(new Date("2026-09-30T02:42:00Z"), true)).toBe("30 กันยายน 2569 09:42 น.");
    expect(formatThaiDate(new Date("2026-10-31T18:00:00Z"))).toBe("1 พฤศจิกายน 2569");
  });
});
