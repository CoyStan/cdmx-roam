// Node 22+. Optional arguments: city root, check-enclosures JSON, check-traps JSON.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadCity, SKINS } from "./headless-world.mjs";

const [, , root, enclosed, streets] = process.argv;
const {world, game, graph, entries, limits, skins, backToStreet} = await loadCity({root, log:console.log});
const e = entries.get("auditorio_nacional"), angle = e.mount.rotation_rad;
const c = Math.cos(angle), s = Math.sin(angle);
const stairs = [];
for (const lateral of [-35,0,35]) {
  const x = e.x + c*lateral + s*100, z = e.z - s*lateral + c*100;
  const p = {x,z};
  let y = .15, change = 0, top = 0;
  for (const sign of [-1,1]) for (let i=0; i<350; i++) {
    p.x += sign*s*.1; p.z += sign*c*.1;
    world.resolve(p,.32,y);
    const next = world.floor(p.x,p.z,y,true);
    top = Math.max(top,next);
    change = Math.max(change,Math.abs(next-y));
    y = next;
  }
  stairs.push({lateral,top,change,drift:Math.hypot(p.x-x,p.z-z)});
}
console.log({stairs});
const candidates = enclosed ? JSON.parse(readFileSync(enclosed)).candidates : [];
const blocked = streets ? JSON.parse(readFileSync(streets)).streets.list : [];
for (const {stopped:[x,z]} of blocked) candidates.push({x,z,skin:"sharp"});
for (const skin of SKINS) candidates.push({x:-2849.89,z:158.06,skin});
let checked = 0, maxDistance = 0;
const failures = [];
if (backToStreet) for (const skin of SKINS) {
  skins(skin);
  for (const t of candidates) {
    if (t.skin !== skin) continue;
    checked++;
    game.focus.set(t.x,t.y??.15,t.z);
    const {x,z} = backToStreet(game,limits);
    // A service lane may be closer to the sidewalk of a wide boulevard.
    const road = graph.around(x,z,40).some(edge =>
      edge.cls<=6 && edge.fwd+edge.back && graph.nearest(x,z,edge.half+1.36,e=>e===edge));
    maxDistance = Math.max(maxDistance,Math.hypot(x-t.x,z-t.z));
    if (!road || !limits.contains(x,z,10,true)
      || world.resolve({x,z},.32,world.floor(x,z,.15)) || world.onRoad(x,z))
      failures.push({t,x,z,road,asphalt:world.onRoad(x,z)});
  }
}
console.log(JSON.stringify({checked,maxDistance,failed:failures.length,examples:failures.slice(0,5)}));
assert(stairs.every(p=>p.top>5.5 && p.change<.4 && p.drift<.2));
assert.equal(checked,candidates.length);
assert.equal(failures.length,0);
