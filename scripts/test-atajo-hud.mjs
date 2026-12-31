// node scripts/test-atajo-hud.mjs
// Exercise the real HUD and translations. Layout belongs to the browser suite.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

globalThis.matchMedia = () => ({ matches: false });
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (id.endsWith(".css")) return { shortCircuit: true, url: "data:text/javascript," };
    return next(id.startsWith(".") && !id.endsWith(".ts") ? id + ".ts" : id, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith(".ts")) return next(url, ctx);
    const file = new URL(url);
    const source = transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { raceHud } = await import("../src/atajo/hud.ts");
const { courses } = await import("../src/atajo/course.ts");
const { luzTimes } = await import("../src/atajo/pace.ts");
const { createRun, outcome } = await import("../src/atajo/rules.ts");
const { el, setLang } = await import("../src/ui/dom.ts");
hooks.deregister();

class Element {
  constructor(tag) { this.tag = tag; }
  children = [];
  dataset = {};
  classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
  setAttribute(k, v) { this[k] = v; }
  removeAttribute(k) { delete this[k]; }
  append(...kids) { this.children.push(...kids.filter(k => typeof k !== "string")); }
  replaceChildren() { this.children = []; }
  before() {}
  get lastElementChild() { return this.children.at(-1); }
  querySelector(selector) {
    if (selector === "path" && this.innerHTML) return new Element("path");
    for (const child of this.children) {
      if (selector === child.tag || selector === "." + child.className) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
  }
}

function fixture(lang) {
  globalThis.document = { createElement: tag => new Element(tag), documentElement: {} };
  const root = el("", "div", el("hud"));
  document.getElementById = id => id === "ui" && root;
  setLang(lang);
  const hud = raceHud({ lang, speed: 35 }, {});
  const run = createRun();
  const get = name => root.querySelector(".aj-" + name);
  function drive(s, branch = null) {
    const next = branch ? 2 : Number(s >= courses.cut.gates[0].s);
    hud.update({ ...run, s, branch, next }, 3, false, undefined, 0);
  }
  function finish(time, options = {}) {
    const best = { finish: time, split: 25 };
    hud.update(run, time, false, {
      ...best, best, branch: "avenue", outcome: outcome(time, luzTimes.finish),
      record: true, sessionOnly: false, attempt: 0, spilled: 0, ...options,
    }, 0);
    assert.equal(get("result").hidden, false);
  }
  return { get, drive, finish };
}

test("Clear Orizaba before suggesting the shortcut and stop suggesting it inside Córdoba", () => {
  const { drive, get } = fixture("en");
  const street = get("cue").querySelector("span"), fork = courses.cut.forkS;
  drive(35);
  assert.equal(get("guide").hidden, false);
  assert.equal(street.textContent, "To Córdoba");
  assert.ok(get("brake").hidden);
  drive(70);
  assert.equal(get("brake").hidden, false);
  assert.equal(street.textContent, "Avenue or shortcut");
  assert.equal(get("brake").textContent, "Shortcut on the right");
  drive(fork - 35);
  assert.equal(get("brake").textContent, "Brake to turn right");
  for (const s of [fork, fork + 10]) { drive(s); assert.ok(get("guide").hidden); }
  drive(courses.cut.gates[1].s + 1, "cut");
  assert.equal(get("guide").hidden, false);
  assert.equal(street.textContent, "Chiapas");
  drive(courses.avenue.gates[1].s + 1, "avenue");
  assert.equal(street.textContent, "Oranges");
});

test("Two records name each route and compare only against the same route", () => {
  const { get, finish } = fixture("es");
  finish(52.51, { branch: "cut", otherBest: { finish: 50.66 } });
  assert.equal(get("personal").hidden, false);
  assert.equal(get("other").hidden, false);
  assert.equal(get("personal").textContent, "Atajo · primer tiempo");
  assert.equal(get("other").textContent, "Avenida · récord 0:50.66");
  finish(49.90, { previous: { finish: 50.60 }, otherBest: { finish: 50.57 } });
  assert.equal(get("personal").textContent, "Avenida · −0.70 s");
  assert.equal(get("other").textContent, "Atajo · récord 0:50.57");
});

test("A narrow loss takes priority over spilled oranges", () => {
  const { get, finish } = fixture("en");
  for (const gap of [.01, .75]) {
    finish(luzTimes.finish + gap, { spilled: 1 });
    assert.ok(get("reply").textContent.includes("That was close. Again?"));
  }
  finish(luzTimes.finish + .76, { spilled: 1 });
  assert.ok(get("reply").textContent.includes("orange juice"));
});

test("Only a win offers the night race in the Zócalo", () => {
  for (const [lang, label] of [["es", "Carrera nocturna"], ["en", "Night race"]]) {
    const { get, finish } = fixture(lang);
    finish(luzTimes.finish - 1);
    assert.equal(get("lead").hidden, false);
    assert.equal(get("lead").querySelector("span").textContent, label + " · Zócalo");
    for (const gap of [0, 1]) { finish(luzTimes.finish + gap); assert.ok(get("lead").hidden); }
  }
});
