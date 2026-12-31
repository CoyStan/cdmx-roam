// Node 22. Every tab gets fresh caches, but the booking, address and wallet
// in a single tab must see one another's pending writes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { openTab, closeTabs } from "./turno-tab.mjs";

async function tab() {
  const load = openTab();
  return {
    ...await load("azul/save"), room: await load("monday/save"),
    photos: await load("portfolio/book"), wallet: await load("portfolio/wallet"),
  };
}

const blue = "cdmx-azul-v1-", monday = "cdmx-lunes-v1-", jade = "cdmx-fotoroma-wallet-v1-jade";
const first = "data:image/jpeg;base64,/9j/2Q==", second = "data:image/jpeg;base64,/9j//gADQf/Z";
function origin(t) {
  const legacy = [
    ["cdmx-turno-v1", JSON.stringify({ runs: 1, paid: 85, bestTip: 0, bestTime: 105 })],
    ["cdmx-turno-foto-v1", second],
    ["cdmx-stories-v1", JSON.stringify({ id: "centro", step: 2, done: ["reforma"] })],
    ["cdmx-mosaic-v1", "450"],
  ];
  const disk = new Map(legacy);
  const storage = {
    disk, blocked: false, full: false, deny: new Set(), writes: [],
    getItem(k) {
      if (this.blocked) throw new DOMException("Blocked", "SecurityError");
      return disk.get(k) ?? null;
    },
    setItem(k, v) {
      if (this.blocked) throw new DOMException("Blocked", "SecurityError");
      if (this.full || this.deny.has(k)) throw new DOMException("Full", "QuotaExceededError");
      disk.set(k, String(v));
      this.writes.push(k);
    },
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
    for (const [key, value] of legacy) assert.equal(disk.get(key), value, "preserve " + key);
  });
  return storage;
}

function portfolio(a, count = 4) {
  for (const id of a.photos.sequence.slice(0, count))
    assert(a.photos.submit(id, 0, false, first, id === "studio" ? "lola" : undefined));
}
function address({ room }) {
  assert.equal(room.sendCover(0, second), 180);
  assert(room.hangShow());
  assert(room.takeKey());
  assert(room.decorate("studio"));
  room.letterStep("sent");
  room.letterStep("seen");
  assert(room.replied());
}
function curtain(a) {
  a.openCase();
  a.printEye("wink");
  a.expose("air", first);
  a.leaveCards();
  assert.equal(a.playShow("air"), 220);
  a.reserveSeat();
}

await test("the parcel waits for Mom's reply and every later action checks its own prerequisite", async t => {
  const { disk } = origin(t), a = await tab();
  assert.deepEqual(a.blueActs, ["parcel", "press", "last", "theatre"]);
  for (const id of a.blueActs) assert(a.isBlue(id));
  for (const id of ["home", "last ", "theater", "__proto__", undefined]) assert(!a.isBlue(id));
  portfolio(a);
  a.room.sendCover(1, first);
  a.room.hangShow(); a.room.takeKey(); a.room.decorate("cover");
  a.room.letterStep("sent");
  const before = new Map(disk);
  a.openCase(); a.printEye("open"); a.expose("hand", first); a.leaveCards(); a.reserveSeat();
  assert.equal(a.playShow("hand"), 0);
  assert.equal(a.nextBlue(), "parcel");
  assert.deepEqual(disk, before);
  const b = await tab();
  assert.equal(b.room.letterStage(), "mom");
  b.room.letterStep("seen");
  a.openCase();
  b.printEye("closed"); b.expose("air", second); a.leaveCards();
  assert.equal(a.nextBlue(), "press");
  assert(!a.booking().sent);
  b.printEye("wink"); a.expose("other", second); b.leaveCards();
  assert.equal(a.nextBlue(), "last");
  assert.equal(b.booking().shot, undefined);
  assert.equal(a.playShow("air"), 0);
  assert(!a.lastImage());
  assert.equal(a.wallet.balance(), 1065);
});

