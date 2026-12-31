// Run with Node 22. A tab has its own module caches and shares only the
// origin's storage. Load the real photo and first-shift ledgers as well.
import assert from "node:assert/strict";
import { test } from "node:test";
import { openTab, closeTabs } from "./turno-tab.mjs";

async function tab() {
  const load = openTab();
  return { ...await load("portfolio/wallet"), photos: await load("portfolio/book"), shift: await load("save"),
    bow: await load("mono/save"), ...await load("mono/thread") };
}

const prefix = "cdmx-fotoroma-wallet-v1-", shiftKey = "cdmx-turno-v1", bookKey = "cdmx-fotoroma-v1";
function origin(t) {
  const legacy = [
    ["cdmx-turno-foto-v1", "old print"],
    ["cdmx-stories-v1", JSON.stringify({ id: "centro", step: 2, done: ["reforma"] })],
  ];
  const disk = new Map(legacy);
  disk.set(shiftKey, JSON.stringify({ runs: 1, paid: 85, bestTip: 0 }));
  const storage = {
    disk, blocked: false, full: false,
    removeItem(key) { if (this.blocked) throw Error("Blocked"); disk.delete(key); },
    getItem(key) {
      if (this.blocked) throw new DOMException("Blocked", "SecurityError");
      return disk.get(key) ?? null;
    },
    setItem(key, value) {
      if (this.blocked) throw new DOMException("Blocked", "SecurityError");
      if (this.full) throw new DOMException("Full", "QuotaExceededError");
      this.beforeWrite?.(key);
      disk.set(key, String(value));
    },
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
    for (const [key, value] of legacy) assert.equal(disk.get(key), value);
  });
  return storage;
}

function portfolio(a, count = 4, best = false) {
  for (const id of a.photos.sequence.slice(0, count))
    assert(a.photos.submit(id, 0, best, "data:image/jpeg;base64,/9j/2Q==", id === "studio" ? "vera" : undefined));
}

await test("a single taxi fare buys the keys without paying for an alternate knot",async t=>{
  const {disk}=origin(t),a=await tab();
  assert.equal(a.bow.tie("print"),undefined);
  portfolio(a);
  assert.equal(a.balance(),885);
  a.bow.checkpoint("mono-cab");
  const b=await tab();
  assert.equal(b.bow.nextLeg(),"mono-cab");
  assert.equal(a.bow.tie("mirror"),undefined);
  b.bow.checkpoint("mono-tie");
  assert.equal(a.bow.tie("forged"),undefined);
  assert.equal(b.bow.tie("mirror"),70);
  assert.equal(a.bow.tie("print"),undefined);
  assert.equal(a.balance(),955);
  assert.equal(a.bow.nextLeg(),"mono");
  assert(a.buy());
  assert.equal(b.balance(),5);
  b.bow.checkpoint("mono-cab");
  b.bow.checkpoint("mono-tie");
  assert.equal(b.bow.tie("print"),0);
  assert.equal(b.bow.knot(),"print");
  assert.equal(a.bow.knot(),"print");
  assert.equal((await tab()).balance(),5);
  assert(!disk.has("cdmx-lazo-v1-turn"));
});

await test("blocked bow saves neither erase the last choice nor persist unaffordable keys",async t=>{
  const storage=origin(t),a=await tab();
  storage.disk.set("cdmx-lazo-v1","bad data");
  storage.disk.set("cdmx-lazo-v1-turn","not-here");
  assert.equal(a.bow.knot(),undefined);
  assert.equal(a.bow.nextLeg(),"mono");
  portfolio(a);
  storage.full=true;
  a.bow.checkpoint("mono-cab");
  a.bow.checkpoint("mono-tie");
  assert.equal(a.bow.tie("print"),70);
  assert(a.walletTemporary());
  assert(a.buy());
  assert.equal(a.balance(),5);
  assert.equal((await tab()).balance(),885);
  storage.full=false;
  assert(!a.walletTemporary());
  const b=await tab();
  assert.equal(b.bow.knot(),"print");
  assert.equal(b.balance(),5);
  assert(!b.walletTemporary());
});

