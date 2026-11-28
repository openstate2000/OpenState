import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DetailView } from "../components/DetailView";
import type { BudgetNode, NodePage, PublishedVersion } from "../lib/data";

const version: PublishedVersion = {
  datasetVersionId: "1",
  fiscalYear: 2570,
  budgetStage: "ENACTED_ACT",
  publishedAt: "2026-11-28T16:00:00Z",
  importedAt: "2026-11-28T16:00:49Z",
  rowCount: 96042,
  totalAmount: "3788000000000.00",
  sourceId: "SRC-001",
  sourceNameTh: "ข้อมูลพระราชบัญญัติงบประมาณรายจ่ายประจำปี",
  sourcePublisher: "สำนักงบประมาณ",
  sourceLandingUrl: "https://www.bb.go.th/topic-detail.php?catID=0&id=19164&mid=1130",
  sourceOriginalFilename: "budget.xlsx",
  sourceDownloadUrl: "https://www.bb.go.th/download.php?id=34729",
  sourceSha256: "956e80fb4f932e994823e66f77a7a8b634764e964641e679f70dd5ff61897c23",
  sourcePublishedAt: "2026-09-30",
};

const key = (c: string) => c.repeat(64);

function node(overrides: Partial<BudgetNode>): BudgetNode {
  return {
    id: "1", level: 1, levelType: "MINISTRY", sourceCode: "20000", pathKey: key("a"),
    name: "กระทรวงศึกษาธิการ", amount: "359525666000.00", lineCount: 1987, childCount: 2, ...overrides,
  };
}

const ministry = node({});
const agency = node({ id: "2", level: 2, levelType: "AGENCY", sourceCode: "20004", pathKey: key("b"),
  name: "สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน", amount: "276190900000.00", childCount: 0 });

describe("detail page (TC-WEB-005, 006)", () => {
  const html = renderToStaticMarkup(<DetailView page={{
    version, node: ministry, ancestors: [], items: [], nextCursor: null, itemsAfter: null,
    children: [
      { code: "2", name: agency.name, amount: agency.amount, href: `/budget/2570/${key("b")}` },
      { code: "3", name: "หน่วยงานอื่น", amount: "83334766000.00", href: `/budget/2570/${key("c")}` },
    ],
  }} glossary={new Map()} />);

  it("shows level, code, amount and share of the national total", () => {
    expect(html).toContain("กระทรวง · รหัส 20000 · ปีงบประมาณ พ.ศ. 2570");
    expect(html).toContain("359,525.7 ล้านบาท");
    expect(html).toContain("สัดส่วนในงบประมาณทั้งประเทศ</dt><dd>9.49%");
  });

  it("links every child to its own page and states the share base", () => {
    expect(html).toContain(`href="/budget/2570/${key("b")}"`);
    expect(html).toContain(`href="/budget/2570/${key("c")}"`);
    expect(html).toContain("76.82%");
    expect(html).toContain("สัดส่วนในกระทรวง");
  });

  it("has a breadcrumb back to the overview", () => {
    expect(html).toMatch(/<nav aria-label="ตำแหน่งปัจจุบัน"[^>]*><ol><li><a href="\/">งบประมาณ พ.ศ. 2570<\/a>/);
    expect(html).toContain('aria-current="page">กระทรวงศึกษาธิการ');
  });

  it("keeps the source block and amount-type note (FR-010, BR-007)", () => {
    expect(html).toContain("แหล่งข้อมูล");
    expect(html).toContain("ไม่ใช่เงินที่เบิกจ่ายหรือใช้ไปแล้วจริง");
  });
});

describe("node without children (TC-WEB-007)", () => {
  it("says there is no further verifiable detail", () => {
    const html = renderToStaticMarkup(<DetailView page={{
      version, node: agency, ancestors: [ministry], children: [], items: [], nextCursor: null, itemsAfter: null,
    }} glossary={new Map()} />);
    expect(html).toContain("ไม่มีรายละเอียดเพิ่มเติมที่ตรวจสอบได้ในข้อมูลต้นทาง");
    expect(html).toContain(`<a href="/budget/2570/${key("a")}">กระทรวงศึกษาธิการ</a>`);
    expect(html).toContain("สัดส่วนในกระทรวง กระทรวงศึกษาธิการ</dt><dd>76.82%");
  });
});

describe("activity items (TC-WEB-008)", () => {
  const activity = node({ id: "9", level: 5, levelType: "ACTIVITY", sourceCode: null, pathKey: key("f"),
    name: "กิจกรรมใหญ่", amount: "1000.00", lineCount: 120, childCount: 0 });
  const items = [101, 102].map((n) => ({
    sourceRowNumber: n, name: `รายการ ${n}`, amount: "10.00", budgetGroup: "งบประมาณรายจ่ายบุคลากร",
    expenditureType: "งบบุคลากร", expenseCategory: "เงินเดือน ค่าจ้างประจำ", economicType: "รายจ่ายประจำ",
  }));

  it("shows source row numbers and a next-page link with a cursor", () => {
    const page: NodePage = { version, node: activity, ancestors: [], children: [], items, nextCursor: 102, itemsAfter: null };
    const html = renderToStaticMarkup(<DetailView page={page} glossary={new Map()} />);
    expect(html).toContain("<td>101</td>");
    expect(html).toContain("ทั้งหมด 120 รายการ");
    expect(html).toContain(`href="/budget/2570/${key("f")}?after=102"`);
    expect(html).not.toContain("หน้าแรกของรายการ");
    expect(html).not.toContain("ไม่มีรายละเอียดเพิ่มเติม");
  });

  it("offers a way back to the first page and no next link on the last page", () => {
    const page: NodePage = { version, node: activity, ancestors: [], children: [], items, nextCursor: null, itemsAfter: 102 };
    const html = renderToStaticMarkup(<DetailView page={page} glossary={new Map()} />);
    expect(html).toContain("หน้าแรกของรายการ");
    expect(html).not.toContain("?after=");
  });
});
