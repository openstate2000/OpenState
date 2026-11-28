import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { samplePages } from "./pages";

// TC-A11Y-001 (no serious/critical axe violations) and TC-A11Y-003 (colour
// contrast, WCAG 2.1 AA) on every page type, in light and dark colour schemes.
for (const colorScheme of ["light", "dark"] as const) {
  test(`axe finds no serious problems (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const urls = await samplePages(page);
    expect(urls.length).toBeGreaterThanOrEqual(8);

    const problems: string[] = [];
    for (const url of urls) {
      await page.goto(url);
      const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      for (const v of result.violations.filter((v) => v.impact === "serious" || v.impact === "critical")) {
        problems.push(`${url} ${v.id} (${v.impact}): ${v.nodes.length} element(s), e.g. ${v.nodes[0]?.target.join(" ")}`);
      }
    }
    expect(problems).toEqual([]);
  });
}

// TC-A11Y-002: drill down from the overview to the item list with the keyboard only.
test("keyboard alone reaches the item list", async ({ page }) => {
  await page.goto("/");
  for (let level = 0; level < 5; level++) {
    const firstLink = page.locator(".share-table tbody th a").first();
    const target = await firstLink.getAttribute("href");
    // Tab until the first row link has focus, then follow it with Enter.
    for (let i = 0; i < 300 && !(await firstLink.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await expect(firstLink).toBeFocused();
    await page.keyboard.press("Enter");
    await page.waitForURL(`**${target}`);
  }
  await expect(page.locator("#items-heading")).toBeVisible();
  await expect(page.locator(".items tbody tr").first()).toBeVisible();
});

// Keyboard users can see where focus is (part of TC-A11Y-002).
test("focus is visible on links", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const style = getComputedStyle(el);
    return style.outlineStyle !== "none" || style.boxShadow !== "none";
  });
  expect(outline).toBe(true);
});
