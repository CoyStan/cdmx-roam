// Run the real Atlas, GPS, walker, vehicles, missions and Pan. Optional --out DIR saves rendered street views.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";

const host = "127.0.0.1", port = 4662;
const out = process.argv.includes("--out") && process.argv[process.argv.indexOf("--out") + 1];
process.env.VITE_FIERRO_API = "";
const server = await createServer({
  cacheDir: ".cache/vite-invitations-" + port, logLevel: "error",
  server: { host, port, strictPort: true, hmr: false, watch: null },
  plugins: [{
    name: "invitations-test", enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/src/main.ts")) return;
      return code.replace("renderer.setAnimationLoop(tick);", `
          Object.assign(window.__town, { missions, city: ui.city, stories, walker: systems.find(s => s.name === "player") });
          renderer.setAnimationLoop(tick);`);
    },
  }],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "es-MX" });
  const requests = [], errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e); });
  page.on("console", m => {
    if (m.type() === "error") errors.push(m.text());
    if (m.type() === "warning") console.warn(m.text().slice(0, 140));
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    requests.push(url.pathname);
    if (url.host === host + ":" + port && !url.pathname.includes("/v1/")) return route.continue();
    errors.push(url.href);
    return route.abort();
  });
  await page.addInitScript({ content: `(${bench})(); window.__bench.draw = false; localStorage.setItem("cdmx-sound", "0");` });
  const systems = "player,driving" + (out ? ",ground,buildings,atmosphere,flora,furniture" : "");
  const url = server.resolvedUrls.local[0] + "?qa=1&q=low&time=dia&at=1040,723.13,1.8&only=" + systems;
  const loc = s => page.locator(s), tap = s => loc(s).tap(), press = key => page.keyboard.press(key);
  const tick = () => page.evaluate(() => __town.missions.update(.05));
  const save = () => page.evaluate(() => localStorage.getItem("cdmx-stories-v1"));
  const visible = () => loc(".ms[data-state=offer]").isVisible();
  async function shot(name) {
    if (!out) return;
    mkdirSync(out, { recursive: true });
    await page.evaluate(async () => {
      __bench.draw = true;
      __town.freeze(false);
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      __town.freeze();
      __bench.draw = false;
    });
    await page.screenshot({ path: out + "/" + name + ".jpg", quality: 83, timeout: 90000 });
  }
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__town?.ready && __town.city.ready && !document.querySelector(".cdmx-radar").hidden,
    null, { timeout: 180000 });
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  await page.evaluate(() => { __town.freeze(); __town.missions.update(.05); });
  assert(!requests.some(x => /\/(story-map|pan\/run|fierro\/run)\.ts$/.test(x)));
  assert.equal(await visible(), false);
  const pan = await page.evaluate(() => __town.pan.startInfo);
  assert(await loc(".ms-pins i:visible").count() >= 2, "bakery and atole pins");
  await tap(".cdmx-radar");
  await tap(".atlas .missions");
  await page.getByRole("button", { name: new RegExp(pan.es) }).first().tap();
  const copy = await loc(".story-detail > div:first-child > div").innerText();
  assert.equal(await loc(".story-detail strong").innerText(), pan.es);
  await tap(".story-actions .gps-route");
  await page.waitForFunction(() => __town.nav.snapshot.status === "active");
  assert.deepEqual(await page.evaluate(() => __town.nav.snapshot.destination), { id: pan.id, x: pan.x, z: pan.z, name: pan.es });
  // Walk the last stretch of Colima using the real controls and collider, with and without GPS.
  async function walk(key, metres) {
    await page.keyboard.down(key);
    await page.evaluate(metres => {
      const { g, nav, missions, walker, pan } = __town;
      if (!g.input.y) throw Error("No walk input");
      for (let i = 0; i < 900; i++) {
        walker.update(.05);
        nav.update(g.focus.x, g.focus.z, g.heading, .05);
        missions.update(.05);
        const d = Math.hypot(g.focus.x - pan.startInfo.x, g.focus.z - pan.startInfo.z);
        if (g.input.y > 0 ? d < metres : d > metres) return;
      }
      throw Error("Walk stopped at " + JSON.stringify(g.focus));
    }, metres);
    await page.keyboard.up(key);
  }
  await walk("w", 34);
  assert(await visible());
  assert.equal(await loc(".ms-copy strong").innerText(), pan.es);
  assert.equal(await loc(".ms-help").innerText(), copy);
  assert.equal(await loc(".ms-face").getAttribute("data-id"), "activity");
  assert.equal(await loc(".ms-face svg").count(), 0);
  assert.equal(await save(), null);
  await shot("gps");
  await walk("w", 2);
  assert.equal(await page.evaluate(() => __town.nav.snapshot.destination), null);
  await press("q"); await tick();
  assert(!await visible());
  await walk("s", 46); await walk("w", 37);
  assert(!await visible(), "inside the dismissal radius");
  await walk("s", 55); await walk("w", 18);
  assert(await visible());
  await tap(".ms-stop"); await tick();
  assert(!await visible());
  await walk("s", 55); await walk("w", 18);
  assert(await visible());
  console.log("PASS Atlas GPS, sidewalk approach, arrival, Q and close until re-entry");
  assert(!requests.some(x => x.endsWith("/pan/run.ts")));

  const idle = await page.evaluate(() => {
    const { g, missions, radar } = __town;
    const observer = new MutationObserver(() => {});
    for (const el of document.querySelectorAll(".ms,.ms-pins,.ms-menu"))
      observer.observe(el, { subtree: true, attributes: true, childList: true, characterData: true });
    const cos = Math.cos;
    let projections = 0;
    Math.cos = v => { if (v === g.heading) projections++; return cos(v); };
    for (let i = 0; i < 60; i++) missions.update(.05);
    const stationary = projections;
    g.heading += 1e-7;
    missions.update(.05);
    const rounded = projections;
    const writes = observer.takeRecords().length;
    radar.setVisible(false);
    g.heading += .5;
    missions.update(.05);
    Math.cos = cos;
    radar.setVisible(true);
    missions.update(.05);
    const changed = observer.takeRecords().length;
    observer.disconnect();
    return { stationary, rounded, projections, writes, changed };
  });
  assert.deepEqual([idle.stationary, idle.rounded, idle.projections, idle.writes], [0, 1, 1, 0]);
  assert(idle.changed > 0);
  console.log("PASS stationary and hidden radar, unchanged rounded coordinates", idle);

  await page.evaluate(() => {
    const { g, missions, tour, fierro } = __town;
    const fade = document.querySelector(".fade");
    const check = () => {
      missions.update(.05);
      document.querySelector(".ms-act").click();
      if (!document.querySelector(".ms").hidden || !document.querySelector(".ms-pins").hidden ||
          g.scene.getObjectByName("CDMX · Misiones").visible || __town.pan.active()) throw Error("Blocked offer");
    };
    for (const owner of [tour, fierro]) {
      const key = owner === tour ? "isActive" : "active", previous = owner[key];
      owner[key] = () => true;
      check();
      owner[key] = previous;
      missions.update(.05);
    }
    g.photo = true; check(); g.photo = false;
    missions.update(.05);
    fade.classList.add("on"); check(); fade.classList.remove("on");
    missions.update(.05);
    g.speed = 10; missions.update(.05); g.speed = 0;
    if (!document.querySelector(".ms").hidden) throw Error("High speed offer");
    missions.update(.05);
  });
  await press("Escape");
  assert(!await visible());
  await press("Escape"); await tick();
  await tap(".ms-act");
  const card = loc(".pan-card[open]");
  await card.waitFor();
  assert.match(await card.innerText(), /Reparto de pan dulce/);
  assert(!await visible());
  await press("Escape");
  await card.waitFor({ state: "hidden" });
  await page.evaluate(() => { const { g } = __town; g.lang = "en"; g.emit("lang", g.lang); });
  await tick();
  assert.equal(await loc(".ms-copy strong").innerText(), pan.en);
  assert.match(await loc(".ms-help").innerText(), /five orders/);
  assert.equal(await loc(".ms-stop").getAttribute("aria-label"), "Dismiss");
  await page.setViewportSize({ width: 1200, height: 740 });
  await page.evaluate(() => document.querySelector("#ui").classList.remove("fingers"));
  await shot("keyboard");
  await press("Enter");
  await card.waitFor();
  assert.match(await card.innerText(), /Pan dulce delivery/);
  await press("Enter");
  await loc(".pan-hud").waitFor();
  await tick();
  assert(await loc(".ms,.ms-pins").evaluateAll(els => els.every(el => el.hidden)));
  await page.evaluate(() => __town.pan.cancel());
  await tick();
  assert.equal(await save(), null);
  assert.equal(await loc(".ms-menu summary").textContent(), "Nico’s album · 0/5");
  assert.equal(await loc(".ms-menu .ms-score").textContent(), "★ 0");
  console.log("PASS modal priority, touch and Enter launch, English, real delivery and album isolation");

  await page.evaluate(() => {
    const { city, missions, g, pan } = __town;
    const tick = () => missions.update(.05), title = () => document.querySelector(".ms-copy strong").textContent;
    let launches = 0, enabled = false;
    const extra = (id, offset) => ({
      area: id, character: "Roma", invitation: { es: "Prueba", en: "Try it" },
      startInfo: { ...pan.startInfo, x: pan.startInfo.x + offset, id, en: id },
      canStart: () => enabled, start: () => new Promise(resolve => { launches++; window.finish = resolve; }),
    });
    const first = extra("Bike", 10), next = extra("Ride", 18);
    city.activities.push(first, next);
    g.focus.set(first.startInfo.x, 0, first.startInfo.z); tick();
    if (title() !== pan.startInfo.en) throw Error("Ineligible activity won");
    enabled = true; tick();
    if (title() !== "Bike" || document.querySelectorAll(".ms-pins i:not([hidden])").length < 4) throw Error("Nearest activity");
    document.querySelector(".ms-stop").click(); tick();
    if (title() !== "Ride") throw Error("Next available activity");
    enabled = false;
    document.querySelector(".ms-act").click();
    if (launches) throw Error("Stale eligibility");
    enabled = true; tick();
    document.querySelector(".ms-act").click(); tick();
    document.querySelector(".ms-act").click();
    if (launches !== 1 || !document.querySelector(".ms").hidden) throw Error("Duplicate launch");
    window.finish(false);
    city.activities.splice(-2);
  });
  await tick();
  assert(await visible());
  assert.equal(await save(), null);
  console.log("PASS growing activity list, closest eligible, stale eligibility and pending launch");

  // Exercise all five authored story cards in both modes, including the transition
  // from the generic play badge back to the real portraits.
  await page.evaluate(() => {
    const { g, stories, missions, pan } = __town;
    if (stories.length !== 5) throw Error("Album size");
    for (const mode of ["walk", "drive"]) {
      if (mode === "drive") g.emit("vehicle", "vocho_clasico");
      if (g.mode !== mode) throw Error("Missing mode " + mode);
      for (const s of stories) {
        g.focus.set(s.start.x, 0, s.start.z); missions.update(.05);
        const face = document.querySelector(".ms-face");
        if (document.querySelector(".ms").hidden || face.dataset.id !== s.id || !face.querySelector("svg") ||
          document.querySelector(".ms-copy strong").textContent !== s.title.en) throw Error(mode + " " + s.id);
      }
      g.focus.set(pan.startInfo.x, 0, pan.startInfo.z); missions.update(.05);
      if (document.querySelector(".ms").hidden !== (mode === "drive")) throw Error("Bakery eligibility " + mode);
    }
    g.emit("action");
    if (g.mode !== "walk") throw Error("Failed exit");
  });
  await press("Shift+g");
  await loc(".atlas .missions").click();
  await loc(".story-choice").filter({ hasText: "Centro" }).first().click();
  await loc(".story-actions .atlas-go").click();
  await tick();
  assert(!await visible());
  await page.waitForFunction(() => !document.querySelector(".fade.on") && Math.abs(__town.g.focus.x - 2722) < 6);
  await tick();
  assert.equal(await loc(".ms-face").getAttribute("data-id"), "centro");
  await press("Enter"); await tick();
  assert.equal(await loc(".ms").getAttribute("data-state"), "opening");
  await press("Enter"); await tick();
  assert.equal(await loc(".ms").getAttribute("data-state"), "play");
  assert.equal(await page.evaluate(() => __town.nav.snapshot.destination.id), "story-centro-0");
  assert.equal(await loc(".ms-pins i:visible").count(), 0);
  assert.equal(await page.evaluate(() => __town.pan.canStart()), false);
  const checkpoint = await save();
  await press("Shift+g");
  assert(await loc(".atlas .missions").isHidden());
  await press("Escape"); await tick();
  await press("Escape");
  await loc(".ms-menu summary").click();
  await loc(".ms-menu button:visible").click();
  await tick();
  await page.evaluate(() => {
    const { chunks } = __town;
    const travel = chunks.travel;
    chunks.travel = (p, deliver) => {
      chunks.travel = travel;
      window.deliver = () => travel.call(chunks, p, deliver);
    };
  });
  await press("Escape");
  await page.getByRole("button", { name: /Resume · Centro/ }).click();
  await tick();
  assert(await page.evaluate(() => __town.missions.busy() && !__town.pan.canStart() && !!window.deliver));
  await page.evaluate(() => window.deliver()); await tick();
  assert.equal(await loc(".ms").getAttribute("data-state"), "play");
  assert.equal(await save(), checkpoint);
  await page.evaluate(() => __town.g.emit("teleport", __town.pan.startInfo));
  await page.waitForFunction(() => Math.abs(__town.g.focus.x - __town.pan.startInfo.x) < 3);
  await tick();
  assert.equal(await loc(".ms").getAttribute("data-state"), "failed");
  await press("q"); await tick();
  assert(await visible());
  assert.equal(await loc(".ms-copy strong").innerText(), pan.en);
  assert.equal(await save(), checkpoint);
  console.log("PASS five stories on foot and by car, Atlas teleport, active, pending resume and interrupted story");

  await page.evaluate(() => {
    const { g, missions, pan } = __town;
    let disposed = 0;
    g.scene.getObjectByName("CDMX · Misiones").children[0].material.map.addEventListener("dispose", () => disposed++);
    missions.dispose(); missions.dispose();
    g.emit("lang", g.lang);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Enter" }));
    missions.update(.05);
    if (disposed !== 1 || pan.active() || g.scene.getObjectByName("CDMX · Misiones") ||
        document.querySelector(".ms,.ms-menu,.ms-pins")) throw Error("Leaked mission state");
  });
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS cleanup, no external or score requests, no page errors");
} finally {
  await browser?.close();
  await server.close();
}
