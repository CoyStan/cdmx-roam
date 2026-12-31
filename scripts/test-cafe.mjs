// Node 22. Separate module state models two visitors editing one saved cup.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

const root = new URL("../src/turno/cafe/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (!context.parentURL?.startsWith(root.href) || !specifier.startsWith(".")) return next(specifier, context);
    const file = new URL(specifier + ".ts", context.parentURL);
    file.search = new URL(context.parentURL).search;
    return { url: file.href, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.startsWith(root.href)) return next(url, context);
    const file = new URL(url);
    const source = transformSync(file.pathname, readFileSync(file, "utf8")).code;
    return { format: "module", source, shortCircuit: true };
  },
});
let serial = 0;
const { Brush } = await import(new URL("brush.ts", root));
const tab = async () => import(new URL("save.ts?tab=" + ++serial, root));
const { pack, dotX, dotY, maxMarks, maxPoints, mugKey } = await tab();
const bread = {stamp:"pan",marks:[]};
function origin() {
  const state = { full:false, blocked:false, raw:null };
  globalThis.localStorage = {
    getItem(k) {
      assert.equal(k, mugKey);
      if (state.blocked) throw Error("Access denied");
      return state.raw;
    },
    setItem(k, value) {
      assert.equal(k, mugKey);
      if (state.blocked || state.full) throw Error("No space");
      state.raw = value;
    },
  };
  return state;
}

