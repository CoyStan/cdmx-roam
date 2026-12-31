// Coahuila. Real kerb data and the production lights / call and response.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { transformSync } from "rolldown/utils";
const path = new URL("../src/drive/neveria.ts",import.meta.url);
const js = transformSync(path.pathname,readFileSync(path,"utf8")).code;
const { createNeveria, scoopPaint } = await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
const tile = gunzipSync(readFileSync(new URL("../public/world/c_1_3.bin",import.meta.url)));
const n = tile.readUInt32LE();
const {arrays} = JSON.parse(tile.toString("utf8",4,n+4));
const at = (field,i) => tile[field === 'cp' ? 'readInt16LE' : 'readUInt16LE'](4+n+arrays[field][1]+2*i);

function fixture() {
  const parked = new Map(), horns = [];
  for (let i=201; i<=203; ++i) {
    const key = "1,3,"+i;
    const x = 768+at("cp",2*i)/50, z = 1792+at("cp",2*i+1)/50;
    parked.set(key,{x,z,kind:{id:"vocho"},state:"parked",left:0,right:0,brake:0,dirty:false});
  }
  const g = {mode:"drive",focus:{x:978,z:1643},heading:-1.38,speed:12,
    playNpcHorn(distance,voice,x,z) { horns.push({distance,voice,x,z}); }};
  const run = createNeveria(g,parked);
  let now=4;
  const cars = [...parked.values()];
  function step(dt,signal=false,enabled=true) {
    now+=dt;
    return run(dt,now,enabled,signal);
  }
  return {g,cars,step,horns,parked};
}

test("the three flavours use existing kerb bays and face west", () => {
  const {cars,parked} = fixture();
  assert.equal(scoopPaint("1,3,200"),undefined);
  assert.equal(scoopPaint("1,3,204"),undefined);
  assert.equal(new Set([...parked.keys()].map(k=>scoopPaint(k)[0])).size,3);
  for (const [i,c] of cars.entries()) {
    assert(Math.abs(c.x-965.66+i*5.56)<.02 && Math.abs(c.z-1648.96-i*1.26)<.02);
    assert(Math.sin(at("cr",201+i)/65536*Math.PI*2)<-.96);
  }
});

test("one silent wave, one short answer even on a slow screen", () => {
  for (const hz of [15,30,60,120]) {
    const {g,cars,step,horns} = fixture();
    const sequence=[];
    let latest=-1;
    for (let i=0;i<hz*2;i++) {
      step(1/hz);
      const lamp=cars.findIndex(c=>c.left && c.right);
      if (lamp>=0 && latest!==lamp) {
        assert.equal(cars[lamp].left, 2);
        assert.equal(cars[lamp].right, 2);
        sequence.push(lamp);
      }
      latest=lamp;
    }
    assert.deepEqual(sequence,[0,1,2]);
    assert(!horns.length && cars.every(c=>c.dirty && !c.left && !c.right && !c.brake));
    g.speed=0;
    assert(step(1/hz,true));
    for (let i=0;i<2*hz;i++) assert(!step(1/hz,i%3===0));
    assert.deepEqual(horns.map(h=>h.x),cars.map(c=>c.x));
    assert(cars.every(c=>!c.brake && !c.left && !c.right));
  }
});

test("never touch a borrowed, displaced or absent car or persist a light into a mission", () => {
  const {g,cars,step,horns,parked} = fixture();
  cars[0].own=true;
  cars[1].x++;
  parked.delete("1,3,203");
  assert(!step(.05,true));
  for (let i=0;i<22;i++) step(.05);
  assert(!horns.length && cars.every(c=>!c.dirty));
  cars[0].own=false;
  assert(step(.05,true));
  for(let i=0;i<4;i++) step(.05);
  assert(cars[0].left && cars[0].right && horns.length===1);
  step(.05,false,false);
  assert(!cars[0].left && !cars[0].right && !cars[0].brake);
  g.mode="walk";
  assert(!step(.05,true));
});
