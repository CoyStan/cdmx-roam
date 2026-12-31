// Real Pause controls, wedding story, tour and Express. Only the vehicle, GPS,
// travel handoff and clock are simulated, so this needs no streamed city or GPU.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { openPauseActivities } from "./open-pause-activities.mjs";

const host = "127.0.0.1", port = 4680, url = `http://${host}:${port}/express.html`;
const key = "cdmx-roam-activities-v2", storyKey = "cdmx-stories-v1";
const out = process.argv.includes("--out") && process.argv[process.argv.indexOf("--out") + 1];
const server = await createServer({
  configFile: false, appType: "custom", cacheDir: `.cache/vite-express-${port}`,
  server: { host, port, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: ["three"] }, logLevel: "error",
});
const html = `<!doctype html><title>CDMX Roam · Express</title>
  <meta name="viewport" content="width=device-width">
  <canvas id="view"></canvas><div id="ui">
    <div class="hud on"><div class="badge"><div class="txt"></div></div>
      <div class="notice"></div><div class="objective"></div></div>
    <div class="stick"><i></i></div><div class="fade"></div>
  </div>
  <script type="module">
    import * as THREE from "three";
    import "/src/ui/style.css";
    import "/src/ui/hud.css";
    import { setLang } from "/src/ui/dom.ts";
    import { createActions } from "/src/ui/state.ts";
    import { createControls } from "/src/ui/controls.ts";
    import { createPause } from "/src/ui/panels.ts";
    import { hudMessages } from "/src/ui/notices.ts";
    import { createGuidedTour } from "/src/v2/gameplay/cdmx_guided_tour.ts";
    import { createRoamActivities, EXPRESS_ROUTES } from "/src/v2/gameplay/roam_activities.ts";
    import { createMissions } from "/src/v2/missions/index.ts";
    import { fare } from "/src/v2/missions/rides.ts";
    const root = document.querySelector("#ui"), events = new Map();
    const g = {
      lang: "es", mode: "walk", paused: false, photo: false, vehicle: null, speed: 0, heading: 0,
      input: {}, place: { street: "", colonia: "" }, quality: { tier: "low" }, time: "dia", renderer: { domElement: document.querySelector("#view") },
      focus: new THREE.Vector3(fare.start.x, 0, fare.start.z), scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
      on(e, fn) { if (!events.has(e)) events.set(e, []); events.get(e).push(fn); },
      emit(e, value) { for (const fn of events.get(e) ?? []) fn(value); }
    };
    const move = p => g.focus.set(p.x, 0, p.z);
    g.on("vehicle", id => { g.vehicle = id; g.mode = "drive"; });
    g.on("teleport", move);
    g.on("lang", setLang);
    const actions = createActions(g, () => {});
    createControls(g, actions, root.querySelector(".stick"));
    createPause(g, actions, root);
    hudMessages(root).mount(root.querySelector(".notice"), root.querySelector(".objective"));
    const nav = { snapshot: {}, setDestination(p) { this.snapshot.destination = p; }, clearRoute() { this.snapshot.destination = null; } };
    const tour = createGuidedTour({ game: g });
    const host = { pending: false, fierro: false, local: false, calls: 0 };
    const occupied = () => host.pending || tour.isActive() || host.fierro || host.local;
    const activities = createRoamActivities(g.scene, THREE, () => { host.calls++; return occupied() || missions.busy(); });
    const missions = createMissions(g, nav, () => occupied() || !!activities.taxi);
    function tick(dt = .05) {
      if (g.paused) return;
      if (!tour.isActive()) activities.update(dt, g);
      missions.update(dt);
    }
    window.game = { g, host, tour, activities, missions, nav, fare, route: EXPRESS_ROUTES[0], tick, move };
    tick();
  </script>`;

