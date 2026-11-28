import type { Page } from "@playwright/test";

/** URLs to check: overview, one page per drill-down level, an item page and the static pages. */
export async function samplePages(page: Page): Promise<string[]> {
  const urls = ["/", "/about-data", "/glossary"];
  await page.goto("/");
  let href = await page.locator(".share-table tbody th a").first().getAttribute("href");
  while (href) {
    urls.push(href);
    await page.goto(href);
    href = await page.locator(".share-table tbody th a").first().getAttribute("href", { timeout: 2_000 }).catch(() => null);
  }
  return urls;
}
