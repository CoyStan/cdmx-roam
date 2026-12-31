// Node 22. Each tab loads its own game modules while sharing the same origin.
// The wallet and Monday must see the same in-memory receipts within one tab.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(id, context, next) {
    if (!context.parentURL?.startsWith(src.href) || !id.startsWith(".")) return next(id, context);
    const url = new URL(id + ".ts", context.parentURL);
    url.search = new URL(context.parentURL).search;
    return { url: url.href, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.startsWith(src.href)) return next(url, context);
    const file = new URL(url);
    const source = transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { format: "module", source, shortCircuit: true };
  },
});

let serial = 0;
async function tab() {
  const suffix = ".ts?tab=" + ++serial;
  const load = path => import(new URL("turno/" + path + suffix, src));
  const save = await load("monday/save");
  const wallet = await load("portfolio/wallet");
  const photos = await load("portfolio/book");
  return { ...save, wallet, photos, next: () => save.nextAct(save.readResidency()) };
}

const prefix = "cdmx-lunes-v1-", book = "cdmx-fotoroma-v1";
const first = "data:image/jpeg;base64,/9j/2Q==", second = "data:image/jpeg;base64,/9j//gADQf/Z";
function origin(t) {
  const old = [
    ["cdmx-turno-v1", JSON.stringify({ runs: 1, paid: 85, bestTip: 0, bestTime: 108 })],
    ["cdmx-turno-foto-v1", first],
    ["cdmx-mosaic-v1", "450"],
    ["cdmx-stories-v1", JSON.stringify({ id: "centro", step: 2, done: ["reforma"] })],
  ];
  const disk = new Map(old);
  const storage = {
    disk, blocked: false, full: false, imagesFull: false,
    getItem(key) {
      if (this.blocked) throw new DOMException("Blocked", "SecurityError");
      return disk.get(key) ?? null;
    },
    setItem(key, value) {
      if (this.blocked) throw new DOMException("Blocked", "SecurityError");
      if (this.full || this.imagesFull && key.startsWith(prefix) && String(value).includes("data:image/jpeg;base64,"))
        throw new DOMException("Full", "QuotaExceededError");
      this.beforeWrite?.(key);
      disk.set(key, String(value));
    },
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete globalThis.localStorage;
    for (const [key, value] of old) assert.equal(disk.get(key), value, "preserve " + key);
  });
  return storage;
}

function series({ photos }, n = 4) {
  for (const id of photos.sequence.slice(0, n))
    assert(photos.submit(id, 0, false, first, id === "studio" ? "lola" : undefined));
}

await test("each chapter resumes after a reload, including design zero and a missing capture", async t => {
  const { disk } = origin(t), a = await tab();
  series(a);
  const legacy = new Map(disk);
  assert.equal(a.next(), "table");
  assert(!a.hangShow());
  assert(!a.takeKey());
  assert(!a.decorate("cover"));
  assert.deepEqual(disk, legacy);
  assert.equal(a.wallet.balance(), 885);
  assert(!a.wallet.buy());
  assert.equal(a.commissionPay, 180);
  assert.equal(a.sendCover(0), 180);
  const b = await tab();
  assert.equal(b.next(), "show");
  assert.equal(b.readResidency().cover, 0);
  assert.equal(b.coverImage(0), undefined);
  assert.equal(b.wallet.balance(), 1065);
  assert(!b.takeKey());
  assert(b.hangShow());
  const c = await tab();
  assert.equal(c.next(), "keys");
  assert(!c.decorate("vera"));
  assert(c.takeKey());
  const d = await tab();
  assert.equal(d.next(), "home");
  assert(!d.wallet.readWallet().owned, "a room key costs nothing and is distinct from the Jade");
  assert.equal(d.wallet.balance(), 1065);
  assert(d.decorate("cover"));
  assert.deepEqual((await tab()).readResidency(), { cover: 0, installed: true, key: true, wall: "cover" });
  for (const [key, value] of legacy) assert.equal(disk.get(key), value, "preserve " + key);
});