await test("a stale double knot cannot overwrite another cab, even back at the same curb",async t=>{
  const storage=origin(t),a=await tab(),b=await tab();
  portfolio(a);
  assert(!a.bow.checkpoint("mono-tie"));
  assert(a.bow.checkpoint("mono-cab",a.bow.trip(),0));
  assert.equal(b.bow.trip().cab,0);
  assert(b.bow.checkpoint("mono-tie"));
  const stale=a.bow.trip();
  storage.full=true;
  assert.equal(a.bow.tie("print",stale),70);
  assert(a.buy());
  storage.full=false;
  assert.equal(b.bow.tie("mirror"),70);
  assert(b.bow.checkpoint("mono-cab",b.bow.trip(),1));
  assert(!a.walletTemporary());
  assert.equal(a.bow.knot(),"mirror");
  assert.equal(a.bow.trip().cab,1);
  assert.equal(b.bow.nextLeg(),"mono-cab");
  assert(b.bow.checkpoint("mono-tie"));
  assert.equal(a.bow.tie("print",stale),undefined);
  assert.equal(b.bow.knot(),"mirror");
  assert.equal(b.balance(),5);
});

await test("recovering a provisional purchase checks there is still a paid trip",async t=>{
  const storage=origin(t),a=await tab(),b=await tab();
  portfolio(a);
  storage.full=true;
  assert(a.bow.checkpoint("mono-cab"));
  assert(a.bow.checkpoint("mono-tie"));
  assert.equal(a.bow.tie("print"),70);
  assert(a.buy());
  storage.full=false;
  assert(b.bow.checkpoint("mono-cab"));
  assert(!a.walletTemporary());
  assert(!a.readWallet().owned);
  assert(!b.readWallet().owned);
  assert.equal(b.balance(),885);
  assert.equal(b.bow.nextLeg(),"mono-cab");
});

await test("each pull is reversible up to the catch, one continuous pull cannot finish a double knot",async t=>{
  origin(t);
  const {Threading}=await tab();
  for (const w of [320,390,720,1820]) {
    const fold=new Threading("print");
    assert(!fold.press("right"));
    fold.take(0,0);
    const limit=Math.min(126,.166*w);
    assert(!fold.pull(-.70*limit,0,w));
    assert(fold.left>0 && fold.left<1);
    assert(!fold.release());
    assert.equal(fold.left,0);
    fold.take(0,0);
    assert(!fold.pull(-.8*limit,0,w));
    assert(fold.release(),"a nearly complete loop should catch on release");
    fold.take(1,0);
    assert(!fold.pull(NaN,2,w));
    assert(fold.pull(.25*w,0,w));
    assert.equal(fold.right,1);
    fold.take(0,0);
    assert(fold.pull(0,w,w));
    assert(!fold.pull(0,2*w,w));
    fold.release();
    assert(!fold.ready);
    assert.equal(fold.tight,.5);
    fold.take(0,0);
    fold.pull(0,18,w);
    fold.cancel();
    assert.equal(fold.tight,.5);
    assert(fold.press("down"));
    assert(fold.ready && fold.tight===1);
    assert(!fold.press("down"));
    const easy=new Threading("mirror");
    easy.help();assert(easy.ready);
    assert.equal(easy.tight,1);
  }
});

await test("riding for each client requires their photograph, replays pay only a new bonus", async t => {
  const { disk } = origin(t), a = await tab();
  assert.deepEqual(a.readWallet(), { rides: {}, owned: false });
  assert.equal(a.balance(), 85);
  assert.equal(a.earn("atole", true), undefined);
  portfolio(a, 1);
  assert.equal(a.earn("film", false), undefined);
  assert.equal(a.earn("unknown", true), undefined);
  assert.equal(a.earn("atole", "yes"), undefined);
  assert.equal(a.earn("atole", false).added, 65);
  assert.equal(a.earn("atole", false).added, 0);
  assert.equal(a.earn("atole", true).added, 25);
  assert.equal(a.earn("atole", false).added, 0);
  assert.equal(a.earn("atole", true).added, 0);
  portfolio(a, 3);
  const before = [disk.get(shiftKey), disk.get(bookKey)];
  const b = await tab();
  assert.equal(b.earn("film", false).added, 110);
  assert.equal(a.earn("film", true).added, 35);
  assert.equal(b.earn("film", true).added, 0);
  assert.deepEqual(b.readWallet().rides, { atole: { bonus: true }, film: { bonus: true } });
  assert.equal(a.balance(), 85 + 450 + 90 + 145);
  assert.deepEqual([disk.get(shiftKey), disk.get(bookKey)], before);
});

