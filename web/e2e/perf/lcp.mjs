// TC-PERF-001/002 approximation: Largest Contentful Paint on a throttled mobile
// profile similar to Lighthouse's default (slow 4G, 4x CPU slowdown), median of
// 5 cold loads per page. Not Lighthouse itself: no score, only the LCP metric.
//   node e2e/perf/lcp.mjs https://open-state-tau.vercel.app
import { chromium, devices } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3000";
const runs = 5;

async function samplePaths(browser) {
  const page = await browser.newPage();
  await page.goto(base);
  const ministry = await page.locator(".share-table tbody th a").first().getAttribute("href");
  await page.close();
  return {
    "หน้าแรก": "/",
    "หน้ากระทรวง (ใหญ่สุด)": ministry,
    "กิจกรรมที่มีรายการมากที่สุด (1,521 รายการ)":
      "/budget/2570/f62119c2b85384c7ec47388736d932d59184123853218e21d0100b7d88bff370",
  };
}

async function measure(browser, path) {
  const context = await browser.newContext({ ...devices["Moto G4"] });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(base + path, { waitUntil: "load" });
  const lcp = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let last = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) last = entry.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(() => resolve(last), 1500);
      }),
  );
  await context.close();
  return lcp;
}

const browser = await chromium.launch();
const paths = await samplePaths(browser);
for (const [name, path] of Object.entries(paths)) {
  const values = [];
  for (let i = 0; i < runs; i++) values.push(await measure(browser, path));
  values.sort((a, b) => a - b);
  const median = values[Math.floor(runs / 2)];
  console.log(`${name}: median LCP ${(median / 1000).toFixed(2)} s  (runs: ${values.map((v) => (v / 1000).toFixed(2)).join(", ")})  ${median <= 3000 ? "PASS" : "FAIL"} (≤ 3.0 s)`);
}
await browser.close();
