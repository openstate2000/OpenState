// TC-PERF-003: 20 simulated users request pages for 60 s; report server
// response time (time to full response body) p50/p95 and errors.
//   node e2e/perf/load.mjs https://open-state-tau.vercel.app [users] [seconds]
const base = process.argv[2] ?? "http://localhost:3000";
const users = Number(process.argv[3] ?? 20);
const seconds = Number(process.argv[4] ?? 60);

const paths = [
  "/",
  "/about-data",
  "/glossary",
  "/budget/2570/f62119c2b85384c7ec47388736d932d59184123853218e21d0100b7d88bff370",
  "/budget/2570/f62119c2b85384c7ec47388736d932d59184123853218e21d0100b7d88bff370?after=26500",
];

// Pick up real drill-down pages so the mix covers every level.
const home = await (await fetch(base + "/")).text();
for (const match of home.matchAll(/href="(\/budget\/2570\/[0-9a-f]{64})"/g)) {
  if (paths.length < 15) paths.push(match[1]);
}

const durations = [];
const errors = new Map();
const deadline = Date.now() + seconds * 1000;

async function user(id) {
  let i = id;
  while (Date.now() < deadline) {
    const path = paths[i++ % paths.length];
    const start = performance.now();
    try {
      const response = await fetch(base + path, { headers: { "user-agent": "OpenState-load-test" } });
      await response.arrayBuffer();
      durations.push(performance.now() - start);
      if (!response.ok) errors.set(response.status, (errors.get(response.status) ?? 0) + 1);
    } catch (error) {
      errors.set(error.name, (errors.get(error.name) ?? 0) + 1);
    }
  }
}

await Promise.all(Array.from({ length: users }, (_, id) => user(id)));
durations.sort((a, b) => a - b);
const pct = (p) => durations[Math.min(durations.length - 1, Math.floor((p / 100) * durations.length))];
const errorCount = [...errors.values()].reduce((a, b) => a + b, 0);
console.log(`users=${users} duration=${seconds}s requests=${durations.length} (${(durations.length / seconds).toFixed(1)}/s) pages=${paths.length}`);
console.log(`p50=${pct(50).toFixed(0)}ms p95=${pct(95).toFixed(0)}ms p99=${pct(99).toFixed(0)}ms max=${durations.at(-1).toFixed(0)}ms`);
console.log(`errors=${errorCount} ${errorCount ? JSON.stringify(Object.fromEntries(errors)) : ""}`);
console.log(pct(95) <= 1000 && errorCount === 0 ? "PASS (p95 ≤ 1 s, no errors)" : "FAIL");