await test("a preexisting roll and an owned Jade keep their balance across Monday and reprints", async t => {
  const { disk } = origin(t);
  const pages = Object.fromEntries(["vera","lola","tere","studio"].map(id =>
    [id, { pick: 1, revision: "old-" + id, best: false }]));
  const saved = JSON.stringify({ pages, lead: "tere" }); // before sitting snapshots
  disk.set(book, saved);
  disk.set("cdmx-fotoroma-wallet-v1-atole", "1");
  disk.set("cdmx-fotoroma-wallet-v1-jade", "1");
  const a = await tab(), b = await tab();
  assert.equal(a.wallet.balance(), 0);
  assert(a.wallet.readWallet().owned);
  assert.equal(a.sendCover(1, first), 180);
  assert(b.hangShow());
  assert(a.takeKey());
  for (const id of ["luz","vera","lola","tere","studio","cover"]) {
    assert(b.decorate(id));
    assert.equal(a.readResidency().wall, id);
  }
  assert(!a.decorate("missing"));
  assert.equal(a.sendCover(2, second), 0);
  assert.equal(b.sendCover(1), 0, "a failed retake preserves the last good cover");
  assert.equal(a.coverImage(1), undefined);
  assert.equal(b.coverImage(2), second);
  assert(b.hangShow());
  assert(b.takeKey());
  const c = await tab();
  assert.deepEqual(c.readResidency(), { cover: 2, installed: true, key: true, wall: "cover" });
  assert.equal(c.wallet.balance(), 180);
  assert(!c.wallet.buy());
  assert.equal(c.wallet.earn("atole", true).added, 25);
  assert.equal(a.wallet.balance(), 205);
  assert.equal(disk.get(book), saved);
});

await test("a preloaded commission cannot fund a purchase until the four original jobs are real", async t => {
  const { disk } = origin(t), a = await tab();
  disk.set(prefix + "cover", "1");
  disk.set(prefix + "paid", "999999");
  assert.equal(a.wallet.balance(), 85);
  series(a, 3);
  assert.equal(a.wallet.balance(), 535);
  const raw = disk.get(book);
  disk.set(book, "{broken");
  assert.equal(a.wallet.balance(), 85);
  disk.set(book, JSON.stringify({ pages: { studio: { revision: "skip", pick: 0 } } }));
  assert.equal(a.wallet.balance(), 85);
  assert(!a.wallet.buy());
  disk.set(book, raw);
  assert(a.photos.submit("studio", 0, false, first, "vera"));
  assert.equal(a.wallet.balance(), 1065);
  assert(a.wallet.buy());
  assert.equal((await tab()).wallet.balance(), 115);
  assert.equal(a.next(), "show", "spending the fee cannot issue a room key");
});

await test("corrupt or out-of-order receipts cannot bypass a missing prerequisite", async t => {
  const { disk } = origin(t), a = await tab();
  series(a);
  for (const name of ["installed","key"]) disk.set(prefix + name, "1");
  disk.set(prefix + "wall", "vera");
  for (const raw of ["", "00", "1.0", "2 ", "3", "-1", "NaN", "true", '{"cover":1}']) {
    disk.set(prefix + "cover", raw);
    assert.equal(a.next(), "table");
    assert(!a.readResidency().key);
    assert.equal(a.readResidency().wall, undefined);
    assert.equal(a.wallet.balance(), 885);
  }
  const before = new Map(disk);
  for (const design of [-1,3,0.5,NaN,"1",null,undefined]) assert.equal(a.sendCover(design, first), 0);
  assert.deepEqual(disk, before);
  disk.set(prefix + "cover", "2");
  disk.set(prefix + "installed", "true");
  assert.equal(a.next(), "show");
  assert(!a.takeKey());
  disk.set(prefix + "installed", "1");
  disk.set(prefix + "key", "01");
  assert.equal(a.next(), "keys");
  assert(!a.decorate("cover"));
  assert(a.takeKey());
  disk.set(prefix + "wall", "__proto__");
  assert.equal(a.readResidency().wall, undefined);
  assert.equal(a.next(), "home");
  for (const value of ["", "1" + second, "2https://invalid", "2data:image/png;base64,/9j/2Q==",
    "2data:image/jpeg;base64,/9j/", "2" + first + "A".repeat(500000)]) {
    disk.set(prefix + "jpeg", value);
    assert.equal(a.coverImage(2), undefined);
  }
  assert.equal(a.wallet.balance(), 1065);
});

