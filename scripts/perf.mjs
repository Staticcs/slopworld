// Records frame rate and load time at 3 / 30 / 200 residents. node scripts/perf.mjs [baseUrl]
import { chromium } from "playwright-core";
const base = process.argv[2] || "http://localhost:3123";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const rows = [];
for (const [w, h] of [[1440, 900], [390, 844]]) for (const n of [3, 30, 200]) {
  const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  const t0 = Date.now();
  await p.goto(`${base}/?residents=${n}`, { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.__slopEngine && window.__slop, null, { timeout: 60000 });
  const ready = Date.now() - t0;
  await p.waitForTimeout(5000);
  const s = await p.evaluate(() => window.__slop);
  // zoom all the way out so every resident is on screen (worst case for drawing)
  await p.evaluate(() => { const e = window.__slopEngine; e.cam.zoom = 0.01; e.cam.clamp(); });
  await p.waitForTimeout(3000);
  const s2 = await p.evaluate(() => window.__slop);
  rows.push({ viewport: `${w}x${h}`, residents: s.actors, readyMs: ready, fpsDefault: s.fps, drawnDefault: s.drawn, fpsAllVisible: s2.fps, drawnAll: s2.drawn });
  await p.close();
}
console.table(rows);
await browser.close();
