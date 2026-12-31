// node scripts/test-v32-68-fierrotext.mjs [JPEG directory]
// The real lazy mission, a local practice and a daily run with in-memory replies.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";
import { openPauseActivities } from "./open-pause-activities.mjs";
import { readPack } from "../server/fierro-viejo/server.mjs";
import { buildRoute, mexicoDate } from "../src/v2/fierro/shared/route.mjs";
import { validateRun } from "../src/v2/fierro/shared/validate.mjs";

function checkCopy({ lineEn, reasonEn }) {
  const source = path => readFileSync(path, "utf8");
  const script = source("src/v2/fierro/run.ts");
  for (const [, line] of script.slice(script.indexOf("const CALLS"), script.indexOf("const FLIGHT_SECONDS")).matchAll(/"([^"]+)"/g)) {
    assert.notEqual(lineEn(line), line, line);
  }
  for (const [, reason] of source("src/v2/fierro/shared/validate.mjs").matchAll(/(?:fail\(|return )"([^"]+)"/g)) {
    assert.notEqual(reasonEn(reason), "unknown error", reason);
  }
  assert.match(lineEn("En el tablero de hoy: lugar 0 con 1,200 puntos."), /Outside.*1,200/);
  assert.equal(lineEn("En el tablero: lugar 5 con 1,200 puntos."), "#5 · 1,200 points.");
  assert.match(lineEn("Tu ficha se venció. Esta vuelta solo cuenta en este dispositivo."), /expired/);
  assert.match(lineEn("El tablero no aceptó la vuelta (vuelta desconocida o vencida). Queda como marca local."), /expired run/);
}

const out = process.argv[2], port = 4678, origin = "http://127.0.0.1:" + port;
if (out) mkdirSync(out, { recursive: true });
process.env.VITE_FIERRO_API = "/fixture";
const server = await createServer({ cacheDir: ".cache/vite-" + port, logLevel: "error",
  server: { host: "127.0.0.1", port, strictPort: true, hmr: false, watch: null } });
const rows = [{ nick: "Prueba01", points: 1450, items: 6 }, { nick: "Anónimo", points: 750, items: 3 }, { nick: "Prueba02", points: 190, items: 1 }];
const spots = readPack("public/fierro-viejo/puntos-v1.bin").arrays, errors = [];
let browser;
try {
  await server.listen();
  checkCopy(await server.ssrLoadModule("/src/v2/fierro/labels.ts"));
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  console.log("Chromium", browser.version());
  await play("en", true, false);
  await play("es", true, true);
  await play("en", false, true);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}