let browser;
try {
  await server.listen();
  const fixture = await server.transformIndexHtml("/express.html", html);
  server.middlewares.use("/express.html", (_, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(fixture);
  });
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (["error", "warning"].includes(m.type())) errors.push(m.text()); });
  await page.route("**/*", route => {
    const target = new URL(route.request().url());
    if (target.origin === new URL(url).origin && !target.pathname.includes("/v1/")) return route.continue();
    errors.push(target.href);
    return route.abort();
  });
  const loc = s => page.locator(s), press = key => page.keyboard.press(key);
  const panel = loc(".pause .menu details").filter({ hasText: "Carrera Express" });
  const routes = panel.locator("button").filter({ hasText: "→" });
  const line = loc(".badge .txt > div:first-child");
  const saved = k => page.evaluate(k => localStorage.getItem(k), k);
  const tick = dt => page.evaluate(dt => game.tick(dt), dt);
  const shot = async name => {
    if (out) await page.screenshot({ path: out + "/" + name + ".jpg", quality: 82 });
  };
  const initial = JSON.stringify({ photos: true, drifts: true, found: ["angel"], best: { "polanco-zocalo": 102 } });
  await page.addInitScript(([k, v]) => {
    localStorage.setItem("cdmx-sound", "0");
    if (!sessionStorage.seeded) { localStorage.setItem(k, v); sessionStorage.seeded = "yes"; }
  }, [key, initial]);
  await page.goto(url);
  assert.equal(page.url(), url);
  assert.equal(await page.title(), "CDMX Roam · Express");
  await loc(".ms[data-state=offer]").waitFor();
  assert.equal(await loc(".ms-face").getAttribute("data-id"), "taxi");
  await press("Enter"); await tick();
  assert.equal(await loc(".ms").getAttribute("data-state"), "opening");
  await press("Enter"); await tick();
  assert.match(await loc(".objective").innerText(), /Propina.*Torre Mayor/s);
  const checkpoint = await saved(storyKey);
  assert.equal(JSON.parse(checkpoint).id, "taxi");
  await press("Escape");
  assert.equal(await page.evaluate(() => game.g.paused), true);
  await openPauseActivities(page, true);
  await panel.locator("summary").tap();
  await shot("tere-es");
  await routes.first().evaluate(el => el.click());
  await tick();
  const state = await page.evaluate(() => ({
    story: game.missions.busy(), destination: game.nav.snapshot.destination?.id, taxi: game.g.vehicle,
    express: game.activities.taxi?.phase ?? null, paused: game.g.paused,
  }));
  console.log("Tere + Express", state);
  assert.deepEqual(state, { story: true, destination: "story-taxi-0", taxi: "taxi_rosa", express: null, paused: true });
  assert.equal(await saved(key), initial);
  assert.equal(await saved(storyKey), checkpoint);
  assert.equal(await routes.count(), 3);
  const visibleRoutes = () => routes.filter({ visible: true }).count();
  const checkPanel = async (language, busy) => {
    const en = language === "en";
    assert.equal(await panel.locator("summary").innerText(), en ? "Viewpoints, drifting & taxis" : "Miradores, derrapes y taxis");
    assert.equal(await panel.locator("div").innerText(), busy
      ? "Carrera Express · " + (en ? "Return to free roam" : "Vuelve al modo libre") : "Carrera Express");
    assert.equal(await visibleRoutes(), busy ? 0 : 3);
    const toggles = panel.locator("[aria-pressed]");
    assert.equal(await toggles.first().innerText(), en ? "Viewpoints 1/12" : "Miradores 1/12");
    assert.equal(await toggles.last().innerText(), en ? "Drift timer" : "Tiempo de derrape");
    assert.deepEqual(await toggles.evaluateAll(bs => bs.map(b => b.ariaPressed)), ["true", "true"]);
    assert(await toggles.evaluateAll(bs => bs.every(b => {
      const indicator = getComputedStyle(b, "::after");
      return b.getBoundingClientRect().height >= 44 && indicator.content !== "none" &&
        (indicator.backgroundImage !== "none" || indicator.content.includes("✓"));
    })), "Both toggles need a visible on state and a full touch target");
    assert.equal(await loc(".ms-menu summary").innerText(), en ? "Nico’s album · 0/5" : "Álbum de Nico · 0/5");
    assert.equal(await loc(".ms-menu .ms-score").textContent(), "★ 0");
  };
  await checkPanel("es", true);
  await page.setViewportSize({ width: 1200, height: 780 });
  await loc(".pause .settings summary").click();
  await page.getByRole("button", { name: "English" }).click();
  await checkPanel("en", true);
  await shot("tere-en");
  assert.deepEqual(await page.evaluate(() => [game.activities.startTaxi(), game.activities.startTaxi(game.route.id)]), [false, false]);
  await press("Escape"); await tick();
  assert.match(await loc(".objective").innerText(), /Tip.*Torre Mayor/s);
  await page.evaluate(() => { game.move(game.fare.stops[0]); game.tick(.5); });
  assert.equal(JSON.parse(await saved(storyKey)).step, 1);
  const next = await saved(storyKey);
  await press("Escape");
  await loc(".ms-menu summary").click();
  await page.getByRole("button", { name: "Leave mission" }).click();
  await tick();
  // The driver and open <details> have not changed. Pause alone must recheck.
  await press("Escape");
  await checkPanel("en", false);
  assert.match(await routes.last().innerText(), /1:42\.0$/);
  assert.equal(await saved(key), initial);
  console.log("PASS Tere, rejected starts, checkpoint progress, live ES/EN labels, settings and Pause reopen");

  // A host can become busy after the menu was drawn. Reject the stale activation
  // without clicking Resume. A fresh Pause should allow the same route again.
  for (const owner of ["pending", "fierro", "local"]) {
    await page.evaluate(owner => game.host[owner] = true, owner);
    await routes.first().click();
    assert.equal(await page.evaluate(() => game.g.paused && !game.activities.taxi), true);
    await checkPanel("en", true);
    await page.evaluate(owner => game.host[owner] = false, owner);
    await press("Escape"); await press("Escape");
    await checkPanel("en", false);
  }
  await routes.first().click();
  await tick();
  assert.match(await line.innerText(), /^Start · .*Ángel/);
  await routes.last().evaluate(el => el.click());
  await panel.getByText("Cancel run").evaluate(el => el.click());
  assert.equal(await page.evaluate(() => game.activities.taxi?.phase), "pickup");
  await page.evaluate(() => { game.move(game.fare.start); game.tick(); });
  assert.equal(await loc(".ms").isHidden(), true);
  assert.equal(await page.evaluate(() => game.activities.startTaxi()), false);
  await press("Escape");
  await page.getByRole("button", { name: "Español" }).click();
  assert.equal(await panel.getByRole("button", { name: "Cancelar carrera" }).isVisible(), true);
  assert.equal(await visibleRoutes(), 0);
  await press("Escape"); await tick();
  assert.match(await line.innerText(), /^Salida · .*Ángel/);
  await page.evaluate(() => {
    const { host, move, tick, route } = game;
    host.pending = true;
    move(route.from); tick();
    host.calls = 0;
    for (let i = 0; i < 64; i++) tick(1 / 32);
  });
  assert.equal(await page.evaluate(() => game.host.calls), 0);
  assert.match(await line.innerText(), /^0:02\.0 · .*Bellas Artes/);
  assert.equal(await page.evaluate(() => game.activities.startTaxi("polanco-zocalo")), false);
  await page.evaluate(() => { game.host.pending = false; game.move(game.route.to); game.tick(.5); });
  assert.equal(await page.evaluate(() => game.activities.taxi), null);
  assert.match(await loc(".badge [role=status]").textContent(), /0:02\.5 · ¡Récord!/);
  const record = JSON.parse(await saved(key));
  assert.deepEqual(record, { ...JSON.parse(initial), best: { ...JSON.parse(initial).best, "angel-bellas": 2.5 } });
  assert.equal(await saved(storyKey), next);
  console.log("PASS stale clicks, repeated starts, offer exclusion, pickup, uninterrupted timer and isolated best");

  // The finish is within hint range of the Bellas Artes viewpoint.
  await tick(3.1);
  assert.equal(await line.textContent(), "Miradores 1/12");
  await press("Escape");
  await page.getByRole("button", { name: "English" }).click();
  await press("Escape"); await tick();
  assert.equal(await line.textContent(), "Viewpoints 1/12");
  const completed = await saved(key);
  await page.evaluate(() => game.move(game.route.from));
  assert.equal(await page.evaluate(() => game.activities.startTaxi()), true);
  await tick(1);
  assert.equal(await page.evaluate(() => game.activities.taxi.seconds), 1);
  await page.evaluate(() => game.g.emit("teleport", { id: "city-limit", x: -80, z: 60 }));
  assert.equal(await page.evaluate(() => game.activities.taxi), null);
  assert.equal(await page.evaluate(() => game.g.scene.getObjectByName("Carrera Express").visible), false);
  assert.equal(await line.textContent(), "");
  assert.equal(await saved(key), completed);

  await press("Escape");
  await routes.first().click();
  await press("Escape");
  await panel.getByRole("button", { name: "Cancel run" }).click();
  assert.equal(await page.evaluate(() => game.g.paused && !game.activities.taxi), true);
  await loc(".tour-launch").click();
  await routes.first().evaluate(el => el.click());
  assert.equal(await page.evaluate(() => !game.activities.startTaxi() && !game.activities.taxi &&
    game.tour.isActive() && !game.g.paused), true);
  assert.equal(await saved(key), completed);
  assert.equal(await saved(storyKey), next);
  console.log("PASS city-limit cancellation and stale tour click");

  for (const raw of [null, "{", '{"photos":1,"drifts":"true","best":{"angel-bellas":-1},"found":["unknown"]}']) {
    await page.evaluate(([k, value]) => value === null ? localStorage.removeItem(k) : localStorage.setItem(k, value), [key, raw]);
    await page.reload();
    await page.waitForFunction(() => window.game);
    const status = await page.evaluate(() => {
      const { g, activities: a, route, move, tick } = game;
      if (a.photosEnabled || a.driftsEnabled || a.bestTime(route.id) !== undefined || a.discovered.size) throw Error("Invalid save accepted");
      if (a.startTaxi()) throw Error("Started while walking");
      g.emit("vehicle", "taxi_rosa"); tick();
      g.photo = true;
      if (a.startTaxi()) throw Error("Started in photo mode");
      g.photo = false;
      move(route.from);
      if (!a.startTaxi() || a.startTaxi() || a.taxi.phase !== "timed") throw Error("Invalid start");
      g.emit("teleport", { id: "city-limit", x: 0, z: 0 });
      a.dispose(); a.dispose();
      g.emit("pause", true); g.emit("lang", "en");
      return [a.taxi, a.startTaxi()];
    });
    assert.deepEqual(status, [null, false]);
    assert.equal(await saved(key), raw);
    assert.equal(await saved(storyKey), next);
  }
  assert.equal(await loc("vite-error-overlay").count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS empty and corrupt data, walk/photo guards, disposal, no console errors or external requests");
} finally {
  await browser?.close();
  await server.close();
}
