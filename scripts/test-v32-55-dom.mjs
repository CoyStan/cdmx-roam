// Exercise the real HUD, controls and CSS in Chromium without loading a city or a renderer.
// node scripts/test-v32-55-dom.mjs [screenshot directory [base commit SHA]]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import { createServer } from "vite";

const host = "127.0.0.1", port = 4665, out = process.argv[2], url = `http://${host}:${port}/hud.html`;
let baseline = process.argv[3];
if (baseline) assert.match(baseline, /^[0-9a-f]{7,40}$/i);
// Optional comparison keeps the CSS, dependency graph and seeded inputs identical.
const modules = ["src/ui/hud.ts", "src/ui/notices.ts", "src/v2/gameplay/cdmx_neighborhood_hud.ts"];
const loaded = new Set();
const server = await createServer({
  plugins: baseline ? [{
    name: "measure-base", enforce: "pre",
    load(id) {
      const file = id.slice(process.cwd().length + 1);
      if (!modules.includes(file)) return;
      loaded.add(file);
      console.log(baseline ?? "WORKTREE", file);
      if (baseline) return execFileSync("git", ["show", baseline + ":" + file], { encoding: "utf8" });
    },
  }] : [],
  configFile: false, appType: "custom", cacheDir: ".cache/vite-dom-" + port, logLevel: "error",
  server: { host, port, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: ["three"] },
});
let browser;
try {
  server.middlewares.use("/hud.html", (_, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
      <title>CDMX Roam</title><link rel="stylesheet" href="/src/ui/style.css">
      <link rel="stylesheet" href="/src/ui/hud.css"><canvas id="view"></canvas><div id="ui"></div>`);
  });
  await server.listen();
  browser = await chromium.launch();
  if (baseline) {
    const before = await exercise(out + "/before");
    assert.equal(loaded.size, modules.length);
    loaded.clear();
    baseline = undefined;
    server.moduleGraph.invalidateAll();
    const after = await exercise(out + "/after");
    assert.equal(loaded.size, modules.length);
    assert.deepEqual(after, before);
    console.log("PASS identical DOM trace");
  } else await exercise(out);
} finally {
  await browser?.close();
  await server.close();
}

async function exercise(out) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true, locale: "es-MX" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", m => { if (["error", "warning"].includes(m.type())) errors.push(m.text()); });
  await page.goto(url);
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam");
  const { counts, trace } = await page.evaluate(async () => {
    const { createHud } = await import("/src/ui/hud.ts");
    const { hudMessages } = await import("/src/ui/notices.ts");
    const { createNeighborhoodHud } = await import("/src/v2/gameplay/cdmx_neighborhood_hud.ts");
    const { createControls } = await import("/src/ui/controls.ts");
    const { createDiscoveries } = await import("/src/ui/discoveries.ts");
    const { createActions } = await import("/src/ui/state.ts");
    const { setLang, el } = await import("/src/ui/dom.ts");
    const { drive } = await import("/src/drive/driving.ts");
    const root = document.querySelector("#ui"), canvas = document.querySelector("#view"), events = new Map();
    const g = {
      renderer: { domElement: canvas }, camera: { quaternion: {} }, input: {}, focus: { x: 0, z: 0 },
      place: { colonia: "Juárez", street: "Avenida Paseo de la Reforma" }, lang: "es", time: "dia",
      mode: "title", paused: false, photo: false, firstPerson: false, speed: 0, vehicle: null, action: null,
      on(e, f) { if (!events.has(e)) events.set(e, []); events.get(e).push(f); },
      emit(e, value) { events.get(e)?.forEach(f => f(value)); },
    };
    setLang(g.lang);
    g.on("lang", setLang);
    const a = createActions(g, () => {});
    const controls = createControls(g, a, el("stick", "div", el("", "i")));
    const hud = createHud(g, a, root, controls, createDiscoveries(root));
    const neighborhood = createNeighborhoodHud({ game: g });
    const lane = hudMessages(root);
    const turn = radians => { g.camera.quaternion = { x: 0, y: Math.sin(radians / 2), z: 0, w: Math.cos(radians / 2) }; };
    const step = () => { if (!g.paused) { hud.update(.05); neighborhood.update(.05, g); } };
    window.game = { g, a, lane, neighborhood, step, turn };
    const heading = root.querySelector(".cdmx-heading"), notice = root.querySelector(".notice");
    const observer = new MutationObserver(() => {});
    observer.observe(root, { childList: true, attributes: true, characterData: true, subtree: true });
    // Count application reads in synchronous steps only. DOM text and dataset reads are not layout reads.
    const counts = {}, trace = [], undo = [];
    let row, previous = "";
    function getter(target, proto, key, counter) {
      const descriptor = Object.getOwnPropertyDescriptor(proto, key);
      Object.defineProperty(target, key, { ...descriptor, get() { row[counter]++; return descriptor.get.call(this); } });
      undo.push(() => target === proto ? Object.defineProperty(proto, key, descriptor) : delete target[key]);
    }
    function method(proto, key, counter) {
      const fn = proto[key];
      proto[key] = function (...args) { row[counter]++; return fn.apply(this, args); };
      undo.push(() => { proto[key] = fn; });
    }
    getter(heading, Node.prototype, "textContent", "headingReads");
    getter(heading, HTMLElement.prototype, "hidden", "headingReads");
    getter(notice, HTMLElement.prototype, "dataset", "noticeReads");
    method(root.classList, "contains", "rootClassReads");
    for (const key of ["offsetWidth", "offsetHeight", "offsetLeft", "offsetTop", "offsetParent"])
      getter(HTMLElement.prototype, HTMLElement.prototype, key, "layout");
    for (const key of ["clientWidth", "clientHeight", "scrollWidth", "scrollHeight"])
      getter(Element.prototype, Element.prototype, key, "layout");
    for (const key of ["getBoundingClientRect", "getClientRects"]) method(Element.prototype, key, "layout");
    method(window, "getComputedStyle", "layout");
    for (const key of ["addEventListener", "removeEventListener"]) method(EventTarget.prototype, key, "listeners");
    function run(name, frames, input = () => {}) {
      row = counts[name] = { frames, mutations: 0, layout: 0, listeners: 0, headingReads: 0, noticeReads: 0, rootClassReads: 0, writes: {} };
      for (let i = 0; i < frames; i++) {
        input(i);
        step();
        const records = observer.takeRecords();
        row.mutations += records.length;
        for (const r of records) {
          const key = r.attributeName ?? r.type;
          row.writes[key] = (row.writes[key] || 0) + 1;
        }
        // Every change of markup, including hidden controls, ARIA, SVG and the exact frame it occurred.
        if (records.length || !i) {
          const html = root.outerHTML;
          if (html !== previous) trace.push([name, i, previous = html]);
        }
      }
    }
    let seed = 55;
    const jitter = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32 - .5) * .01;
    run("spawn", 1, () => { turn(0); g.mode = "walk"; g.emit("mode"); });
    run("rest", 120);
    run("walking", 120, i => {
      g.input.y = i % 30 < 24 ? 1 : 0;
      g.focus.z += .1 * g.input.y;
      turn(i * .012 + jitter());
      if (i % 15 === 0) {
        for (const type of ["pointerdown", "pointerup"]) canvas.dispatchEvent(new PointerEvent(type, { pointerId: 9, clientX: 900 }));
      }
      if (i === 20 || i === 50) g.action = { kind: "enter", name: i === 20 ? "Taxi Rosa" : "Vocho" };
      if (i === 75) g.action = null;
      if (i === 90) g.place.street = "Calle Londres";
    });
    run("driving", 120, i => {
      if (!i) { g.mode = "drive"; g.vehicle = "patrulla_ssc"; g.emit("mode"); }
      g.speed = Math.floor(i / 6) + jitter();
      g.focus.z += g.speed * .05;
      drive.gear = 1 + Math.floor(i / 40);
      drive.siren = i >= 15 && i < 60;
      if (i === 30 || i === 45) g.showStation(i === 30 ? "98.5 FM" : "101.7 FM");
      if (i === 80) g.place.colonia = "Roma Norte";
    });
    run("photo", 120, i => {
      if (!i) a.photo(true);
      turn(i * .05 + jitter());
      g.speed = 0;
    });
    run("resume", 1, () => {
      a.photo(false); turn(Math.PI / 2);
      lane.enqueue("gps", () => g.lang === "es" ? "Calculando…" : "Calculating…");
    });
    run("pausedLanguage", 1, () => { a.open("pause"); a.lang("en"); });
    if (!g.paused || notice.textContent !== "Calculating…") throw Error("Paused translation");
    run("unpause", 1, () => a.open("pause"));
    if (heading.firstChild?.data !== "W" || heading.hasAttribute("hidden")) throw Error("Compass on resume");
    run("guideExpiry", 1000);
    run("steady", 120);
    observer.disconnect();
    undo.forEach(restore => restore());
    return { counts, trace };
  });
  console.log("Chromium", browser.version(), url);
  console.log(JSON.stringify(counts, null, 2));
  console.log("DOM states", trace.length, "SHA-256", createHash("sha256").update(JSON.stringify(trace)).digest("hex"));
  for (const row of Object.values(counts)) assert.equal(row.listeners, 0);
  for (const name of ["rest", "steady"]) assert.equal(counts[name].mutations, 0);
  if (!baseline) {
    assert.equal(counts.spawn.layout, 0);
    assert.equal(counts.walking.writes["aria-expanded"] ?? 0, 0);
    assert.equal(counts.walking.writes["data-kind"] ?? 0, 0);
    assert.equal(counts.steady.rootClassReads, 0);
    for (const name of ["rest", "steady", "photo"]) {
      assert.equal(counts[name].headingReads, 0);
      assert.equal(counts[name].noticeReads, 0);
    }
  }

  const loc = selector => page.locator(selector);
  assert.equal(await loc(".notice").getAttribute("role"), "status");
  assert.equal(await loc(".notice").getAttribute("aria-atomic"), "true");
  assert.equal(await loc(".vname").innerText(), "Patrulla SSC");
  assert.equal(await loc(".kmh").innerText(), "0");
  assert.equal(await loc(".gear").innerText(), "3");
  assert.equal(await loc(".badge b").innerText(), "Roma Norte");
  assert.equal(await loc(".badge .row span").innerText(), "Londres");
  assert.equal(await loc(".siren").getAttribute("aria-pressed"), "false");
  assert.equal(await loc(".radio").getAttribute("aria-description"), "101.7 FM");
  await loc(".more").focus();
  await page.keyboard.press("Enter");
  assert.equal(await loc(".more").getAttribute("aria-expanded"), "true");
  assert.equal(await loc(".quick button:first-child:focus").count(), 1);
  await page.keyboard.down("w");
  await page.evaluate(() => game.step());
  assert.equal(await loc(".more").getAttribute("aria-expanded"), "false");
  assert.equal(await loc(".quick").isVisible(), false);
  await page.keyboard.up("w");
  await page.evaluate(() => { game.step(); game.g.showStation("98.5 FM"); });
  assert.equal(await loc(".notice").innerText(), "98.5 FM");
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  if (out) await page.screenshot({ path: out + "/desktop.jpg", quality: 85, animations: "disabled" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.querySelector("#ui").classList.add("fingers"));
  await loc(".more").tap();
  assert.equal(await loc(".siren").isVisible(), true);
  await loc(".more").tap();
  assert.equal(await loc(".siren").isVisible(), false);
  if (out) await page.screenshot({ path: out + "/phone.jpg", quality: 85, animations: "disabled" });

  await page.emulateMedia({ reducedMotion: "reduce" });
  const layout = await page.evaluate(async () => {
    const { g, lane, step, neighborhood, turn } = game;
    const heading = document.querySelector(".cdmx-heading"), notice = document.querySelector(".notice");
    const check = (ok, message) => { if (!ok) throw Error(message); };
    turn(Math.PI / 8 - 1e-5); step();
    check(heading.textContent === "N", "North edge");
    turn(Math.PI / 8 + 1e-5); step();
    check(heading.textContent === "NW", "Northwest edge");
    neighborhood.setVisible(false);
    neighborhood.setLanguage("es");
    g.camera.quaternion = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
    step();
    check(heading.hidden, "Explicit hide");
    neighborhood.setVisible(true);
    check(!heading.hidden && heading.textContent === "NO", "Vertical camera retained bearing");
    lane.objective("Destino");
    lane.subtitle("Lola", "Uno");
    for (let i = 0; i < 60; i++) step();
    lane.subtitle("Lola", "Dos");
    check(notice.textContent === "Lola · Dos" && notice.dataset.kind === "dialogue", "Second subtitle");
    lane.subtitle("", "");
    check(notice.textContent === "98.5 FM", "Timed notice paused during dialogue");
    lane.reward("★");
    g.emit("teleport");
    check(notice.textContent === "★" && notice.dataset.kind === "reward", "Travel preserves rewards");
    lane.dismiss("reward");
    check(!notice.textContent && document.querySelector(".objective").textContent === "Destino", "Objective");
    const activity = document.createElement("div");
    activity.setAttribute("role", "status");
    activity.textContent = "Carrera Express";
    document.querySelector(".badge .txt").append(activity);
    await Promise.resolve();
    check(activity.hidden && notice.textContent === "Carrera Express" && notice.dataset.kind === "activity", "Activity relay");
    lane.dismiss("activity");
    lane.objective("");
    const badge = document.querySelector(".badge");
    const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth").get;
    let reads = 0;
    Object.defineProperty(badge, "offsetWidth", { get() { reads++; return width.call(this); } });
    g.place.colonia = "Roma Sur";
    for (let i = 0; i < 6; i++) step();
    check(badge.querySelector("b").textContent === "Roma Sur", "Reduced motion badge update");
    const status = document.createElement("div");
    lane.mount(status, document.createElement("div"));
    check(status.dataset.kind === "hint" && !status.textContent, "Remount");
    neighborhood.dispose();
    check(!heading.isConnected && neighborhood.getCurrentColonia() === null, "Dispose");
    return reads;
  });
  console.log("Badge width reads during reduced motion change", layout);
  if (!baseline) assert.equal(layout, 0);
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS HUD states, keyboard focus and taps");
  await page.close();
  return trace;
}
