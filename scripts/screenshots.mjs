// Usage: node scripts/screenshots.mjs [baseUrl]  — needs a running server (npm start) and Chrome.
import { chromium } from "playwright-core";
const base = process.argv[2] || "http://localhost:3123";
const out = "docs/screens";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const errors = [];
async function page(w, h, mobile = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const p = await ctx.newPage();
  p.on("console", (m) => { if (m.type() === "error") errors.push(`${w}: ${m.text()}`); });
  p.on("pageerror", (e) => errors.push(`${w}: ${e.message}`));
  return p;
}
const waitSim = (p, t) => p.waitForFunction((t) => (window.__slopEngine?.sim.time ?? 0) >= t, t, { timeout: 120000 });

// desktop replay beats
let p = await page(1440, 900);
await p.goto(base + "/", { waitUntil: "networkidle" });
for (const [t, name] of [[3, "desktop-01-opening"], [8.5, "desktop-02-goose-turns"], [13.6, "desktop-03-faceoff"], [23.2, "desktop-04-delivered"]]) {
  await waitSim(p, t);
  await p.screenshot({ path: `${out}/${name}.jpg`, quality: 90 });
}
const stats = await p.evaluate(() => window.__slop);
// tap the shrimp for its profile
await p.evaluate(() => window.__slopEngine.select("shrimplift", true));
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/desktop-05-profile.jpg`, quality: 90 });
await p.getByRole("button", { name: "Read the incident that started this" }).click();
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/desktop-06-incident.jpg`, quality: 90 });
await p.keyboard.press("Escape");
await p.close();

// debug overlay
p = await page(1440, 900);
await p.goto(base + "/?debug=1", { waitUntil: "networkidle" });
await waitSim(p, 2);
await p.evaluate(() => { const e = window.__slopEngine; e.cam.zoom = 0.42; e.cam.x = 1800; e.cam.y = 1200; e.cam.clamp(); });
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/desktop-07-debug.jpg`, quality: 90 });
await p.close();

// phone
p = await page(390, 844, true);
await p.goto(base + "/", { waitUntil: "networkidle" });
await waitSim(p, 4.6);
await p.screenshot({ path: `${out}/phone-01-opening.jpg`, quality: 90 });
await waitSim(p, 13.4);
await p.screenshot({ path: `${out}/phone-02-faceoff.jpg`, quality: 90 });
await p.evaluate(() => window.__slopEngine.select("goosegt", true));
await p.waitForTimeout(1800);
await p.screenshot({ path: `${out}/phone-03-profile-sheet.jpg`, quality: 90 });
await p.close();

p = await page(390, 844, true);
await p.goto(base + "/create", { waitUntil: "networkidle" });
await p.screenshot({ path: `${out}/phone-04-create.jpg`, quality: 90 });
await p.close();
p = await page(1440, 900);
await p.goto(base + "/create", { waitUntil: "networkidle" });
await p.screenshot({ path: `${out}/desktop-08-create.jpg`, quality: 90 });
await p.close();

console.log(JSON.stringify({ stats, errors }, null, 1));
await browser.close();
