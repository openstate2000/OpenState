import { expect, test } from "@playwright/test";

import { samplePages } from "./pages";

// A whole table row is the click target, not only the name text.
test("clicking anywhere in a row opens its detail page", async ({ page }) => {
  await page.goto("/");
  const row = page.locator(".share-table tr.linked").nth(1);
  const target = await row.locator("th a").getAttribute("href");
  // Click where the amount is shown: the stretched link covers it, so the click must reach the link.
  await row.scrollIntoViewIfNeeded();
  const box = await row.locator("td.num").first().boundingBox();
  if (!box) throw new Error("amount cell not visible");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForURL(`**${target}`);
  await expect(page.locator("#node-heading")).toBeVisible();
});

// TC-WEB-010: the glossary explanation opens from the keyboard and closes with Esc.
test("glossary popover opens with the keyboard", async ({ page }) => {
  await page.goto("/");
  const trigger = page.locator(".term-trigger").first();
  test.skip((await trigger.count()) === 0, "no reviewed glossary terms in this database");
  const popover = page.locator(`#${await trigger.getAttribute("popovertarget")}`);
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(popover).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popover).toBeHidden();
});

// Invalid HTML nesting shows up as React hydration errors in the console.
test("pages render without console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`${page.url()}: ${message.text().slice(0, 160)}`);
    }
  });
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message.slice(0, 160)}`));
  for (const url of await samplePages(page)) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
  }
  expect(errors).toEqual([]);
});
