// Node 22. Each book import represents a new browser tab with its own
// caches and the same origin's saved data. No renderer or server required.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/turno/portfolio/", import.meta.url);
registerHooks({
  load(url, context, next) {
    if (!url.startsWith(src.href)) return next(url, context);
    const file = new URL(url);
    const source = transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { format: "module", source, shortCircuit: true };
  },
});
const { commission, hello, invitation, jobs, monday, title } = await import(new URL("copy.ts", src));

let tabId = 0;
const openTab = () => import(new URL("book.ts?tab=" + ++tabId, src));
const key = "cdmx-fotoroma-v1", veraKey = key + "-vera";
const prefix = "data:image/jpeg;base64,";
// Small distinct JPEG markers stand in for shots. This suite never decodes pixels.
const first = prefix + "/9j/2Q==", second = prefix + "/9j//gADQf/Z";
const old = [
  ["cdmx-stories-v1", JSON.stringify({ id: "centro", step: 2, done: ["reforma"] })],
  ["cdmx-turno-v1", JSON.stringify({ runs: 1, paid: 120, bestTip: 35, bestTime: 69 })],
  ["cdmx-turno-foto-v1", second],
];

function origin(t) {
  const disk = new Map(old);
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const storage = {
    mode: "normal", disk,
    getItem(k) {
      if (this.mode === "blocked") throw new DOMException("Private", "SecurityError");
      return disk.get(k) ?? null;
    },
    setItem(k, v) {
      if (this.mode === "blocked") throw new DOMException("Private", "SecurityError");
      if (this.mode === "full" || (this.mode === "photos" && k !== key) || (this.mode === "metadata" && k === key))
        throw new DOMException("Full", "QuotaExceededError");
      disk.set(k, String(v));
    },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
    for (const [name, value] of old) assert.equal(disk.get(name), value, "preserve " + name);
  });
  return storage;
}

await test("one paid series in order, with reload, cancellation and an optional retake", async t => {
  const { disk } = origin(t);
  const a = await openTab();
  assert.deepEqual(a.sequence, ["vera", "lola", "tere", "studio"]);
  assert.equal(a.nextJob(a.readBook()), "vera");
  assert.equal(a.assign("lola"), false);
  assert.equal(a.submit("tere", 1, true, second), undefined);
  assert(!disk.has(key));
  assert(a.assign("vera"));
  const b = await openTab();
  assert.equal(b.readBook().active, "vera");
  b.assign();
  assert.equal(a.readBook().active, undefined);
  assert.equal(b.paid(b.readBook()), 0);
  for (const [id, amount] of [["vera", 100], ["lola", 150], ["tere", 200]]) {
    assert.equal(b.nextJob(b.readBook()), id);
    assert(b.assign(id));
    const result = b.submit(id, 1, false, id === "lola" ? second : first);
    assert.equal(result.added, amount);
    assert.equal(result.book.active, undefined);
    assert.equal(result.book.pages[id].pick, 1);
    assert.equal(a.paid(a.readBook()), b.paid(result.book));
  }
  assert.equal(b.nextJob(b.readBook()), "studio");
  assert.equal(b.submit("studio", 1, true, second), undefined, "must select a lead");
  assert.equal(b.submit("studio", 1, true, second, "lola").added, 350);
  const c = await openTab();
  assert.equal(c.nextJob(c.readBook()), undefined);
  assert.equal(c.paid(c.readBook()), 800);
  assert.equal(c.windowPrint(), second);
  const revision = c.printVersion(), saved = disk.get(key);
  c.exhibit("vera");
  assert(c.printVersion() > revision);
  assert.equal(c.windowPrint(), first);
  assert.equal(a.windowPrint(), second, "self-timer preview stays in one tab");
  c.exhibit();
  assert.equal(c.windowPrint(), second);
  assert.equal(disk.get(key), saved, "cancelling the preview must leave the window unchanged");
  for (const id of c.prints) {
    assert(c.assign(id));
    assert.equal(c.submit(id, 0, true, first).added, 25);
    assert.equal(c.submit(id, 1, false, second).added, 0);
    assert.equal(c.submit(id, 0, true, first).added, 0);
  }
  assert.equal(c.windowPrint(), first, "a new negative follows the selected lead");
  assert.equal(c.submit("studio", 0, true, second, "tere").added, 0);
  assert.equal(a.readBook().lead, "tere");
  assert.equal(a.paid(a.readBook()), 875);
});

