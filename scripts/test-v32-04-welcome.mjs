// Run the real mission controller, radar pins, HUD and save code without streaming the city.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const port = 4614, host = "127.0.0.1", key = "cdmx-stories-v1";
const server = await createServer({
  configFile: false, appType: "custom", cacheDir: `.cache/vite-welcome-${port}`,
  server: { port, host, strictPort: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: ["three"] }, logLevel: "error",
});
const html = `<!doctype html><meta name="viewport" content="width=device-width">
  <div id="ui" class="fingers">
    <div class="hud on"><div class="corner"><button class="cdmx-radar"></button></div>
      <div class="notice"></div><div class="objective"></div></div>
    <div class="pause" style="position:absolute;top:260px"><div class="menu"><button class="first"></button></div></div>
  </div>
  <script type="module">
    import { Scene, PerspectiveCamera } from "three";
    import "/src/ui/style.css";
    import "/src/ui/hud.css";
    import { bindHudTaps } from "/src/ui/controls.ts";
    import { hudMessages } from "/src/ui/notices.ts";
    import { createMissions } from "/src/v2/missions/index.ts";
    import { stories } from "/src/v2/missions/stories.ts";
    const root = document.querySelector("#ui");
    bindHudTaps(root.querySelector(".hud"));
    hudMessages(root).mount(root.querySelector(".notice"), root.querySelector(".objective"));
    const events = new Map();
    const g = { lang: "es", mode: "title", speed: 0, heading: 0, focus: { x: -54, z: 27 },
      scene: new Scene(), camera: new PerspectiveCamera(),
      on(name, fn) { events.set(name, fn); },
      emit(name, arg) {
        if (name === "teleport" && g.locked) return;
        if (name === "teleport") g.focus = arg;
        events.get(name)?.(arg);
      } };
    const nav = { snapshot: {}, setDestination(p) { this.snapshot.destination = p; },
      clearRoute() { this.snapshot.destination = null; } };
    const missions = createMissions(g, nav, () => !!g.locked);
    window.game = { g, stories, missions, tick(dt = .05) { missions.update(dt); } };
  </script>`;

let browser;
try {
  await server.listen();
  const pageHtml = await server.transformIndexHtml("/welcome.html", html);
  server.middlewares.use("/welcome.html", (_, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end(pageHtml);
  });
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [];
  const tab = async () => {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(`http://${host}:${port}/welcome.html`);
    await page.waitForFunction(() => window.game, null, { timeout: 10000 });
    return page;
  };
  const a = await tab(), b = await tab();
  const spawn = page => page.evaluate(() => { game.g.mode = "walk"; game.tick(); });
  const save = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const tick = dt => a.evaluate(dt => game.tick(dt), dt);
  const state = () => a.locator(".ms").getAttribute("data-state");
  const legend = ".ms-ticket .ms-legend";
  // At the starting camera the Ángel's wings enter the top 130 CSS pixels.
  // Keep both translations above them, with the actual mint pin in view.
  const checkTicket = async text => {
    assert.equal(await a.innerText(legend), text);
    await a.evaluate(() => document.fonts.ready.then(() => undefined));
    assert.match(await a.locator(legend).evaluate(el => getComputedStyle(el, "::before").backgroundImage), /svg/);
    const { y, height } = await a.locator(".ms-ticket").boundingBox();
    assert(y + height < 126, `Invitation covers the Ángel at ${y + height}px`);
  };
  assert.equal(await save(a), null);
  await spawn(a);
  assert.deepEqual(await save(a), { seen: true, done: [], records: {} });
  assert.match(await a.innerText(".ms-ticket strong"), /globo/);
  await checkTicket("Busca misiones en el radar y el mapa");
  assert.equal(await a.innerText(".notice"), "");
  assert.equal(await a.locator(".ms-ticket .ms-act:visible").count(), 1);
  assert.doesNotMatch(await a.innerText(".hud"), /Nico|postal/i);
  await a.evaluate(() => { game.g.lang = "en"; game.g.emit("lang"); game.tick(8); });
  assert.match(await a.innerText(".ms-ticket strong"), /balloon/);
  await checkTicket("Find missions on the radar and map");
  await a.locator(".ms-menu summary").tap();
  assert.match(await a.innerText(".ms-menu"), /five postcards.*Grandma/);
  assert.equal(await a.locator(".ms-menu button:visible").count(), 5);
  await a.locator(".ms-stop").tap();
  await tick();
  assert.ok(await a.locator(".ms").isHidden());
  await a.evaluate(() => { game.g.focus.x -= 60; game.tick(); game.g.focus.x += 60; game.tick(); });
  assert.ok(await a.locator(".ms-ticket").isVisible());
  assert.ok(await a.locator(legend).isHidden());

  await a.keyboard.press("Enter");
  await tick();
  assert.equal(await state(), "opening");
  assert.match(await a.innerText(".notice"), /Lola Ríos/);
  await a.locator(".ms-act").tap();
  await tick();
  assert.equal(await state(), "play");
  await tick(45);
  assert.equal(await state(), "failed");
  await a.keyboard.press("Enter");
  await tick();
  assert.equal(await state(), "play");
  await a.evaluate(() => { game.g.focus = game.stories[0].stops[0]; game.tick(); });
  const checkpoint = await save(a);
  assert.equal(checkpoint.id, "reforma");
  assert.equal(checkpoint.step, 1);

  // b sat on the title while a made progress. Merely entering the city must not reset it.
  await spawn(b);
  assert.deepEqual(await save(b), checkpoint);
  assert.ok(await b.locator(legend).isHidden());
  await b.keyboard.press("q");
  await b.evaluate(() => game.tick());
  assert.ok(await b.locator(".ms").isHidden());
  await b.reload();
  await spawn(b);
  assert.ok(await b.locator(legend).isHidden());
  await b.locator(".ms-menu summary").tap();
  // Fierro and the local activities can refuse teleports. A blocked click
  // must leave the next trip free to start as soon as the player exits.
  await b.evaluate(() => { game.g.locked = true; });
  await b.getByRole("button", { name: /Retomar · Reforma/ }).tap();
  assert.equal(await b.evaluate(() => game.missions.busy()), false);
  assert.equal(await b.evaluate(() => game.g.focus.x), -54);
  assert.deepEqual(await save(b), checkpoint);
  await b.evaluate(() => { game.g.locked = false; });
  await b.getByRole("button", { name: /Retomar · Reforma/ }).tap();
  await b.evaluate(() => game.tick());
  assert.match(await b.innerText(".objective"), /2\/5.*Ahuehuete/s);
  assert.deepEqual(await save(b), checkpoint);
  await b.evaluate(() => {
    for (const stop of game.stories[0].stops.slice(1)) { game.g.focus = stop; game.tick(); }
    game.tick(6.1);
  });
  assert.match(await b.innerText(".ms-ticket"), /Álbum de Nico.*1\/5/is);
  assert.match(await b.innerText(".notice"), /Nico Luna.*postal de Lola/);
  assert.deepEqual(await save(a), { seen: true, done: ["reforma"], records: {} });
  assert.deepEqual(errors, []);
  console.log("PASS test-v32-04-welcome · ES/EN, touch, keyboard, dismiss, retry, cross-tab and reload");
} finally {
  await browser?.close();
  await server.close();
}
