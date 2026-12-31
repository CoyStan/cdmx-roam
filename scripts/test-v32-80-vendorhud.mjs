// node scripts/test-v32-80-vendorhud.mjs [--port 4690] [--device phone|desktop] [--out DIR]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";

const { values: { port, out, device } } = parseArgs({ options: {
  port: { type: "string", default: "4690" }, out: { type: "string" }, device: { type: "string" },
} });
assert([undefined, "phone", "desktop"].includes(device));
if (out) mkdirSync(out, { recursive: true });
const phones = [[320, 568], [390, 844], [844, 390], [667, 375], [568, 320]];
// Walk-up poses, including the original postcard obstruction.
const stalls = [
  ["angel", -34.42, 23.63, 1.74],
  ["zocalo", 3632.49, -575.12, 2.74],
  ["roma", 1278.83, 892.49, 1.62],
  ["morelos", 3876.66, -1911.44, -.49],
];
process.env.VITE_FIERRO_API = "";
const server = await createServer({
  server: { host: "127.0.0.1", port: Number(port), strictPort: true, hmr: false, watch: null },
  cacheDir: `.cache/vite-vendor-${port}`, logLevel: "error",
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  console.log("Chromium", browser.version());
  if (device !== "desktop") await run(true);
  if (device !== "phone") await run(false);
} finally {
  await browser?.close();
  await server.close();
}

async function run(mobile) {
  const sizes = mobile ? phones : [[1280, 720]];
  const page = await browser.newPage({ isMobile: mobile, hasTouch: mobile, locale: "es-MX",
    viewport: mobile ? { width: 568, height: 320 } : { width: 1280, height: 720 } });
  const errors = [], base = server.resolvedUrls.local[0];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (m.type() === "error") errors.push(m.text());
    if (m.type() === "warning") console.warn(m.text().slice(0, 160));
  });
  await page.route("**/*", route => {
    const url = route.request().url();
    if (url.startsWith(base) && !url.includes("/v1/")) return route.continue();
    errors.push(url);
    return route.abort();
  });
  await page.addInitScript({ content: `(${bench})(); __bench.draw = false;` });
  const url = base + "?qa=1&q=low&time=dia&at=" + stalls[0].slice(1).join(",") +
    (out ? "" : "&only=player,driving,furniture");
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready && getComputedStyle(document.querySelector(".hud")).opacity === "1",
    null, { timeout: 120000 });
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  await page.evaluate(async () => { await document.fonts.ready; __bench.hold(true); });
  await page.waitForFunction(() => __bench.pending?.length, null, { polling: 30 });
  const tick = (frames = 1) => page.evaluate(n => {
    while (n--) if (!__bench.advance()) throw Error("Stopped clock");
  }, frames);
  const loc = s => page.locator(s), street = loc("[data-street]");
  const point = s => loc(s).evaluate(e => {
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  async function tap(s) {
    const { x, y } = await point(s);
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type: "touch" + type, touchPoints });
  const flags = () => page.evaluate(() => Number(localStorage.getItem("cdmx-calle-v1")));
  async function layout(site, reply) {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => __town.g.camera.aspect === innerWidth / innerHeight, null, { polling: 25 });
      let spanish;
      for (const lang of ["es", "en"]) {
        const label = [site, reply ? "reply" : "prompt", lang, width].join("-");
        const draw = Boolean(out && reply);
        await page.evaluate(({ lang, draw }) => {
          const { g } = __town;
          g.lang = lang;
          g.emit("lang", lang);
          __bench.draw = draw;
          __bench.advance();
          __bench.draw = false;
        }, { lang, draw });
        const result = await page.evaluate(geometry);
        console.log(label, JSON.stringify(result));
        assert.equal(result.disabled, reply, label);
        assert.deepEqual(result.faults, [], label);
        if (lang === "es") spanish = result.text;
        else assert.notEqual(result.text, spanish, label);
        if (draw) await page.screenshot({ path: `${out}/${label}.jpg`, quality: 82, timeout: 60000 });
      }
    }
    if (site === "zocalo" && mobile) {
      // Cutout on the left and a home indicator below the walking controls.
      const override = insets => cdp.send("Emulation.setSafeAreaInsetsOverride", { insets });
      await override({ left: 44, bottom: 21 });
      const result = await page.evaluate(geometry);
      console.log("cutout", JSON.stringify(result));
      assert.deepEqual(result.faults, []);
      const [x, y, , h] = result.rects.street;
      assert(x > 44 && y + h <= 320 - 21);
      await override({});
    }
  }

  await tick(3);
  for (const [index, [site, x, z, heading]] of stalls.entries()) {
    if (index) {
      await page.evaluate(place => __town.g.emit("teleport", place), { id: site, x, z, heading });
      await page.waitForFunction(([x, z]) => Math.hypot(__town.g.focus.x - x, __town.g.focus.z - z) < 1,
        [x, z], { polling: 40 });
      await tick(10);
    }
    assert(await street.isVisible(), site);
    const offer = loc(".ms[data-state=offer]");
    if (!index) {
      assert(await offer.isVisible());
      if (mobile) {
        // Rotate before releasing the first touch. A moved prompt must not activate.
        await touch("Start", { ...await point("[data-street]"), id: 1 });
        await page.setViewportSize({ width: 320, height: 568 });
        await touch("End");
        await tick();
        assert.equal(await flags(), 0);
      }
    }
    await layout(site, false);
    assert.equal(await flags(), (1 << index) - 1);
    if (site === "zocalo" && mobile) {
      const origin = { x: 67, y: 245, id: 1 }, forward = { ...origin, y: 200 };
      const action = { ...await point("[data-street]"), id: 2 };
      await touch("Start", origin);
      await touch("Move", forward);
      await touch("Start", forward, action);
      await touch("End", action);
      assert(await page.evaluate(() => __town.g.input.y > .9));
      await touch("End");
      assert.equal(await page.evaluate(() => __town.g.input.y), 0);
    } else await tap("[data-street]");
    assert.equal(await flags(), (2 << index) - 1);
    await tick(6);
    await layout(site, true);
    if (site === "morelos") break; // Switch to the car while the reply is still up.
    if (!index) {
      assert(await offer.isVisible());
      await tap(".ms-stop");
      await tick();
      assert(!await offer.isVisible());
      assert.deepEqual((await page.evaluate(geometry)).faults, []);
    }
    await tick(68);
    assert(await street.isHidden(), "reply should expire");
    if (site === "zocalo") assert(await loc(".notice[data-kind=hint]").isVisible(), "guide should return");
    console.log("PASS", site, "prompt, reply, dismissal");
  }

  // The street dock must stop owning the layout as soon as the car takes over.
  await page.keyboard.press("c");
  const taxi = loc(".ridecard:has-text('Taxi Rosa')");
  await taxi.waitFor();
  await taxi.evaluate(e => e.scrollIntoView({ block: "center", behavior: "instant" }));
  await tap(".ridecard:has-text('Taxi Rosa')");
  await tick(18);
  assert.equal(await page.evaluate(() => __town.g.mode), "drive");
  assert(await street.isHidden() && await loc(".tools .radio").isVisible());
  await tap(".tools .exit");
  await tick(18);
  assert.equal(await page.evaluate(() => __town.g.mode), "walk");
  assert(await street.isHidden() && await loc(".tools .radio").isHidden());
  assert.equal(await flags(), 15);
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS", mobile ? "phone" : "desktop", "drive and exit");
  await page.close();
}