await test("a broken roll stops at the first invalid entry and ignores invented earnings", async t => {
  const { disk } = origin(t), a = await openTab();
  disk.set(key, "{broken");
  assert.equal(a.paid(a.readBook()), 0);
  const page = { pick: 0, revision: "x", best: true };
  const pages = { vera: page, lola: page, tere: page, studio: page };
  for (const lola of [null, { ...page, pick: 2 }, { ...page, revision: "a".repeat(49) }]) {
    disk.set(key, JSON.stringify({ pages: { ...pages, lola }, active: "tere", lead: "vera", paid: 9000 }));
    const book = a.readBook();
    assert.equal(a.paid(book), 125);
    assert.equal(a.nextJob(book), "lola");
    assert.equal(book.active, undefined);
    assert.equal(book.lead, undefined);
    assert.equal(a.available(book, "studio"), false);
  }
  disk.set(key, JSON.stringify({ pages, lead: "studio" }));
  assert.equal(a.paid(a.readBook()), 875, "the self-timer never gets a timing bonus");
  assert(a.prints.includes(a.readBook().lead));
});

await test("the live window advances while Mom and the self-portrait remember the original print", async t => {
  const { disk } = origin(t), a = await openTab();
  for (const id of a.prints) a.submit(id, 1, false, first);
  assert(!a.changedSinceSitting(a.readBook()));
  assert.equal(a.submit("studio", 0, false, first, "studio"), undefined);
  const { book } = a.submit("studio", 0, false, first, "tere");
  const original = { pick: 1, revision: book.pages.tere.revision };
  assert.deepEqual(book.sitting, original, "remember Tere’s choice, independent of the player’s pose");
  assert.deepEqual(JSON.parse(disk.get(key)).sitting, original);
  assert(!a.changedSinceSitting(book));
  const b = await openTab();
  b.submit("vera", 0, false, second);
  assert(!b.changedSinceSitting(b.readBook()), "a different print has no effect on the portrait");
  b.assign("tere");
  b.submit("tere", 0, true, second);
  const updated = a.readBook();
  assert.equal(updated.lead, "tere");
  assert.equal(a.windowPrint(), second);
  assert.equal(a.readPrint("studio"), first);
  assert.deepEqual(updated.sitting, original);
  assert(a.changedSinceSitting(updated));
  assert.notDeepEqual(monday(updated.lead, updated.sitting.pick), monday(updated.lead, updated.pages.tere.pick));
  a.submit("tere", 1, false, first);
  assert(a.changedSinceSitting(b.readBook()), "same framing choice still has a new revision");
  assert(b.assign("studio"));
  const c = await openTab();
  assert.deepEqual(c.readBook().sitting, original);
  const reshot = c.submit("studio", 1, false, second, "vera");
  assert.equal(reshot.added, 0);
  assert.deepEqual(a.readBook().sitting, { pick: 0, revision: reshot.book.pages.vera.revision });
  assert.equal(b.readBook().lead, "vera");
  assert(!c.changedSinceSitting(c.readBook()));
});

await test("a retake in another tab during the countdown does not rewrite the preview", async t => {
  origin(t);
  const a = await openTab(), b = await openTab();
  for (const id of a.prints) a.submit(id, 1, false, first);
  const before = a.readBook().pages.lola;
  a.exhibit("lola");
  assert.equal(a.windowPrint(), first);
  b.submit("lola", 0, true, second);
  const { book } = a.submit("studio", 0, false, first, "lola");
  assert.deepEqual(book.sitting, { pick: 1, revision: before.revision });
  assert(a.changedSinceSitting(book));
  a.exhibit();
  assert.equal(a.windowPrint(), second);
  assert.deepEqual(b.readBook().sitting, book.sitting);
  a.exhibit("lola");
  assert.equal(a.windowPrint(), second);
  a.exhibit();
  b.submit("lola", 1, false, first);
  a.submit("studio", 1, false, second, "lola");
  assert(!a.changedSinceSitting(a.readBook()), "cancelling a preview clears its original caption");
});

await test("legacy and malformed sitting records fall back to the validated lead before a retake", async t => {
  const { disk } = origin(t), a = await openTab();
  const pages = Object.fromEntries(a.sequence.map(id => [id, { pick: 0, revision: "old-" + id, best: false }]));
  const original = { pick: 0, revision: "old-lola" };
  for (const sitting of [undefined, null, "x", {}, { pick: 2, revision: "x" }, { pick: 1, revision: "old-lola" },
    { pick: 1, revision: "" }, { pick: 1, revision: "bad|token" }, { pick: 1, revision: "a".repeat(49) }]) {
    const saved = JSON.stringify({ pages, lead: "lola", sitting });
    disk.set(key, saved);
    const book = a.readBook();
    assert.deepEqual(book.sitting, original);
    assert(!a.changedSinceSitting(book));
    assert.equal(disk.get(key), saved, "loading a legacy roll must not write storage");
    a.submit("lola", 1, false, second);
    const b = await openTab();
    assert.deepEqual(b.readBook().sitting, original);
    assert(b.changedSinceSitting(b.readBook()));
  }
  disk.set(key, JSON.stringify({ pages, lead: "studio", sitting: { pick: 1, revision: "other" } }));
  assert.deepEqual(a.readBook().sitting, { pick: 0, revision: "old-vera" });
  disk.set(key, JSON.stringify({ pages: { vera: pages.vera }, lead: "vera", sitting: original }));
  assert.equal(a.readBook().sitting, undefined, "no sitting without a self-portrait");
});