await test("Luz requires all four pages even when repeat shifts alone cover the price", async t => {
  origin(t);
  const a = await tab();
  for (let i = 0; i < 9; i++) a.shift.pay(35, 70);
  assert(a.balance() > a.price);
  portfolio(a, 3, true);
  assert.equal(a.buy(), false);
  portfolio(a, 4, true);
  assert.equal(a.buy(), true);
  assert.equal(a.balance(), 85 + 9 * 120 + 875 - 950);
});

await test("exact purchase threshold, reload, replay and income after the purchase", async t => {
  origin(t);
  const a = await tab(), b = await tab();
  portfolio(a);
  assert.equal(a.price, 950);
  assert.equal(b.balance(), 885);
  assert.equal(b.buy(), false);
  a.earn("atole", false);
  assert.equal(b.balance(), b.price);
  assert.equal(b.buy(), true);
  assert.equal(a.buy(), false);
  assert.equal(a.balance(), 0);
  const c = await tab();
  assert(c.readWallet().owned);
  assert(!c.buy());
  assert.equal(c.earn("atole", true).added, 25);
  assert.equal(c.earn("film", true).added, 145);
  assert.equal(c.earn("film", false).added, 0);
  c.shift.pay(20, 60);
  portfolio(b, 4, true);
  portfolio(c, 4, false);
  assert.equal(a.balance(), 25 + 145 + 105 + 75);
  assert(!a.walletTemporary());
});

await test("interleaved writes cannot regress a better grade, remove a fare or double-charge", async t => {
  const store = origin(t), a = await tab(), b = await tab();
  portfolio(a);
  store.beforeWrite = key => {
    assert.equal(key, prefix + "atole");
    store.beforeWrite = undefined;
    assert.equal(b.earn("film", true).added, 145);
    assert.equal(b.earn("atole", true).added, 90);
    assert(b.buy());
  };
  a.earn("atole", false);
  const c = await tab();
  assert.equal(c.balance(), 885 + 145 + 90 - 950);
  assert(c.readWallet().owned);
  assert.equal(a.earn("atole", true).added, 0);
  assert(!a.buy());
});

await test("temporary fees and keys survive a full origin and merge with a later tab", async t => {
  const store = origin(t), a = await tab(), b = await tab();
  portfolio(a);
  const before = new Map(store.disk);
  store.full = true;
  assert.equal(a.earn("atole", false).added, 65);
  assert(a.buy());
  assert(a.walletTemporary());
  assert(a.readWallet().owned);
  assert.equal(a.balance(), 0);
  assert(!a.buy());
  assert.deepEqual(store.disk, before);
  store.full = false;
  assert(!b.readWallet().owned);
  assert.equal(b.earn("atole", true).added, 90);
  assert.equal(b.earn("film", false).added, 110);
  assert.equal(a.earn("film", true).added, 35);
  assert(!a.walletTemporary());
  assert(!b.buy());
  assert.equal((await tab()).balance(), 885 + 90 + 145 - 950);
});

await test("blocked storage keeps the complete journey in one tab only", async t => {
  const store = origin(t), a = await tab();
  const before = new Map(store.disk);
  store.blocked = true;
  a.shift.pay(0, 148);
  portfolio(a);
  assert.equal(a.earn("film", true).added, 145);
  assert(a.buy());
  assert(a.walletTemporary());
  assert.equal(a.balance(), 80);
  assert(!a.buy());
  assert.deepEqual((await tab()).readWallet(), { rides: {}, owned: false });
  assert.deepEqual(store.disk, before);
});

await test("malformed receipts or invented totals grant neither cash nor a scooter", async t => {
  const { disk } = origin(t), a = await tab();
  portfolio(a);
  disk.set(prefix + "balance", "1000000");
  disk.set(prefix + "unknown", "1");
  for (const key of ["atole", "atole-best", "film", "film-best", "jade"])
    disk.set(prefix + key, JSON.stringify({ paid: 500, bonus: true, owned: true }));
  assert.deepEqual(a.readWallet(), { rides: {}, owned: false });
  assert(!a.buy());
  disk.set(shiftKey, JSON.stringify({ runs: 1, paid: 1e90 }));
  assert.equal(a.balance(), 800);
  disk.set(bookKey, "{broken");
  disk.set(shiftKey, "{broken");
  assert.equal(a.balance(), 0);
  assert.equal(a.earn("film", true), undefined);
  assert(!a.buy());
});

closeTabs();
