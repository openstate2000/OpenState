import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Term } from "../components/Term";
import type { Glossary } from "../lib/data";

const glossary: Glossary = new Map([
  ["budget_group.CENTRAL", {
    termId: "budget_group.CENTRAL",
    termTh: "งบประมาณรายจ่ายงบกลาง",
    explanation: "งบที่ตั้งแยกไว้ต่างหาก",
    referenceUrl: "https://example.test",
    referenceNote: "มาตรา 15",
  }],
]);

describe("glossary tooltip (TC-WEB-010)", () => {
  it("uses <details>/<summary> so mouse, touch and keyboard can open it", () => {
    const html = renderToStaticMarkup(<Term id="budget_group.CENTRAL" glossary={glossary}>งบกลาง</Term>);
    expect(html).toMatch(/^<details class="term"><summary>งบกลาง/);
    expect(html).toContain("งบที่ตั้งแยกไว้ต่างหาก");
    expect(html).toContain('href="/glossary#budget_group.CENTRAL"');
  });

  it("renders plain text for terms that are not reviewed yet", () => {
    expect(renderToStaticMarkup(<Term id="budget_group.AGENCY" glossary={glossary}>หน่วยรับงบ</Term>)).toBe("หน่วยรับงบ");
  });
});