await test("a failed retake keeps the accepted picture, caption and previous earnings", async t => {
  const { disk } = origin(t), a = await openTab();
  a.submit("vera", 0, false, first);
  const accepted = disk.get(veraKey), page = a.readBook().pages.vera;
  for (const invalid of [undefined, "", "data:,", "https://example.invalid/a.jpg", "data:image/png;base64,AAAA",
    first + "A".repeat(900000), prefix]) {
    assert(a.assign("vera"));
    const { added, book } = a.submit("vera", 1, true, invalid);
    assert.equal(added, 0);
    assert.deepEqual(book.pages.vera, page);
    assert.equal(a.readBook().active, undefined);
    assert.equal(a.paid(book), 100);
    assert.equal(a.readPrint("vera"), first);
    assert.equal(disk.get(veraKey), accepted);
    disk.set(veraKey, book.pages.vera.revision + "|" + invalid);
    assert.equal(a.readPrint("vera"), undefined, "validate persisted data too");
    disk.set(veraKey, accepted);
    assert.equal(a.nextJob(a.readBook()), "lola", "an unavailable camera cannot block the story");
  }
  assert.equal(a.submit("vera", 1, true, second).added, 25, "a real retake can still earn the bonus");
  assert.equal(a.submit("lola", 0, true, undefined).added, 150, "continue without a first JPEG for the base fee");
  assert.equal(a.readPrint("lola"), undefined);
  assert.equal(a.submit("lola", 1, true, undefined).added, 0);
  assert.equal(a.submit("lola", 1, true, second).added, 25);
  a.submit("tere", 0, false, first);
  const studio = a.submit("studio", 1, false, first, "vera").book;
  a.assign("studio");
  assert.equal(a.submit("studio", 0, false, undefined, "tere").added, 0);
  const b = await openTab();
  assert.deepEqual(b.readBook(), studio, "a failed self-timer cannot change Mom’s reply or the window");
  assert.equal(b.readPrint("studio"), first);
  assert.equal(b.windowPrint(), second);
});

await test("private browsing keeps the window, fees and reprints alive in the current page", async t => {
  const store = origin(t);
  store.mode = "blocked";
  const a = await openTab();
  for (const id of a.sequence) {
    assert(a.assign(id));
    a.submit(id, 1, true, first, id === "studio" ? "tere" : undefined);
    assert(a.temporary(id));
    assert.equal(a.readPrint(id), first);
  }
  assert.equal(a.paid(a.readBook()), 875);
  assert.equal(a.windowPrint(), first);
  assert.equal(a.submit("tere", 0, false, second).added, 0);
  assert.equal(a.windowPrint(), second);
  assert.equal((await openTab()).readPrint("tere"), undefined);
  assert.deepEqual(store.disk, new Map(old));
});

await test("a quota-limited reprint never returns the old image after a reload", async t => {
  const store = origin(t), a = await openTab();
  a.submit("vera", 1, false, first);
  const previous = store.disk.get(veraKey);
  store.mode = "photos";
  a.submit("vera", 0, true, second);
  assert.equal(a.readPrint("vera"), second);
  assert(a.temporary("vera"));
  assert.equal(store.disk.get(veraKey), previous);
  const b = await openTab();
  assert.equal(b.paid(b.readBook()), 125);
  assert.equal(b.readPrint("vera"), undefined);
  store.mode = "normal";
  b.submit("vera", 1, false, first);
  assert.equal(a.readPrint("vera"), first);
  assert.equal(a.temporary("vera"), false, "a superseded memory copy cannot mark the new print temporary");
});

await test("a failed metadata write keeps the previous saved print and its caption together", async t => {
  const store = origin(t), a = await openTab();
  a.submit("vera", 0, false, first);
  const persisted = new Map(store.disk);
  store.mode = "metadata";
  a.submit("vera", 1, true, second);
  assert.equal(a.readPrint("vera"), second);
  assert.equal(a.readBook().pages.vera.pick, 1);
  assert(a.temporary("vera"));
  assert.deepEqual(store.disk, persisted);
  const b = await openTab();
  assert.equal(b.readPrint("vera"), first);
  assert.equal(b.readBook().pages.vera.pick, 0);
  assert.equal(b.paid(b.readBook()), 100);
});