for (const [eye, shot, alternate] of [["open","hand","air"], ["wink","air","hand"]]) {
  await test(shot + " survives each reload, pays for the matching show once and unlocks the other ending", async t => {
    const { disk, writes } = origin(t), a = await tab();
    portfolio(a); address(a);
    const old = new Map(disk);
    a.openCase();
    const b = await tab();
    assert.equal(b.nextBlue(), "press");
    b.printEye(eye);
    const c = await tab();
    assert.equal(c.nextBlue(), "last");
    a.printEye(eye === "wink" ? "open" : "wink");
    assert.equal(c.booking().eye, eye);
    c.expose(shot, first);
    const d = await tab();
    assert.equal(d.nextBlue(), "last", "leaving the cards is a separate beat");
    assert.equal(d.playShow(shot), 0);
    d.reserveSeat();
    assert(!d.booking().reserved);
    a.expose(alternate, second); d.expose(shot, second);
    assert.equal(d.booking().shot, shot);
    assert.equal(d.lastImage(), first);
    assert.equal(b.lastImage(alternate), undefined);
    d.leaveCards();
    const e = await tab();
    assert.equal(e.nextBlue(), "theatre");
    assert.equal(e.playShow(alternate), 0);
    assert.equal(e.wallet.balance(), 1065);
    assert.equal(e.showPay, 220);
    assert.equal(e.playShow(shot), 220);
    assert.equal(b.wallet.balance(), 1285);
    const f = await tab();
    assert.equal(f.playShow(shot), 0);
    assert.equal(f.playShow(alternate), 0);
    assert(!f.booking().encore, "the spare seat comes first");
    f.reserveSeat();
    assert.equal(a.playShow(alternate), 0);
    const g = await tab();
    assert.deepEqual(g.booking(), { opened: true, eye, shot, sent: true, paid: true, reserved: true, encore: true });
    assert.equal(g.lastImage(), first);
    assert.equal(g.wallet.balance(), 1285);
    assert(!g.blueTemporary());
    for (const key of ["shot", "jpeg", "eye", "paid"]) assert.equal(writes.filter(k => k === blue+key).length, 1);
    for (const [key,value] of old) assert.equal(disk.get(key), value, "leave the earlier ledger intact " + key);
  });
}

await test("a missing capture still uses the last exposure and permits the complete handoff", async t => {
  const { disk } = origin(t), a = await tab();
  portfolio(a); address(a);
  a.openCase(); a.printEye("open"); a.expose("hand");
  const b = await tab();
  b.expose("hand", second); b.expose("air", first);
  assert.equal(b.booking().shot, "hand");
  assert.equal(b.lastImage(), undefined);
  assert(!disk.has(blue+"jpeg"));
  b.leaveCards();
  assert.equal(b.playShow("hand"), 220);
  b.reserveSeat();
  assert((await tab()).booking().reserved);
});

await test("a later Monday cover, room decoration and studio retake cannot spend or replace the last frame", async t => {
  origin(t);
  const a = await tab(), b = await tab();
  portfolio(a); address(a);
  assert(b.wallet.buy(), "the Jade can already belong to a returning player");
  curtain(a);
  assert.equal(b.wallet.balance(), 335);
  assert.equal(b.room.sendCover(2, first), 0);
  assert(b.room.decorate("vera"));
  assert.equal(b.photos.submit("studio", 1, false, second, "tere").added, 0);
  assert.equal(a.photos.readPrint("studio"), second);
  assert(a.room.replied());
  a.expose("hand", second);
  const c = await tab();
  assert.equal(c.room.readResidency().wall, "vera");
  assert.equal(c.lastImage(), first);
  assert.equal(c.wallet.balance(), 335);
  assert(!c.wallet.buy());
  assert.equal(c.playShow("air"), 0);
});

await test("show and cover receipts alone cannot mint cash without a real studio page", async t => {
  const { disk } = origin(t), a = await tab();
  portfolio(a, 3);
  address(a); curtain(a);
  assert.equal(a.wallet.balance(), 535);
  assert(!a.wallet.buy());
  assert(a.photos.submit("studio", 0, false, first, "vera"));
  assert.equal(a.wallet.balance(), 1285);
  for (const [part, corrupt] of [["opened","yes"], ["eye","1"], ["shot","left"], ["sent","01"], ["paid","220"]]) {
    const key = blue+part, old = disk.get(key);
    disk.set(key, corrupt);
    assert(!a.booking().paid);
    assert(!a.booking().reserved);
    assert.equal(a.wallet.balance(), 1065);
    disk.set(key, old);
  }
  for (const bad of ["hand:"+second, "air:https://invalid.test/a.jpg", "air:data:image/png;base64,/9j/2Q==",
    "air:data:image/jpeg;base64,/9j/", "air:"+first+"a".repeat(900010)]) {
    disk.set(blue+"jpeg", bad);
    assert.equal(a.lastImage(), undefined);
    assert.equal(a.wallet.balance(), 1285, "the small receipt stands on its own");
  }
});

