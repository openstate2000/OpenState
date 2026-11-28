import { expect, test } from "@playwright/test";

import { samplePages } from "./pages";

// TC-WEB-015: no horizontal scrolling at phone, tablet and desktop widths.
// TC-WEB-014: pages are marked as Thai.
for (const width of [375, 768, 1280]) {
  test(`no horizontal scroll at ${width}px`, async ({ page }) => {
    const urls = await samplePages(page);
    await page.setViewportSize({ width, height: 900 });
    const overflowing: string[] = [];
    for (const url of urls) {
      await page.goto(url);
      const { scrollWidth, clientWidth, lang } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        lang: document.documentElement.lang,
      }));
      expect(lang).toBe("th");
      if (scrollWidth > clientWidth) {
        overflowing.push(`${url}: ${scrollWidth} > ${clientWidth}`);
      }
    }
    expect(overflowing).toEqual([]);
  });
}