test("brush wraps at the seam and preserves both polar edges", () => {
  const b = new Brush();
  for (const u of [.98, .993, .003, 1.021]) assert(b.put(u, 0));
  assert.equal(b.art.marks.length,1);
  assert.deepEqual(b.art.marks[0].dots.map(dotX),[1004,1017,3,22]);
  assert.equal(dotY(b.art.marks[0].dots[3]),383);
  assert(b.put(-.005,1));
  assert.equal(b.art.marks[1].dots[0],pack(-5,0));
});
test("rejects a bad pick, filters jitter and does not bridge a missed handle", () => {
  const b = new Brush();
  for (const args of [[NaN,.1],[.3,Infinity],[.5,-.1],[0,1.001]]) assert.equal(b.put(...args),false);
  assert.equal(b.ready,false);
  assert(b.put(.5,.5));
  assert.equal(b.put(.501,.5),false);
  assert(b.put(.72,.5));
  assert.equal(b.art.marks.length,2);
  b.cancel();
  b.cancel();
  assert.equal(b.art.marks.length,1);
  b.undo();
  assert.equal(b.undoable,false);
});
test("the last stroke and the last stamp undo in drawing order", () => {
  const b = new Brush();
  b.stamp();
  b.put(.1,.2);
  b.stamp();
  b.paint();
  b.put(.4,.2);
  assert.equal(b.art.marks[1].ink,1);
  b.undo();
  assert.equal(b.art.stamp,"colibri");
  b.undo();
  assert.equal(b.art.stamp,"pan");
  assert.equal(b.art.marks.length,1);
  b.undo();
  assert.deepEqual(b.art,bread);
  b.undo();
  assert.equal(b.ready,false);
});
test("cycling through every motif leaves a blank cup that cannot be hung", async () => {
  const state=origin(), t=await tab(), b=new Brush();
  for (const stamp of ["pan","colibri","petalo","blank"]) {
    b.stamp();
    assert.equal(b.art.stamp,stamp);
  }
  assert.equal(b.ready,false);
  assert.equal(t.hang(undefined,b.art,"counter"),undefined);
  assert.equal(state.raw,null);
  b.undo();
  assert.equal(b.art.stamp,"petalo");
});
test("the last stroke is still drawable and undo frees capacity", () => {
  const b=new Brush();
  for (let i=0;i<maxMarks;i++) { b.finish();assert(b.put(.1,.5)); }
  assert(b.put(.11,.5));
  assert.equal(b.put(.7,.5),false);
  assert.equal(b.full,true);
  b.undo();
  assert(b.put(.7,.5));
});
test("a long continuous stroke stays bounded and reloads",async () => {
  origin();
  const b=new Brush(), t=await tab();
  for (let i=0;i<maxPoints;i++) assert(b.put((i%128)/128,.75));
  assert.equal(b.put(.4,.1),false);
  assert.equal(b.full,true);
  const saved=t.hang(undefined,b.art,"counter");
  assert.equal(saved.marks[0].dots.length,maxPoints);
  assert.deepEqual((await tab()).onHook(),saved);
  b.undo();
  assert.equal(b.full,false);
});
test("canceling a repaint cannot erase the mug on the hook",async () => {
  const s=origin(),t=await tab(), b=new Brush();
  b.stamp(); b.put(.22,.8);
  const saved=t.hang(undefined,b.art,"window"), before=s.raw;
  b.art.marks[0].dots[0]=2;
  const repaint=new Brush(saved);
  repaint.art.marks[0].dots[0]=3;
  repaint.undo(); repaint.undo();
  assert.equal(repaint.ready,false);
  assert.equal(s.raw,before);
  assert.equal(t.onHook(),saved);
  assert.deepEqual(saved,JSON.parse(before));
});
test("cross-tab changes cannot be overwritten with a stale receipt",async () => {
  const s=origin(), a=await tab(), other=await tab();
  const m=a.hang(undefined,bread,"window");
  const moved=other.hang(other.onHook(),{stamp:"petalo",marks:[]},"counter");
  assert.equal(moved.rev,2);
  assert.equal(a.hang(m,bread,"window"),undefined);
  assert.deepEqual(a.onHook(),moved);
  assert.deepEqual(JSON.parse(s.raw),moved);
});
test("private session keeps a cup, then retries after storage access returns",async () => {
  const s=origin(), t=await tab();
  s.blocked=true;
  const m=t.hang(undefined,bread,"window");
  assert.equal(t.onHook(),m);
  assert.equal(s.raw,null);
  assert.equal(t.keepMug(),false);
  s.blocked=false;
  assert(t.keepMug());
  assert.deepEqual((await tab()).onHook(),m);
});
test("a delayed write yields to a newer localStorage version",async () => {
  const s=origin(), a=await tab(), other=await tab();
  s.full=true;
  assert(a.hang(undefined,bread,"window"));
  assert(!a.keepMug());
  s.full=false;
  const saved=other.hang(undefined,{stamp:"colibri",marks:[]},"counter");
  assert(a.keepMug());
  assert.deepEqual(a.onHook(),saved);
  assert.deepEqual(JSON.parse(s.raw),saved);
});
test("corrupt or unbounded receipts never reach the renderer",async () => {
  const s=origin(), t=await tab(), original={...bread,hook:"window",rev:1};
  for (const bad of [
    {rev:0},{rev:1.5},{rev:Number.MAX_SAFE_INTEGER},{stamp:"blank"},{hook:"sink"},
    {stamp:"steam"},{marks:[null]},{marks:[{ink:1,dots:[]}]},{marks:[{ink:4,dots:[1]}]},
    {marks:[{ink:0,dots:[1024*384]}]},{marks:[{ink:2,dots:[-1]}]},{marks:[{ink:2,dots:[1.1]}]},
    {marks:Array(maxMarks+1).fill({ink:1,dots:[0]})},{marks:[{ink:2,dots:Array(maxPoints+1).fill(1)}]},
  ]) {
    s.raw=JSON.stringify({...original,...bad});
    assert.equal(t.onHook(),undefined);
  }
  s.raw="[";assert.equal(t.onHook(),undefined);
  s.raw=" ".repeat(18000)+JSON.stringify(original);assert.equal(t.onHook(),undefined);
  s.raw=JSON.stringify(original);assert.deepEqual(t.onHook(),original);
});
