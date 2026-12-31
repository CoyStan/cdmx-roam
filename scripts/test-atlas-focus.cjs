// Pass the shared Chromium browser and game URL. No server or browser is launched here.
const assert = require("node:assert/strict");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");

async function check(browser, url, cases = ["desk", "phone"], out) {
  const game = new URL(url);
  game.searchParams.set("qa", "1");
  game.searchParams.set("q", "low");
  if (out) mkdirSync(out, { recursive: true });
  for (const name of cases) {
    const mobile = name.startsWith("phone");
    const viewport = mobile ? { width:320, height:568 } : { width:1280, height:720 };
    const ctx = await browser.newContext({ viewport, screen:viewport, hasTouch:mobile, isMobile:mobile,
      locale:mobile ? "es-MX" : "en-US", reducedMotion:"reduce" });
    const page = await ctx.newPage(), errors = [];
    page.setDefaultTimeout(12000);
    page.on("pageerror", e => errors.push(e.message));
    const shot = tag => out && page.screenshot({ path:join(out, name + "-" + tag + ".jpg"), quality:84, scale:"css" });
    const press = async (key, expected) => {
      await page.keyboard.press(key);
      if (expected) assert(await page.locator(expected + ":focus").count(), key + " → " + expected);
    };
    const active = () => page.locator(".story-choice").evaluateAll(nodes =>
      nodes.findIndex(n => n.getAttribute("aria-pressed") === "true"));
    const visible = async index => {
      await page.waitForFunction(i => {
        const b = document.querySelectorAll(".story-choice")[i], bar = b.parentElement.getBoundingClientRect();
        const r = b.getBoundingClientRect();
        return b.getAttribute("aria-pressed") === "true" &&
          Math.abs(bar.left - r.left) <= 1 && Math.abs(bar.right - r.right) <= 1;
      }, index);
      const issues = await page.locator(".story-panel").evaluate(panel => {
        const button = panel.querySelector(".story-choice[aria-pressed=true]");
        const area = button.querySelector("div").firstChild.textContent;
        const failures = [];
        if (panel.querySelector("small").innerText.includes(area)) failures.push("repeated " + area);
        for (const b of [button, ...panel.querySelectorAll(".rb, .story-actions button")]) {
          const r = b.getBoundingClientRect();
          if (r.width < 44 || r.height < 44 || b.scrollWidth > b.clientWidth + 1 ||
            document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)?.closest("button") !== b) {
            failures.push(b.outerHTML.slice(0, 120));
          }
        }
        return failures;
      });
      assert.deepEqual(issues, []);
    };
    try {
      await page.addInitScript(() => localStorage.setItem("cdmx-turno-v1",
        JSON.stringify({ runs:1, bestTip:35, paid:120, bestTime:69 })));
      await page.goto(game.href, { waitUntil:"domcontentloaded" });
      await page.waitForFunction(() => window.__town?.ready && __town.g.mode === "walk" && !__town.g.paused,
        null, { timeout:100000 });
      if (mobile) await page.locator(".cdmx-radar").tap();
      else await press("Shift+g");
      await page.locator(".atlas .missions").waitFor();
      const studio = '.atlas-place[data-place="foto-roma"]';
      assert.equal(await page.locator(studio + " .card svg").count(), 1);
      const fold = page.locator(".atlas-fold"), chart = page.locator(".atlas .chart");
      const initial = await chart.boundingBox();
      const checkFold = async hidden => {
        assert.equal(await fold.getAttribute("aria-expanded"), String(!hidden));
        assert.equal(await page.locator(".atlas .cards").isHidden(), hidden);
        const now = await chart.boundingBox();
        const edge = mobile ? "height" : "width";
        assert(hidden ? now[edge] > initial[edge] + 100 : Math.abs(now[edge] - initial[edge]) < 1);
      };
      const preview = async () => {
        assert.equal(await page.locator(".atlas-target b").innerText(), "Foto Roma");
        assert.equal(await page.locator(studio+" .card").getAttribute("aria-pressed"), "true");
        assert(await page.evaluate(() => __town.g.paused && !__town.nav.snapshot.destination));
        assert(await page.locator(".atlas-target button").evaluateAll(buttons =>
          buttons.length === 3 && buttons.every(b => {
            const r = b.getBoundingClientRect();
            return r.width >= 44 && r.height >= 44 && b.scrollWidth <= b.clientWidth + 1 &&
              b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
          })));
      };
      if (mobile) {
        await fold.tap();
        await checkFold(true);
        await shot("folded");
        await fold.tap();
        await checkFold(false);
        await page.locator(studio+" .card").tap();
        await preview();
        await shot("preview");
        for (const [width,height] of [[568,320],[844,390],[320,568]]) {
          await page.setViewportSize({width,height});
          await page.waitForFunction(() => {
            const w = document.querySelector(".atlas .side").clientWidth;
            return Math.abs(document.querySelector(".atlas .chart").clientWidth - innerWidth + (w === innerWidth ? 0 : w)) < 1;
          });
          await preview();
          await shot("preview-" + width);
        }
        await page.locator(".atlas-target .gps-route").tap();
        await page.waitForFunction(() => !__town.g.paused && __town.nav.snapshot.destination?.id === "foto-roma");
        await page.locator(".cdmx-radar").tap();
        await page.locator(".atlas .gps-cancel").tap();
        await page.waitForFunction(() => !__town.nav.snapshot.destination);
        await page.locator(".atlas .missions").tap();
        const total = await page.locator(".story-choice").count();
        const start = await active();
        const next = ".story-strip > button:last-child", prev = ".story-strip > button:first-child";
        await visible(start);
        for (let n = 1; n <= total; n++) {
          await page.locator(next).tap();
          await visible((start+n) % total);
        }
        await page.locator(prev).tap();
        const before = (start+total-1) % total;
        await visible(before);
        // Send a genuine horizontal swipe to the strip, with no synthetic DOM scroll.
        const b = await page.locator(".story-list").boundingBox();
        const cdp = await ctx.newCDPSession(page);
        try {
          for (const fraction of [.88, .76, .63, .50, .37, .24, .12]) {
            await cdp.send("Input.dispatchTouchEvent", { type:fraction === .88 ? "touchStart" : "touchMove",
              touchPoints:[{ id:1, x:b.x+b.width*fraction, y:b.y+b.height/2 }] });
            await page.waitForTimeout(24);
          }
          await cdp.send("Input.dispatchTouchEvent", { type:"touchEnd", touchPoints:[] });
        } finally { await cdp.detach(); }
        await visible(start);
        await shot("swipe");
        for (const [width,height] of [[568,320],[844,390],[390,844]]) {
          await page.setViewportSize({width,height});
          await visible(start);
          await shot("rotate-" + width);
        }
        await page.locator(".story-choice").first().tap();
        await visible(0);
        await page.locator(".story-actions .gps-route").tap();
      } else {
        await press("Shift+Tab", ".zoomers button:last-child");
        await press("Shift+Tab", ".zoomers button:nth-child(2)");
        await press("Shift+Tab", ".zoomers button:first-child");
        await press("Enter", ".zoomers button:first-child");
        await press("Tab", ".zoomers button:nth-child(2)");
        await press("Enter", ".zoomers button:nth-child(2)");
        await press("Tab", ".zoomers button:last-child");
        await press("Tab", ".atlas .head .x");
        await press("Tab", ".atlas-fold");
        await press("Enter", ".atlas-fold");
        await checkFold(true);
        await shot("folded");
        await press("Enter", ".atlas-fold");
        await checkFold(false);
        await press("Tab", ".map-layers .destinations");
        await press("Tab", ".map-layers .missions");
        await press("Tab", ".atlas-place:first-child .card");
        await press("ArrowDown", ".atlas-place:nth-child(2) .card");
        await press("ArrowRight", ".atlas-place:nth-child(2) .gps-route");
        await press("End", studio + " .gps-route");
        await press("ArrowDown", ".atlas-place:first-child .gps-route");
        await press("ArrowUp", studio + " .gps-route");
        await press("ArrowLeft", studio + " .card");
        await shot("studio");
        await page.keyboard.down("Enter");
        await page.keyboard.down("Enter");
        await page.keyboard.up("Enter");
        await preview();
        assert(await page.locator(".atlas-target .atlas-go:focus").count());
        await shot("preview");
        await press("Tab", ".atlas-target .gps-route");
        await press("Escape", studio + " .card");
        assert(await page.locator(".atlas-target").isHidden());
        await press("Tab", studio + " .gps-route");
        await press("Tab", ".atlas .journal-toggle");
        await press("Shift+Tab", studio + " .gps-route");
        await press("Home", ".atlas-place:first-child .gps-route");
        await press("Shift+Tab", ".atlas-place:first-child .card");
        await press("Shift+Tab", ".map-layers .missions");
        await press("Enter");
        await press("Tab", ".story-choice[aria-pressed=true]");
        await press("End", ".story-choice:last-child[aria-pressed=true]");
        await press("ArrowRight", ".story-choice:first-child[aria-pressed=true]");
        await press("ArrowLeft", ".story-choice:last-child[aria-pressed=true]");
        await press("Home", ".story-choice:first-child[aria-pressed=true]");
        await press("Tab", ".story-actions .atlas-go");
        await press("Tab", ".story-actions .gps-route");
        assert.equal(await page.evaluate(() => __town.nav.snapshot.destination), null);
        await shot("keyboard");
        await press("Enter");
      }
      await page.waitForFunction(() => !__town.g.paused && __town.nav.snapshot.destination?.id === "story-start-reforma");
      assert.deepEqual(errors, []);
      console.log(name, "PASS atlas focus and GPS");
    } catch (e) {
      await shot("failure");
      throw e;
    } finally { await ctx.close(); }
  }
}
module.exports = {check};
