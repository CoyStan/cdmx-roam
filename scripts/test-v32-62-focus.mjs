// Keep keyboard access through loading, closed sections, disabled rows and the first Garage visit.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { bench } from "./bench.mjs";

process.env.VITE_FIERRO_API = "";
const port = 4672, host = "127.0.0.1", origin = "http://" + host + ":" + port;
const app = await createServer({ cacheDir: ".cache/vite-focus-" + port, logLevel: "error",
  server: { host, port, strictPort: true, hmr: false, watch: null } });
let browser;
const boot = Promise.withResolvers();
try {
  await app.listen();
  browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ locale: "es-MX", viewport: { width: 1280, height: 720 }, reducedMotion: "reduce" });
  const errors = [], thumbs = new Set();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.includes("/v1/")) {
      errors.push(url.href);
      return route.abort();
    }
    if (url.pathname.endsWith("/world/world.json")) {
      await boot.promise;
    }
    if (/\/vehicles\/[^/]+\.webp$/.test(url.pathname)) thumbs.add(url.pathname);
    return route.continue();
  });
  await page.addInitScript(bench);
  await page.addInitScript(() => { window.__bench.draw = false; });
  const key = name => page.keyboard.press(name);
  const loc = s => page.locator(s);
  const held = page.waitForRequest(req => new URL(req.url()).pathname.endsWith("/world/world.json"));
  await page.goto(origin + "/cdmx-roam/?q=low&only=player,driving", { waitUntil: "domcontentloaded" });
  await loc(".title .credit").waitFor();
  await held;
  assert.equal(await loc(".title.live").count(), 0);
  await loc(".title .credit").click();
  await loc(".credits :focus").waitFor();
  boot.resolve();
  await loc(".title.live").waitFor({ timeout: 90000 });
  // Allow the delayed title focus to run after the sheet has been opened.
  await page.waitForTimeout(350);
  assert(await loc(".credits :focus").count(), "loading took focus away from Credits");
  await key("Tab");
  assert(await loc(".credits :focus").count());
  await key("Escape");
  await loc(".title .start").click();
  await page.waitForFunction(() => __town.g.mode === "walk" && !document.body.classList.contains("iris-open"));
  const images = await page.evaluate(async () => (await import("./src/drive/catalog.ts")).CATALOG.map(v => v.thumb));
  const downloads = images.filter(file => !file.startsWith("data:"));
  assert(downloads.length >= 6);
  const requested = () => downloads.filter(file => thumbs.has("/cdmx-roam/" + file));
  assert.deepEqual(requested(), [], "unused Garage cards downloaded before opening");
  console.log("PASS Credits kept focus and Garage downloads stayed deferred");

  async function tabLoop(reverse) {
    const start = await page.evaluate(() => (window.initial = document.activeElement).className);
    assert(start.includes("first"));
    const seen = new Set();
    for (let i = 0; i < 100; i++) {
      await key(reverse ? "Shift+Tab" : "Tab");
      const active = await page.evaluate(() => {
        const panel = document.querySelector(".pause"), el = document.activeElement;
        if (!panel.contains(el) || el.matches(":disabled") || !el.getClientRects().length) return null;
        return { index: [...panel.querySelectorAll("*")].indexOf(el), end: el === window.initial, help: el.matches(".help summary") };
      });
      assert(active, "focus left Pause or landed on an inaccessible item");
      assert(!seen.has(active.index), "keyboard stalled on the same control");
      seen.add(active.index);
      if (active.help) seen.add("help");
      if (active.end) break;
    }
    assert(seen.has("help") && seen.size < 100, "Controls unreachable or navigation did not wrap");
    return seen;
  }
  await key("Escape");
  await loc(".pause .first:focus").waitFor();
  assert.equal(await loc(".ms-menu[open]").count(), 0);
  assert.deepEqual(await tabLoop(false), await tabLoop(true));
  await key("Escape");
  await key("c");
  await loc(".garage .ridecard:focus").waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll(".ridecard img")].every(img => img.complete && img.naturalWidth > 0));
  assert.deepEqual(requested(), downloads);
  const cards = await loc(".garage .ridecard").count();
  assert.equal(cards, images.length);
  await key("Enter");
  await page.waitForFunction(() => __town.g.mode === "drive");
  await key("Escape");
  await loc(".pause .first:focus").waitFor();
  await loc(".ms-menu summary").click();
  assert(await loc(".ms-menu[open]").count());
  assert(await loc(".pause button:disabled").count());
  await loc(".pause .first").focus();
  assert.deepEqual(await tabLoop(false), await tabLoop(true));
  await key("Escape");
  await key("c");
  await loc(".garage .ridecard.on:focus").waitFor();
  assert.equal(await loc(".garage .ridecard").count(), cards);
  assert.deepEqual(errors, []);
  console.log("PASS both Tab directions, closed and expanded Missions, disabled entries, Garage re-entry", cards);
} finally {
  boot.resolve();
  await browser?.close();
  await app.close();
}