function geometry() {
  const street = document.querySelector("[data-street]"), box = street.getBoundingClientRect();
  const rects = {}, faults = [];
  for (const e of document.querySelectorAll(".hud button,.ghost,.notice,.ms-ticket,.cdmx-heading")) {
    if (!e.checkVisibility({ visibilityProperty: true })) continue;
    const b = e.getBoundingClientRect(), id = e === street ? "street" : e.className;
    const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    rects[id] = [b.x, b.y, b.width, b.height].map(Math.round);
    if (b.x < 0 || b.y < 0 || b.right > innerWidth || b.bottom > innerHeight) faults.push(id + " offscreen");
    if (e.matches("button")) {
      rects[id].push(e.contains(hit) ? "self" : hit?.id || hit?.className);
      if (Math.min(b.width, b.height) < 44) faults.push(id + " small");
      if (e.disabled ? hit !== __town.g.renderer.domElement : !e.contains(hit)) faults.push(id + " hit");
    }
    if (e !== street && b.left < box.right && b.right > box.left && b.top < box.bottom && b.bottom > box.top)
      faults.push(id + " overlaps street");
    if (e.matches(".notice[data-kind=hint]")) faults.push("competing hint");
  }
  if (!rects.street || !rects["rb view"] || !rects["cdmx-radar"]) faults.push("missing control");
  if (!rects["ms-ticket"] && !rects["cdmx-heading"]) faults.push("missing compass");
  if (street.scrollWidth > street.clientWidth || street.scrollHeight > street.clientHeight || !street.innerText)
    faults.push("clipped or empty");
  if (innerHeight <= 500 && innerWidth > innerHeight && rects.ghost) {
    const [x, , w] = rects.ghost, [right] = rects["pad run"];
    if (box.top < innerHeight * .65 || Math.abs(box.left + box.right - (x + w + right)) > 24)
      faults.push("street must sit low between thumbs");
  }
  return { text: street.innerText, disabled: street.disabled, rects, faults };
}
