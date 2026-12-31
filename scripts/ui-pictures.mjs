// Renders the pictures of the interface from the live game: the title backdrop in two
// shapes (public/ui/portada*.webp) and the atlas thumbnails.
// node scripts/ui-pictures.mjs [--soft] [--only portada,angel,...] [--port 5217]
import { chromium } from "playwright";
import { createServer } from "vite";
import sharp from "sharp";
import { mkdirSync, rmdirSync, statSync } from "node:fs";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]; }, soft = process.argv.includes("--soft"), only = arg("only", "")?.split(",").filter(Boolean);
// The title camera, the same numbers as in src/main.ts.
const CAMERA = [500, 186, -264, -450, 132, 215];
// id: camera x, y, z, target x, y, z, fov, time.
const PLACES = {
  angel: [-132, 13, 61, 0, 27, 0, 44, "atardecer", "-92,34,1.95"], torres: [-430, 26, 196, -820, 112, 300, 62, "dia", "-560,262,4.5"], chapultepec: [-1300, 58, 632, -1514, 58, 724, 44, "atardecer", "-1190,640,4.4"], mexico: [-226, 34, 1806, -190, 1, 1686, 52, "dia", "-150,1640,3.4"],
  roma: [728, 17, 988, 850, 7, 962, 54, "dia", "760,981,1.77"], revolucion: [1482, 44, -936, 1372, 27, -1015, 48, "atardecer", "1375,-905,3.1"], bellasartes: [2806, 24, -802, 2772, 14, -941, 50, "dia", "2790,-840,3.3"], zocalo: [3598, 22, -612, 3646, 23, -810, 56, "atardecer", "3640,-560,3.1"],
};
// --since <ms>: leave pictures newer than that alone, so a run can be resumed.
const since = +arg("since", Infinity), fresh = (f) => { try { return statSync("public/ui/" + f + ".webp").mtimeMs > since; } catch { return false; } }, want = (id, f) => (!only.length || only.includes(id)) && !fresh(f);
let slot = "";
for (; !slot; ) { for (let i = 0; i < 3 && !slot; i++) { const d = `.cache/slot${i}`; try { mkdirSync(d); slot = d; } catch { try { if (Date.now() - statSync(d).mtimeMs > 600000) rmdirSync(d); } catch {} } } if (!slot) await new Promise((r) => setTimeout(r, 700)); }
process.on("exit", () => { try { rmdirSync(slot); } catch {} }); for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit(2));
const server = await createServer({ server: { port: +arg("port", 5217), strictPort: false, hmr: false }, cacheDir: ".cache/vite-5217", logLevel: "silent" }); await server.listen(); const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: soft ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] });
const dog = () => { clearTimeout(dog.t); dog.t = setTimeout(() => { console.log("STUCK"); process.exit(9); }, soft ? 420000 : 90000); }; dog();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(w, h, query) { const page = await browser.newPage({ viewport: { width: w, height: h } }); page.on("pageerror", (e) => console.log("page", e.message.slice(0, 200))); await page.goto(url + "?" + query, { waitUntil: "domcontentloaded" }); while (!(await page.evaluate(() => !!window.__town?.ready))) await sleep(500); dog(); return page; }
/** Waits until the city has stopped loading and the picture has settled. */
async function settle(page) { let last = -1; for (let k = 0; k < 60; k++) { const n = await page.evaluate(() => window.__town.g.chunks.list.size); if (n === last && k > 3) break; last = n; await sleep(1500); } await sleep(soft ? 6000 : 2500); dog(); }
// Reads the canvas right after the loop draws. Page screenshots can hang under load.
const shoot = async (page) => { const u = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(document.querySelector("#view").toDataURL("image/png"))))); dog(); return Buffer.from(u.split(",")[1], "base64"); };
mkdirSync("public/ui/places", { recursive: true });
for (const [name, w, h] of [["portada", 2340, 1080], ["portada-v", 1080, 1920]]) {
  if (!want("portada", name)) continue;
  const page = await open(w, h, "hud=0&q=high&time=atardecer");
  await page.addStyleTag({ content: "#ui{display:none!important}" });
  await page.evaluate((k) => {
    const c = window.__town.g.camera, look = Object.getPrototypeOf(c).lookAt; c.lookAt = function () { this.position.set(k[0], k[1], k[2]); look.call(this, k[3], k[4], k[5]); };
  }, CAMERA);
  await settle(page); const view = await shoot(page);
  await sharp(view).webp({ quality: 80, effort: 6 }).toFile(`public/ui/${name}.webp`); console.log(name, statSync(`public/ui/${name}.webp`).size); await page.close();
}
for (const [id, [x, y, z, tx, ty, tz, fov, time, at]] of Object.entries(PLACES)) {
  if (!want(id, "places/" + id)) continue;
  const page = await open(soft ? 960 : 1200, soft ? 768 : 960, `qa=1&hud=0&q=${soft ? "medium" : "high"}&time=${time}&at=${at}&cam=${x},${y},${z},${tx},${ty},${tz},${fov}`); await settle(page);
  await sharp(await shoot(page)).resize(480, 384).sharpen(0.5).webp({ quality: 80, effort: 6 }).toFile(`public/ui/places/${id}.webp`); console.log(id); await page.close();
}
await browser.close(); await server.close(); process.exit(0);