await test("independent tabs preserve later jobs, bonuses and revision boundaries", async t => {
  origin(t);
  const a = await openTab(), b = await openTab();
  const before = a.submit("vera", 1, false, first).book;
  b.submit("lola", 1, true, first);
  assert.equal(a.submit("vera", 0, true, second).added, 25);
  assert.equal(b.readPrint("vera", before), undefined, "old metadata cannot name a different print");
  assert.equal(b.readPrint("vera"), second);
  assert.equal(b.readPrint("lola"), first);
  assert.equal(b.paid(b.readBook()), 300);
  assert.equal(b.nextJob(b.readBook()), "tere");
});

await test("a tab recovering from a blocked save cannot erase another tab's paid jobs", async t => {
  const store = origin(t), a = await openTab(), b = await openTab();
  store.mode = "full";
  a.assign("vera");
  a.submit("vera", 0, false, first);
  assert.equal(a.readPrint("vera"), first);
  assert(!store.disk.has(key));
  store.mode = "normal";
  b.submit("vera", 1, true, second);
  b.submit("lola", 0, true, second);
  a.assign();
  const c = await openTab();
  assert.equal(c.paid(c.readBook()), 300);
  assert.equal(c.readPrint("vera"), second);
  assert.equal(c.readPrint("lola"), second);
  assert.equal(c.nextJob(c.readBook()), "tere");
});

await test("merging a newer saved negative retains the offline bonus and extra frame", async t => {
  const store = origin(t), a = await openTab(), b = await openTab();
  store.mode = "full";
  a.submit("vera", 0, true, first);
  a.submit("lola", 1, false, first);
  store.mode = "normal";
  b.submit("vera", 1, false, second);
  assert(a.assign("tere"));
  const saved = b.readBook();
  assert.equal(saved.active, "tere");
  assert.equal(saved.pages.vera.pick, 1);
  assert.equal(saved.pages.vera.best, true);
  assert.equal(saved.pages.lola.pick, 1);
  assert.equal(b.paid(saved), 275);
  assert.equal(a.readPrint("vera"), second);
  assert.equal(a.readPrint("lola"), first);
  assert.equal(a.temporary("vera"), false);
  assert.equal(a.temporary("lola"), true);
});

await test("a quota merge keeps the sitting attached to the winning studio portrait", async t => {
  const store = origin(t), a = await openTab(), b = await openTab();
  for (const id of a.prints) a.submit(id, 1, false, first);
  store.mode = "full";
  const offline = a.submit("studio", 0, false, second, "lola").book;
  assert.equal(a.submit("studio", 1, false, "", "vera").added, 0);
  assert.equal(a.readPrint("studio"), second);
  store.mode = "normal";
  b.submit("lola", 0, true, second);
  assert.deepEqual(a.readBook().sitting, offline.sitting);
  assert(a.changedSinceSitting(a.readBook()));
  const saved = b.submit("studio", 1, false, first, "tere").book;
  assert.deepEqual(a.readBook().sitting, saved.sitting);
  assert.equal(a.readBook().lead, "tere");
  assert(!a.changedSinceSitting(a.readBook()));
  assert.equal(a.readPrint("studio"), first);
});

await test("bilingual story branches respect prior missions, the skipped Vocho and six endings", () => {
  const callbacks = [["vera", "roma"], ["lola", "reforma"], ["tere", "taxi"], ["tere", "centro"], ["studio", "night"]];
  for (const lang of ["es", "en"]) {
    assert(title[lang].trim() && commission[lang].includes("Foto Roma"));
    assert.match(invitation(true)[lang], /Vocho|Beetle/);
    assert.doesNotMatch(invitation(false)[lang], /Vocho|Beetle/);
    assert.equal(new Set(Object.values(jobs).map(job => job.title[lang])).size, 4);
    for (const [id, job] of Object.entries(jobs)) {
      for (const line of [job.title, job.brief, ...job.direction, job.onSite, job.follow, ...job.choices, ...job.replies])
        assert(line[lang].trim(), id + " missing text in " + lang);
      assert.notEqual(job.choices[0][lang], job.choices[1][lang]);
      assert.notEqual(job.replies[0][lang], job.replies[1][lang]);
      assert.equal(hello(id, new Set())[lang], job.onSite[lang]);
    }
    for (const [id, legacy] of callbacks)
      assert.notEqual(hello(id, new Set([legacy]))[lang], jobs[id].onSite[lang]);
    const endings = ["vera", "lola", "tere"].flatMap(id => [0, 1].map(pick => monday(id, pick)[lang].trim()));
    assert(!endings.includes(""));
    assert.equal(new Set(endings).size, 6);
  }
});
