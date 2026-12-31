// Reuse the caller's Playwright browser. Each case gets an isolated full
// collection shared between the original discoveries key and passport save.
const assert = require("node:assert/strict");
const { mkdirSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { gunzipSync } = require("node:zlib");

async function check(browser, url, cases = ["desk", "phone"], out) {
  const game = new URL(url);
  game.searchParams.set("qa", "1");
  game.searchParams.set("q", "low");
  const manifest = join(__dirname, "../public/world/landmark_manifest.json.gz");
  const ids = JSON.parse(gunzipSync(readFileSync(manifest))).landmarks.map(p => p.id);
  if (out) mkdirSync(out, { recursive: true });
  for (const name of cases) {
    const mobile = name.startsWith("phone");
    const viewport = mobile ? { width:320, height:568 } : { width:1280, height:720 };
    const ctx = await browser.newContext({ viewport, screen:viewport, isMobile:mobile, hasTouch:mobile,
      locale:mobile ? "es-MX" : "en-US", reducedMotion:"reduce" });
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    const book = page.locator(".cdmx-passport[open]");
    const shot = tag => out && page.screenshot({ path:join(out, name + "-passport-" + tag + ".jpg"), quality:86, scale:"css" });
    const press = async (key, focus) => {
      await page.keyboard.press(key);
      if (focus) assert.equal(await book.locator(focus + ":focus").count(), 1, key + " → " + focus);
    };
    const layout = async () => {
      const issues = await book.evaluate(dialog => {
        const bad = [];
        for (const n of [dialog, ...dialog.querySelectorAll(".head,.pp-guide,.pp-results,.pp-card button")]) {
          const r = n.getBoundingClientRect();
          if (n.scrollWidth > n.clientWidth + 2 ||
            (n.tagName === "BUTTON" && (r.width < 44 || r.height < 44 || !n.getAttribute("aria-label"))))
            bad.push([n.className, r.width, r.height, n.innerText.slice(0, 50)]);
        }
        return bad.slice(0, 5);
      });
      assert.deepEqual(issues, []);
    };
    try {
      await page.addInitScript(ids => {
        localStorage.setItem("cdmx-turno-v1", JSON.stringify({ runs:1, bestTip:35, paid:120, bestTime:69 }));
        localStorage.setItem("cdmx_roam_passport_v2", JSON.stringify(ids.slice(0, 125)));
        localStorage.setItem("cdmx-discoveries-v2", JSON.stringify(ids.slice(125)));
      }, ids);
      await page.goto(game.href, { waitUntil:"domcontentloaded" });
      await page.waitForFunction(() => window.__town?.ready && __town.g.mode === "walk" && !__town.g.paused,
        null, { timeout:100000 });
      if (mobile) {
        await page.locator(".cdmx-radar").tap();
        await page.locator(".atlas .journal-toggle").tap();
      } else await press("l");
      await book.waitFor();
      assert.equal(await book.locator(".pp-count strong").innerText(), "250 / 250");
      assert.equal(await book.locator(".pp-found").count(), ids.length);
      assert(await book.locator(".pp-surprise").isDisabled());
      assert.equal(await book.locator(".pp-card button[tabindex='0']").count(), 2);
      assert.equal(await book.locator(".pp-legend").count(), 1);
      await layout();
      await shot("complete");
      if (mobile) {
        await page.setViewportSize({ width:568, height:320 });
        await layout();
        await shot("land");
        await page.setViewportSize(viewport);
      } else {
        const first = ".pp-card[data-index='0'] ";
        await press("Tab", ".pp-tools input");
        await press("Tab", ".pp-tools select:first-of-type");
        await press("Tab", ".pp-tools select:last-of-type");
        await press("Tab", first + ".pp-site");
        await press("ArrowRight", first + ".gps-route");
        await press("ArrowRight", ".pp-card[data-index='1'] .pp-site");
        await press("ArrowLeft", first + ".gps-route");
        await press("ArrowLeft", first + ".pp-site");
        await press("ArrowDown", ".pp-card[data-index='2'] .pp-site");
        await press("ArrowUp", first + ".pp-site");
        await press("End", ".pp-card[data-index='249'] .pp-site");
        await press("Tab", ".pp-card[data-index='249'] .gps-route");
        await shot("end");
        await press("Home", first + ".gps-route");
        await press("Shift+Tab", first + ".pp-site");
      }
      const search = book.locator(".pp-tools input");
      await search.fill("Cibe");
      await press("l", ".pp-tools input"); // The passport shortcut must leave search input alone.
      await search.fill("Cibeles");
      assert.equal(await book.locator(".pp-card").count(), 1);
      assert.equal(await page.evaluate(() => __town.nav.snapshot.destination), null);
      const route = book.locator(".pp-card .gps-route");
      if (mobile) await route.tap();
      else {
        await route.focus();
        await press("Enter");
      }
      await page.waitForFunction(() => !__town.g.paused && /Cibeles/.test(__town.nav.snapshot.destination?.name));
      await press("l");
      await book.waitFor();
      assert(await book.locator(".gps-status").isVisible());
      await layout();
      await shot("route");
      await press("Escape");
      assert.equal(await page.evaluate(() => __town.g.paused), false);
      await page.waitForFunction(() => !document.querySelector(".cdmx-passport .pp-card"));
      assert.deepEqual(errors, []);
      console.log(name, "PASS passport 250 stamps, focus, filters and GPS");
    } catch (error) {
      await shot("failure");
      throw error;
    } finally { await ctx.close(); }
  }
}
module.exports = { check };
