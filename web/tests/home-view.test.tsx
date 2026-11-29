import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EmptyView, HomeView } from "../components/HomeView";
import type { HomeData } from "../lib/data";

const data: HomeData = {
  version: {
    datasetVersionId: "1",
    fiscalYear: 2570,
    budgetStage: "ENACTED_ACT",
    publishedAt: "2026-10-31T05:00:00Z",
    importedAt: "2026-10-31T04:30:00Z",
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
  },
  ministries: [
    { code: "90000", name: "งบกลาง", amount: "699924956400.00" },
    { code: "03000", name: "กระทรวงการคลัง", amount: "440564561700.00" },
    { code: "65000", name: "หน่วยงานอื่นของรัฐ", amount: "2647510481900.00" },
  ],
  budgetGroups: [
    { code: "CENTRAL", name: "งบประมาณรายจ่ายงบกลาง", amount: "699924956400.00" },
    { code: "AGENCY", name: "งบประมาณรายจ่ายของหน่วยรับงบประมาณ", amount: "3088075043600.00" },
  ],
};

const html = renderToStaticMarkup(<HomeView data={data} glossary={new Map()} />);

describe("home page (TC-WEB-001)", () => {
  it("shows the project, year, total with unit and amount type", () => {
    expect(html).toContain("เปิดรัฐ");
    expect(html).toContain("พ.ศ. 2570");
    expect(html).toContain("3,788,000 ล้านบาท");
    expect(html).toContain("ไม่ใช่เงินที่เบิกจ่ายหรือใช้ไปแล้วจริง");
  });

  it("lists every ministry with name and amount", () => {
    for (const ministry of data.ministries) {
      expect(html).toContain(ministry.name);
    }
    expect(html).toContain("699,925 ล้านบาท");
    expect(html).toContain("699,924,956,400 บาท");
  });

  it("shows the source and keeps source and import dates separate", () => {
    expect(html).toContain("สำนักงบประมาณ");
    expect(html).toContain(data.version.sourceLandingUrl.replace(/&/g, "&amp;"));
    expect(html).toContain("วันที่เผยแพร่ต้นทาง</dt><dd>30 กันยายน 2569</dd>");
    expect(html).toContain("วันที่นำเข้าระบบ</dt><dd>31 ตุลาคม 2569 11:30 น.</dd>");
  });
});

describe("chart readable without colour (TC-WEB-004)", () => {
  it("gives every bar segment a text row with name, amount and share", () => {
    const bars = html.match(/class="bar-fill"/g) ?? [];
    const rows = html.match(/<th scope="row">/g) ?? [];
    expect(bars.length).toBe(data.ministries.length + data.budgetGroups.length);
    expect(rows.length).toBe(bars.length);
    // Bars are decoration; the numbers are text in the same row.
    expect(html).toContain('<span class="bar" aria-hidden="true">');
    expect(html).toContain("18.48%");
    expect(html).toContain("ความยาวแท่งเทียบกับรายการที่มากที่สุดในตารางนี้");
  });
});

describe("rounding note (TC-WEB-002)", () => {
  it("explains when displayed shares do not add to 100.00%", () => {
    const thirds: HomeData = {
      ...data,
      version: { ...data.version, totalAmount: "3.00" },
      ministries: ["1", "2", "3"].map((code) => ({ code, name: `m${code}`, amount: "1.00" })),
      budgetGroups: [{ code: "CENTRAL", name: "g", amount: "3.00" }],
    };
    const page = renderToStaticMarkup(<HomeView data={thirds} glossary={new Map()} />);
    expect(page).toContain("รวมกันได้ 99.99%");
    expect(html).not.toContain("รวมกันได้");
  });
});

describe("no published data", () => {
  it("says so instead of showing numbers", () => {
    expect(renderToStaticMarkup(<EmptyView />)).toContain("ยังไม่มีข้อมูลงบประมาณที่ผ่านการตรวจสอบและเผยแพร่");
  });
});