await test("a concurrent reprint cannot remove a lease, erase the wall or pay twice", async t => {
  const storage = origin(t), a = await tab(), b = await tab();
  series(a);
  assert.equal(a.sendCover(0, first), 180);
  storage.beforeWrite = key => {
    if (key !== prefix + "cover") return;
    storage.beforeWrite = undefined;
    assert(b.hangShow());
    assert(b.takeKey());
    assert(b.decorate("lola"));
    assert(b.wallet.buy());
  };
  assert.equal(a.sendCover(2, second), 0);
  assert.equal(storage.beforeWrite, undefined, "interleaved another tab's purchase and handoff");
  const c = await tab();
  assert.deepEqual(c.readResidency(), { cover: 2, installed: true, key: true, wall: "lola" });
  assert.equal(c.coverImage(2), second);
  assert.equal(c.wallet.balance(), 115);
  assert(!a.wallet.buy());
});

await test("a full origin keeps the room and purchase local until the next successful writes", async t => {
  const storage = origin(t), a = await tab(), b = await tab();
  series(a);
  const before = new Map(storage.disk);
  storage.full = true;
  assert.equal(a.sendCover(1, first), 180);
  assert.equal(a.sendCover(2, second), 0);
  assert(a.hangShow());
  assert(a.takeKey());
  assert(a.decorate("luz"));
  assert(a.temporaryResidency());
  assert.equal(a.coverImage(2), second);
  assert.equal(a.next(), "home");
  assert.equal(a.wallet.balance(), 1065);
  assert(a.wallet.buy());
  assert(a.wallet.walletTemporary());
  assert.equal(a.wallet.balance(), 115);
  assert.equal(b.next(), "table");
  assert.equal(b.wallet.balance(), 885);
  assert.deepEqual(storage.disk, before);
  storage.full = false;
  assert(a.decorate("studio"));
  assert(!a.wallet.buy(), "retry a pending purchase without charging twice");
  assert(!a.temporaryResidency());
  assert(!a.wallet.walletTemporary());
  assert.deepEqual(b.readResidency(), { cover: 2, installed: true, key: true, wall: "studio" });
  assert.equal(b.coverImage(2), second);
  assert.equal(b.wallet.balance(), 115);
});

await test("a missing large photo does not strand a returning player at the light table", async t => {
  const storage = origin(t), a = await tab();
  series(a);
  storage.imagesFull = true;
  assert.equal(a.sendCover(0, first), 180);
  assert(a.hangShow());
  assert(a.takeKey());
  assert(a.decorate("cover"));
  assert(a.temporaryResidency());
  assert.equal(a.coverImage(0), first);
  const b = await tab();
  assert(!b.temporaryResidency());
  assert.equal(b.next(), "home");
  assert.equal(b.coverImage(0), undefined);
  assert.equal(b.readResidency().wall, "cover");
  assert.equal(b.wallet.balance(), 1065);
  storage.imagesFull = false;
  assert(a.decorate("tere"));
  assert(!a.temporaryResidency());
  assert.equal(b.coverImage(0), first);
  assert.equal(b.readResidency().wall, "tere");
});

await test("retrying an old photo cannot overwrite a different cover accepted in another tab", async t => {
  const storage = origin(t), a = await tab(), b = await tab();
  series(a);
  assert.equal(a.sendCover(1, first), 180);
  assert(a.hangShow());
  assert(a.takeKey());
  storage.imagesFull = true;
  assert.equal(a.sendCover(1, second), 0);
  assert.equal(a.coverImage(1), second);
  assert(a.temporaryResidency());
  storage.imagesFull = false;
  assert.equal(b.sendCover(2, first), 0);
  assert.equal(b.coverImage(2), first);
  assert(a.decorate("vera")); // retries pending writes in the older tab
  const c = await tab();
  assert.deepEqual(c.readResidency(), { cover: 2, installed: true, key: true, wall: "vera" });
  assert.equal(c.coverImage(2), first);
  assert.equal(c.wallet.balance(), 1065);
});

