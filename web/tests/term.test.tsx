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
  it("is a native popover button, valid inside a sentence or heading", () => {
    const html = renderToStaticMarkup(<Term id="budget_group.CENTRAL" glossary={glossary}>งบกลาง</Term>);
    expect(html).toMatch(/^<span class="term"><button type="button" class="term-trigger" popovertarget="term-budget_group-CENTRAL">งบกลาง/i);
    expect(html).toContain('<span id="term-budget_group-CENTRAL" popover="auto" class="term-popover">');
    expect(html).toContain("งบที่ตั้งแยกไว้ต่างหาก");
    expect(html).toContain('href="/glossary#budget_group.CENTRAL"');
    // Only phrasing content, so it can sit inside <p> and <h1>.
    expect(html).not.toMatch(/<(details|summary|div|p)[ >]/);
  });

  it("renders plain text for terms that are not reviewed yet", () => {
    expect(renderToStaticMarkup(<Term id="budget_group.AGENCY" glossary={glossary}>หน่วยรับงบ</Term>)).toBe("หน่วยรับงบ");
  });
});