async function play(lang, phone, daily) {
  const en = lang === "en", size = phone ? "phone" : "desktop", calls = [];
  const page = await browser.newPage({ locale: en ? "en-US" : "es-MX", hasTouch: phone, isMobile: phone,
    viewport: phone ? { width: 320, height: 568 } : { width: 1024, height: 700 } });
  const id = "0".repeat(32), day = mexicoDate(), route = buildRoute(spots, day);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", e => {
    if (e.type() === "error") errors.push(e.text());
    if (e.type() === "warning") console.warn(e.text().slice(0, 140));
  });
  await page.route("**/*", async r => {
    const req = r.request(), { origin: host, pathname: path } = new URL(req.url());
    if (host === origin && !path.includes("/v1/")) return r.continue();
    if (host === origin && path.startsWith("/fixture/v1/")) {
      calls.push(req.method() + " " + path.split("/").at(-1));
      if (path.endsWith("/top")) return r.fulfill({ json: { ok: true, day, top: rows } });
      if (daily && path.endsWith("/runs")) return r.fulfill({ json: { ok: true, day, route, id, token: "fixture", startedAt: Date.now() } });
      if (daily && path.endsWith("/go")) return r.fulfill({ json: { ok: true, at: Date.now() } });
      if (daily && path.endsWith("/finish")) {
        const { nick, log } = req.postDataJSON(), result = validateRun(route, log);
        if (nick !== "Prueba03" || !result.ok) errors.push("Bad fixture submission " + result.reason);
        return r.fulfill({ json: { ok: true, points: result.points, items: result.items, nick, rank: 4, top: [...rows, { nick, points: result.points, items: result.items }] } });
      }
    }
    errors.push(req.url()); return r.abort();
  });
  await page.addInitScript({ content: `(${bench})(); __bench.draw = false;` });
  const loc = s => page.locator(s), tap = s => phone ? loc(s).tap() : loc(s).click();
  const wait = fn => page.waitForFunction(fn, null, { timeout: 90000, polling: 50 });
  const tick = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const resize = async (width, height) => { await page.setViewportSize({ width, height }); await tick(); };
  async function shot(label) {
    if (!out) return;
    await wait(() => getComputedStyle(document.querySelector(".hud")).opacity === "1" && getComputedStyle(document.querySelector(".fade")).opacity === "0");
    await page.evaluate(() => __bench.hold(true));
    await wait(() => __bench.pending);
    await page.evaluate(() => { __bench.draw = true; __bench.advance(); __bench.advance(); });
    await page.screenshot({ path: `${out}/${lang}-${size}-${label}.jpg`, quality: 84, timeout: 90000 });
    await page.evaluate(() => { __bench.draw = false; __bench.hold(false); });
  }
  async function checkCard() {
    const issues = await page.evaluate(() => {
      const c = document.querySelector(".fv-card"), box = c.getBoundingClientRect(), issues = [];
      if (box.top < 0 || box.bottom > innerHeight + 1 || c.scrollWidth > c.clientWidth + 1) issues.push("overflow");
      for (const el of c.querySelectorAll("input,button,.fv-who small,.fv-stats div,.fv-table li")) {
        if (!el.checkVisibility()) continue;
        el.scrollIntoView({ block: "center" });
        const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!el.contains(top) || r.left < box.left || r.right > box.right + 1) issues.push("covered " + el.textContent);
      }
      c.scrollTop = 0;
      return issues;
    });
    if (issues.length) errors.push([lang, page.viewportSize(), ...issues]);
  }
  async function checkHud() {
    const overlaps = await page.evaluate(() => {
      const boxes = [], issues = [];
      for (const el of document.querySelectorAll(".cdmx-radar,.speedo,.pauseb,.tools .rb,.pad,.dock .notice[data-kind=hint],.fv-top,.fv-chain,.fv-horn,.fv-reset,.fv-pick,.fv-say")) {
        if (!el.checkVisibility({ visibilityProperty: true })) continue;
        const b = el.getBoundingClientRect(), name = el.className;
        if (name.startsWith("fv-")) {
          if (b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) issues.push(name + " off screen");
          for (const [other, r] of boxes) {
            if (b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) issues.push(name + " covers " + other);
          }
        }
        boxes.push([name, b]);
      }
      return issues;
    });
    if (overlaps.length) errors.push([lang, page.viewportSize(), ...overlaps]);
  }
  async function switchTo(language) {
    await page.keyboard.press("Escape");
    await loc(".pause .menu").waitFor();
    if (!await loc(".pause .settings").evaluate(el => el.open)) await tap(".pause .settings summary");
    await tap(`.pause .settings button:has-text("${language === "en" ? "English" : "Español"}")`);
    await tap(".pause .first"); await tick();
    assert.equal(await page.evaluate(() => document.documentElement.lang), language);
  }
  const url = server.resolvedUrls.local[0] + "?qa=1&q=low&time=dia";
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await wait(() => window.__town?.ready && document.querySelector(".hud.on"));
  assert.equal(page.url(), url); assert.equal(await page.title(), "CDMX Roam");
  assert.equal(await page.evaluate(() => __town.g.lang), lang);
  assert.equal(await loc(".fv").count(), 0);
  await tap(".pauseb");
  await openPauseActivities(page, phone);
  await tap(".pause .menu button:has-text('Fierro viejo'):visible");
  await loc(".fv-best li").first().waitFor();
  const card = loc(".fv-card");
  const labels = await card.innerText();
  console.log(lang, size, labels.replaceAll("\n", " "));
  assert.match(labels, en ? /Pull up slowly/ : /Arrímate despacito/);
  assert.match(labels, en ? /Everyone can see this nickname/ : /Este apodo lo ven todos/);
  assert.match(labels, /Anónimo/);
  assert.match(await loc(".fv-who input").getAttribute("aria-label"), en ? /Public.*16 characters/ : /16 letras.*todos/);
  assert.deepEqual(await loc(".fv-legend i").allTextContents(), ["R", "L", "E", "B", "C", "T", "M"]);
  assert.equal(await loc(".fv-who input").inputValue(), "");
  await page.evaluate(() => document.fonts.ready);
  assert(await page.evaluate(() => document.fonts.check('600 18px "Barlow Condensed"', "¡México! Colchón · Anónimo")));
  await shot("start"); await checkCard();
  if (daily) await loc(".fv-who input").fill("Prueba03");
  if (phone) {
    await resize(568, 320);
    await shot("wide"); await checkCard();
    await loc(".fv-who input").blur();
    await switchTo(en ? "es" : "en");
    assert.equal(await loc(".fv-who input").inputValue(), daily ? "Prueba03" : "");
    assert.match(await card.innerText(), en ? /Práctica libre/ : /Free practice/);
    await switchTo(lang); await checkCard();
    await resize(320, 568);
  }
  // Fix the practice route seed for reproducible screenshots. Keep the
  // normal performance clock and actual vehicle simulation throughout.
  if (!daily) await page.evaluate(() => {
    const now = Date.now, random = Math.random;
    Date.now = () => Date.UTC(2026, 11, 27, 18);
    Math.random = () => 0.375;
    window.restoreSeed = () => { Date.now = now; Math.random = random; };
  });
  await tap(daily ? ".fv-buttons .main" : ".fv-buttons button:nth-child(2)");
  if (!daily) await page.evaluate(() => window.restoreSeed());
  await wait(() => __town.fierro.peek()?.phase === "run");
  await wait(() => !document.querySelector(".fv-count").textContent || document.querySelector(".fv-count").hidden);
  assert.equal(await loc(".fv-score small").textContent(), en ? "Empty truck" : "Camioneta vacía");
  assert.match(await loc(".fv-horn").innerText(), en ? /Speaker · loud/ : /Bocina: fuerte/);
  if (!phone) assert.match(await loc(".fv-reset").innerText(), /−10 s · Z/);
  if (phone) await tap(".fv-horn"); else await page.keyboard.press("b");
  await switchTo(en ? "es" : "en");
  assert.match(await loc(".fv-horn").innerText(), en ? /Bocina: bajita/ : /Speaker · low/);
  await switchTo(lang);
  if (phone) await resize(568, 320);
  if (phone) await tap(".fv-reset"); else await page.keyboard.press("z");
  await wait(() => __town.fierro.peek().resets === 1);
  assert.match(await loc(".fv-say").innerText(), en ? /Back on the road/ : /De vuelta a la calle/);
  await shot("run"); await checkHud();
  if (phone) await resize(320, 568);
  // Let the reset reach two 5 Hz samples before simulating suspension.
  const resetTick = await page.evaluate(() => __town.fierro.peek().tick);
  await page.waitForFunction(t => __town.fierro.peek().tick >= t + 48, resetTick);
  // Expire the idle remainder behind Pause. Draw the real truck portrait at the end.
  await page.keyboard.press("Escape"); await loc(".pause .menu").waitFor();
  await page.evaluate(() => __bench.hold(true));
  await wait(() => __bench.pending);
  await page.evaluate(() => { __bench.now += 301000; });
  await wait(() => __town.fierro.peek()?.phase === "over");
  await page.evaluate(draw => {
    for (let i = 0; i < 36; i++) { __bench.draw = draw && i >= 32; __bench.advance(); }
    __bench.draw = false; __bench.hold(false);
  }, !!out);
  await loc(".fv-card[data-kind=end]").waitFor();
  if (daily) {
    await loc(".fv-table .me").waitFor();
    assert.match(await loc(".fv-board").innerText(), en ? /#4 today/ : /lugar 4/);
    assert.equal(await loc(".fv-table .me span").innerText(), "Prueba03");
  } else assert.match(await card.innerText(), /Practice scores aren’t saved/);
  assert.match(await card.innerText(), en ? /best streak/ : /mejor racha/);
  assert.deepEqual(calls, daily ? ["GET top", "POST runs", "POST go", "POST finish"] : ["GET top"]);
  console.log(lang, size, (await card.innerText()).replaceAll("\n", " "), calls);
  await shot("end"); await checkCard();
  if (phone) { await resize(568, 320); await checkCard(); await shot("end-wide"); }
  await switchTo(en ? "es" : "en");
  assert.match(await card.innerText(), en ? /mejor racha/ : /best streak/);
  if (daily) assert.match(await loc(".fv-board").innerText(), en ? /lugar 4/ : /#4 today/);
  await switchTo(lang);
  // Intercept the native share sheet in memory. Nothing leaves the browser.
  await page.evaluate(() => {
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: { value: async ({ files, text }) => { window.shared = { type: files[0].type, text }; } },
    });
  });
  assert.equal(await loc(".fv-buttons button").count(), 3, await card.innerText());
  await tap(".fv-buttons button:nth-child(2)");
  await wait(() => window.shared);
  const share = await page.evaluate(() => window.shared);
  assert.equal(share.type, "image/png");
  assert.match(share.text, en ? /I scored 0 points/ : /Junté 0 puntos/);
  await tap(".fv-buttons .quiet"); await wait(() => !__town.fierro.active());
  assert.equal(await loc(".fv").count(), 0);
  if (phone) {
    // Exercise rare states on the same rendered HUD, without touching the route or the game log.
    await page.evaluate(async () => {
      const { createFierroHud } = await import("./src/v2/fierro/hud.ts");
      const h = window.fixtureHud = createFierroHud(true);
      h.state("run"); h.horn(2); h.reset(2, true); h.score(12345, 32, 1700); h.chain(1, 10);
      h.pick("Base de cama", .6); h.say("Doña Tere", "Veinte años de siestas, cuídemelo.", 10);
    });
    assert.equal(await loc(".fv-pick").innerText(), en ? "Bed frame" : "Base de cama");
    assert.equal(await loc(".fv-chain").innerText(), en ? "Streak" : "Racha");
    assert.match(await loc(".fv-score").innerText(), en ? /32 items · 1,700 kg/ : /32 cosas · 1,700 kg/);
    await shot("pickup-wide"); await checkHud(); await resize(320, 568); await shot("pickup"); await checkHud();
    await page.evaluate(() => {
      const h = window.fixtureHud;
      h.start("2026-03-04", 3500, "", false, false, () => {}, () => {});
    });
    assert.equal(await loc(".fv-who").count(), 0);
    assert(await loc(".fv-buttons .main").isDisabled());
    assert.match(await card.innerText(), en ? /Mar 4/ : /04\/03/);
    await page.evaluate(() => {
      const h = window.fixtureHud;
      h.end({ mode: "daily", day: "2026-03-04", items: 1, points: 0, kg: 28, height: 1.2, chain: 0,
        best: 0, count: [], record: false, picture: null, void: "recogida desde lejos" }, () => {}, () => {});
    });
    assert.match(await card.innerText(), en ? /too far from pickup/ : /recogida desde lejos/);
    assert.equal(await loc(".fv-buttons button").count(), 2);
    await page.evaluate(() => window.fixtureHud.dispose());
  }
  assert.equal(await loc("vite-error-overlay").count(), 0);
  await page.close();
  console.log("PASS", lang, size, daily ? "daily" : "practice");
}