await test("quota recovery before buying the Jade persists the commission that paid for it", async t => {
  const storage = origin(t), a = await tab();
  series(a);
  assert.equal(a.wallet.balance(), 885);
  storage.full = true;
  assert.equal(a.sendCover(0, first), 180);
  assert(a.temporaryResidency());
  storage.full = false;
  assert(a.wallet.buy());
  assert.equal(a.wallet.balance(), 115);
  const b = await tab();
  assert(b.wallet.readWallet().owned);
  assert.equal(b.next(), "show");
  assert.equal(b.wallet.balance(), 115);
  assert.equal(b.sendCover(1, second), 0);
});

await test("a mid-session storage denial keeps the loaded portfolio and room usable", async t => {
  const storage = origin(t), a = await tab();
  series(a);
  assert.equal(a.sendCover(1, first), 180);
  assert(a.hangShow());
  assert(a.takeKey());
  const pages = a.photos.readBook();
  storage.blocked = true;
  assert.equal(a.next(), "home");
  assert(a.decorate("studio"));
  assert.equal(a.readResidency().wall, "studio");
  assert.deepEqual(a.photos.readBook(), pages);
});

await test("private browsing can finish the whole chain without writing into another tab", async t => {
  const storage = origin(t), a = await tab();
  const before = new Map(storage.disk);
  storage.blocked = true;
  series(a);
  assert.equal(a.wallet.balance(), 800);
  assert.equal(a.sendCover(2, first), 180);
  assert(a.hangShow());
  assert(a.takeKey());
  assert(a.decorate("cover"));
  assert(a.temporaryResidency());
  assert.equal(a.next(), "home");
  assert.equal(a.wallet.balance(), 980);
  assert.equal(a.sendCover(0, second), 0);
  assert.equal(a.wallet.balance(), 980);
  assert(a.wallet.buy());
  assert.equal(a.wallet.balance(), 30);
  assert.deepEqual(storage.disk, before);
  const b = await tab();
  assert.equal(b.next(), "table");
  assert.equal(b.wallet.balance(), 0);
});

await test("the address and Mom's reply survive leaving the room at either beat",async t=>{
  const store=origin(t), a=await tab();
  series(a);
  assert.equal(a.letterStage(),"home");
  a.letterStep("sent");
  assert(!store.disk.has(prefix+"sent"));
  a.sendCover(0,first); a.hangShow(); a.takeKey();
  assert.equal(a.letterStage(),"home");
  a.decorate("lola");
  const b=await tab();
  assert.equal(b.letterStage(),"address");
  b.letterStep("seen");
  assert.equal(a.letterStage(),"address");
  b.letterStep("sent");
  const c=await tab();
  assert.equal(c.letterStage(),"mom");
  c.letterStep("seen");
  a.decorate("cover"); b.letterStep("sent");
  assert.equal((await tab()).letterStage(),"home");
});

const { start, finish, path, along, walkMark } = await import(new URL("turno/monday/path.ts", src));
const { clearFloor, moveInside, threshold } = await import(new URL("turno/monday/room-path.ts", src));
const { stops } = await import(new URL("v2/mosaic/route.ts", src));
hooks.deregister();
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const close = (a, b) => assert(Math.abs(a-b) < 1e-7, a + " should be near " + b);

await test("the paved walk links the two mosaic locations and measures distance in metres", () => {
  assert.deepEqual(start, stops[1].at);
  assert.deepEqual(finish, stops[2].at);
  const nodes = [start, ...stops[2].via, finish];
  assert.deepEqual(path.points.map(({ x, z }) => ({ x, z })), nodes);
  let sum = 0;
  for (const [i, node] of nodes.entries()) {
    if (i) {
      const leg = distance(nodes[i-1], node);
      assert(leg > 0, "zero-length segments would break heading and projection");
      sum += leg;
    }
    close(path.points[i].distanceM, sum);
    close(along(node), sum);
  }
  close(path.distanceM, sum);
  assert(Math.abs(sum-142.46) < .1);
});

