// QA camera. node scripts/shot.mjs [--port 5199] [--size 1600x900] [--mobile] [--wait 2500] out.png "qa=1&at=x,z,h&time=noche" [out2.png "..."]
// Serves the sources with Vite (or --url to use a running server) and reports errors, draw calls and frame time.
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdirSync, rmdirSync, statSync } from "node:fs";
// At most three browsers at once, so the host stays responsive.
let slot = "";
for (mkdirSync(".cache", { recursive: true }); !slot; ) {
  for (let i = 0; i < 3 && !slot; i++) { const d = `.cache/slot${i}`; try { mkdirSync(d); slot = d; } catch { try { if (Date.now() - statSync(d).mtimeMs > 300000) rmdirSync(d); } catch {} } }
  if (!slot) await new Promise((r) => setTimeout(r, 700));
}
process.on("exit", () => { try { rmdirSync(slot); } catch {} });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(2));
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf("--" + k); if (i < 0) return d; const v = a[i + 1]; a.splice(i, 2); return v; }, flag = (k) => { const i = a.indexOf("--" + k); if (i < 0) return false; a.splice(i, 1); return true; };
const port = +opt("port", 5199), [w, h] = opt("size", "1600x900").split("x").map(Number), wait = +opt("wait", 2500), keys = opt("keys", ""), run = opt("eval", ""), mobile = flag("mobile"), soft = flag("soft"); let url = opt("url", ""), server;
if (!url) { server = await createServer({ server: { port, strictPort: false, hmr: false }, cacheDir: `.cache/vite-${port}`, logLevel: "error" }); await server.listen(); url = server.resolvedUrls.local[0]; }
const browser = await chromium.launch({ args: soft ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
let bad = 0;
for (let i = 0; i < a.length; i += 2) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) }), log = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) log.push(m.type() + " " + m.text().slice(0, 900)); }); page.on("pageerror", (e) => log.push("page " + (e.stack ?? e.message).slice(0, 700)));
  await page.goto(url + "?" + a[i + 1], { waitUntil: "domcontentloaded" });
  try { await page.waitForFunction(() => window.__town?.ready, null, { timeout: 150000 }); } catch { log.push("never became ready"); }
  if (run) console.log("eval", JSON.stringify(await page.evaluate(run)));
  if (keys) for (const k of keys.split(",")) { const [key, ms] = k.split(":"); await page.keyboard.down(key); await page.waitForTimeout(+ms || 80); await page.keyboard.up(key); }
  await page.waitForTimeout(wait);
  const info = await page.evaluate(() => { const t = window.__town; t?.freeze(); return t && { ...t.info, focus: t.g.focus.toArray().map((v) => +v.toFixed(1)), place: t.g.place, mode: t.g.mode }; });
  await page.waitForTimeout(150); await page.screenshot({ path: a[i], timeout: 90000 });
  console.log(a[i], JSON.stringify(info), log.length ? "\n  " + [...new Set(log)].slice(0, 12).join("\n  ") : "clean"); bad += log.length; await page.close();
}
await browser.close(); await server?.close(); process.exit(bad ? 1 : 0);