await test("same-origin recovery keeps the already developed proof for either choice of shot", async t => {
  const storage = origin(t);
  const a = await tab();
  portfolio(a); address(a); a.openCase(); a.printEye("wink");
  const baseline = new Map(storage.disk);
  for (const way of ["air", "hand"]) {
    for (const key of storage.disk.keys()) if (!baseline.has(key)) storage.disk.delete(key);
    const offline = await tab(), later = await tab();
    storage.full = true;
    offline.expose("air", first);
    assert.equal(offline.lastImage(), first);
    assert(offline.blueTemporary());
    assert.equal(later.booking().shot, undefined);
    storage.full = false;
    later.expose(way, second);
    assert(offline.flushShow());
    assert(!offline.blueTemporary());
    assert.equal(offline.booking().shot, way);
    assert.equal(offline.lastImage(), second);
    assert.equal((await tab()).lastImage(), second);
    assert.equal(storage.disk.get(blue+"jpeg"), way+":"+second);
  }
});

await test("quota on large prints or an optional seat does not strand earned money", async t => {
  const store = origin(t), a = await tab();
  portfolio(a);
  for (const key of [monday+"jpeg", blue+"jpeg", blue+"reserved"]) store.deny.add(key);
  address(a); curtain(a);
  assert(a.blueTemporary());
  assert.equal(a.lastImage(), first);
  assert(a.wallet.buy());
  assert(!a.wallet.walletTemporary());
  const b = await tab();
  assert.equal(b.lastImage(), undefined);
  assert(!b.booking().reserved);
  assert(b.booking().paid);
  assert(b.wallet.readWallet().owned);
  assert.equal(b.wallet.balance(), 335);
  store.deny.clear();
  assert(a.flushShow());
  assert(!a.blueTemporary());
  assert(b.booking().reserved);
  assert.equal(b.lastImage(), first);
  assert.equal(b.room.coverImage(0), second);
});

for (const held of [monday+"seen", blue+"paid"]) {
  await test("a pending " + held + " receipt reaches disk before the Jade purchase", async t => {
    const store = origin(t), a = await tab();
    portfolio(a);
    const before = new Map(store.disk);
    store.full = true;
    address(a); curtain(a);
    assert(a.wallet.buy());
    assert.equal(a.wallet.balance(), 335);
    assert(a.wallet.walletTemporary());
    assert.deepEqual(store.disk, before);
    store.full = false; store.deny.add(held);
    assert(!a.wallet.buy());
    assert(!store.disk.has(jade));
    assert(a.wallet.walletTemporary());
    const b = await tab();
    assert(!b.booking().paid);
    assert.equal(b.wallet.balance(), 1065);
    store.deny.clear();
    assert(!a.wallet.buy(), "retry saves the original purchase");
    assert(!a.wallet.walletTemporary());
    assert(!a.blueTemporary());
    assert(store.writes.indexOf(held) >= 0 && store.writes.indexOf(held) < store.writes.indexOf(jade));
    assert.equal(store.writes.filter(k => k === jade).length, 1);
    assert(b.wallet.readWallet().owned);
    assert.equal(b.wallet.balance(), 335);
    assert.equal(b.playShow("air"), 0);
  });
}

await test("blocked storage confines the new journey to its own tab until a recovery write", async t => {
  const store = origin(t);
  store.blocked = true;
  const before = new Map(store.disk), a = await tab();
  portfolio(a); address(a); curtain(a);
  assert.equal(a.wallet.balance(), 1200, "the old shift ledger is also unavailable");
  assert(a.wallet.buy());
  assert(a.blueTemporary() && a.wallet.walletTemporary());
  const b = await tab();
  assert.equal(b.nextBlue(), "parcel");
  assert.equal(b.wallet.balance(), 0);
  assert.deepEqual(store.disk, before);
  store.blocked = false;
  assert(!a.wallet.buy());
  assert(!a.blueTemporary() && !a.wallet.walletTemporary());
  assert.equal(b.lastImage(), first);
  assert.equal(b.wallet.balance(), 335);
});

closeTabs();