await test("a companion can track either side of each leg, turn back and take a shortcut", () => {
  const here = {}, ahead = {}, offset = {};
  for (let s = 0; s <= path.distanceM; s += .25) {
    walkMark(s, 0, here);
    close(along(here), s);
  }
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i-1], b = path.points[i];
    const middle = (a.distanceM + b.distanceM) / 2;
    walkMark(middle, 0, here);
    walkMark(middle + 1, 0, ahead);
    close(here.x, (a.x+b.x)/2);
    close(here.z, (a.z+b.z)/2);
    close(ahead.x-here.x, Math.sin(here.heading));
    close(ahead.z-here.z, Math.cos(here.heading));
    for (const side of [-.68, .68, 8]) {
      walkMark(middle, side, offset);
      close(distance(here, offset), Math.abs(side));
      close(offset.x-here.x, side*Math.cos(here.heading));
      close(offset.z-here.z, -side*Math.sin(here.heading));
      close(along(offset), middle);
    }
  }
  walkMark(-10, 0, here);
  walkMark(path.distanceM + 10, 0, ahead);
  close(distance(here, start), 0);
  close(distance(ahead, finish), 0);
  close(along({ x: finish.x + 4, z: finish.z + 4 }), path.distanceM);
  close(along({ x: start.x - 4, z: start.z - 4 }), 0);
  // A direct cut toward the kiosk needs no flags at earlier waypoints.
  const last = path.points.at(-2);
  close(along({ x: (finish.x+last.x)/2, z: (finish.z+last.z)/2 }), (last.distanceM+path.distanceM)/2);
  close(along(start), 0);
});

// These are the actual guided stops from home.ts. Each guided walk first
// lines up with the door, crosses it, then turns toward the point of interest.
const targets = [{ x: 7.8, z: -1.76 }, { x: 1.95, z: -2.56 }, { x: 7.62, z: -2.365 }];
function visit(p, q) {
  moveInside(p, 0, threshold - p.z);
  close(p.z, threshold);
  moveInside(p, q.x - p.x, 0);
  moveInside(p, 0, q.z - p.z);
  close(distance(p, q), 0);
  assert(clearFloor(p.x, p.z));
}

await test("the print wall, terrace and desk are reachable through the doorway from both sides", () => {
  const p = { x: 4.1, z: threshold };
  assert(clearFloor(p.x, p.z));
  for (const q of targets) visit(p, q);
  let n = 0;
  for (let x = .6; x < 9.7; x += .25) {
    for (let z = -3.95; z < -.54; z += .25) {
      if (!clearFloor(x, z)) continue;
      n++;
      for (const q of targets) visit({ x, z }, q);
    }
  }
  assert(n > 0, "exercise occupied floor positions, including the ends of the room");
});

await test("a long input cannot tunnel through the partition, furniture or parapet", () => {
  for (const [x, z] of [[.4,-2], [9.8,-2], [2,-4], [2,-.5], [5.5,-3], [7.8,-1], [NaN,-2], [2,Infinity]])
    assert(!clearFloor(x, z));
  const p = { x: 4.1, z: -3 };
  moveInside(p, 4, 0);
  assert(p.x > 5 && p.x < 5.21, "the wall stops the player outside the doorway");
  visit(p, targets[0]);
  moveInside(p, .3, 1);
  close(p.x, 8.1); // slide along the desk instead of freezing both axes
  assert(p.z <= -1.65 && p.z > -1.76);
  moveInside(p, 0, threshold-p.z);
  moveInside(p, 200, 0);
  assert(p.x > 9.6 && p.x <= 9.7);
  moveInside(p, -200, 0);
  assert(p.x >= .53 && p.x < .6);
  const stopped = { ...p };
  for (const [dx, dz] of [[0,0], [Infinity,0], [0,-Infinity], [NaN,1]]) moveInside(p, dx, dz);
  assert.deepEqual(p, stopped);
});
