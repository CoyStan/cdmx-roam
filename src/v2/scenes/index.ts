import { recesses } from "./recesses";
import type { Game } from "../../core/types";
import type { Swarm } from "../../world/furniture-material";
import type { Block, Post } from "../../world/furniture-place";
import { romaTrunks } from "../../world/roma-canopy";
import { stallActors } from "./actors";
import { detailedStreets } from "../../core/env";
import { fittings } from "./orizaba";
import { Piece, streetBatch } from "./batch";
import { refreshLayout, type Contact } from "./contacts";
import { dogModels, parkDogs } from "./dogs";
import { errands, handProps } from "./errands";
import { encounters } from "./encounters";
import { early, fronts, frontVersion, registerShops, late, shopModels, type Front } from "./shops";
import { curbModels, curbside } from "./sidewalk";
import { standModels } from "./stands";
import { cafeContacts, cafeFronts } from "../../turno/cafe/site";

export async function createStreets(g: Game, blocks: Map<string, Block>, posts: (add: Contact) => void) {
  const small = g.quality.mobile || g.quality.tier === "low";
  const models = new Map<string, Piece>();
  shopModels(models);
  fittings(models);
  curbModels(models);
  standModels(models);
  dogModels(models);
  handProps(models);
  const [batch, people] = await Promise.all([streetBatch(models, small), stallActors(g, small)]);
  g.scene.add(batch.mesh);
  const rooms = detailedStreets ? recesses() : null;
  if (rooms) g.scene.add(rooms.glass);
  for (const c of g.chunks.list.values()) registerShops(c);
  g.chunks.onAdd.push(registerShops);
  const scene = encounters(g, batch, people);
  const dogs = parkDogs(g, batch);
  const contacts = (add: Contact) => {
    scene.contacts(add);
    dogs.contacts(add);
    posts(add);
  };
  let lx = Infinity,
    lz = Infinity,
    last = "",
    staticCount = 0,
    enabled = false,
    cafe = false,
    delay = 0,
    version = -1;
  const solid: number[] = [],
    lit: number[] = [],
    drops: number[] = [];
  const contact: Contact = (x, z, r) => {
    solid.push(x, z, r);
  };
  // Refill static records only on movement, a clock change or a tile load.
  function refill() {
    lx = g.focus.x;
    lz = g.focus.z;
    last = g.time;
    batch.begin();
    rooms?.begin(lx,lz);
    solid.length = lit.length = drops.length = 0;
    version = frontVersion;
    const riding = g.mode === "drive";
    const radius = riding ? (small ? 43 : 69) : small ? 35 : 64,
      near: Front[] = [];
    for (const c of g.chunks.list.values()) {
      if (Math.abs(c.x - lx) > radius + 376 || Math.abs(c.z - lz) > radius + 376) continue;
      romaTrunks(c, lx, lz, contact);
      const map = fronts.get(c.data);
      if (!map) continue;
      for (const row of map.values())
        for (const q of row) {
          const x = q.x + c.x,
            z = q.z + c.z;
          if ((x - lx) ** 2 + (z - lz) ** 2 < (radius + 8) ** 2) near.push({ ...q, x, z });
        }
    }
    // Adjacent wall runs and even neighbouring chunk owners participate in
    // the same decision. Use a stable priority, never iteration order.
    near.sort((a, b) => a.seed - b.seed || a.x - b.x || a.z - b.z);
    for (let i = 0; i < near.length; i++) {
      const q = near[i];
      let taken = 0;
      for (let j = 0; j < i; j++) {
        const b = near[j];
        if ((q.x - b.x) ** 2 + (q.z - b.z) ** 2 < ((q.w + b.w) * 0.5 + 1.15) ** 2) taken |= 1 << b.id;
      }
      for (let k = 0; k < 12 && taken & (1 << q.id); k++) q.id = (q.id + 5) % 12;
      const { x, z, a, id, alt } = q,
        d2 = (x - lx) ** 2 + (z - lz) ** 2;
      if (d2 > radius ** 2) continue;
      // Foto Roma and the mural already have a facade at this intersection.
      if ((Math.abs(x-892.4)<6.1 && Math.abs(z-1215)<1.8) ||
          (Math.abs(x-910.4)<2 && Math.abs(z-1242.5)<7.1)) continue;
      // Keep the painted ice-pop shop at the Lafragua bus stop.
      if (q.seed===64645 && q.bay===0 && Math.abs(x-1485.23)<.1 && Math.abs(z+846.78)<.1) continue;
      // Include the shelves that project out of the shop onto the pavement.
      if (g.arrivals?.reserved(x, z, q.w * .5 + .55) || g.arrivals?.overlaps(x, z, q.w * .5 + .55)) continue;
      const sx = q.w / 5,
        sy = (q.h - 0.15) / 3.6;
      const sin = Math.sin(a),
        cos = Math.cos(a),
        side = alt ? 1 : -1;
      if (!small && d2 < 34 ** 2 && q.h > 3.65) {
        const u = side * q.w * 0.46;
        drops.push(x + u * cos + 0.1 * sin, q.h - 0.06, z - u * sin + 0.1 * cos, sin, cos);
      }
      const shut = g.time === "noche" && !late(id);
      // Corner bakeries have a continuous painted rack on both faces.
      // Keep that display and the modelled tray in front of the wall.
      const deep = !riding && rooms && id !== 7 && d2 <= 33 ** 2 && rooms.glass.count <= 254 && q.h > 3.25;
      // Never cut a window if its interior did not fit in the batch.
      if (!batch.put((deep ? "deep" : "shop") + id + "." + alt, x, 0.15, z, a, sx, sy, 1)) continue;
      if (deep) rooms.bay(x,z,a,sx,sy,side,shut);
      if (d2 < 34 ** 2 && Math.abs(g.collider.floor(x + sin, z + cos, 0.3) - 0.15) < 0.02)
        batch.put("threshold", x, 0.15, z, a, sx, 1, id === 1 ? 1.48 : 1);
      if (!riding && d2 <= 35 ** 2 && q.h > 3.25) {
        batch.put("service"+side+"."+((q.seed+q.bay)%4),x,.15,z,a,sx,sy,1);
        if (!deep && !shut && ![0,4,6,9,11].includes(id)) {
          const shift = -side*.59*sx;
          batch.put("mullions",x+shift*cos,.15,z-shift*sin,a,sx,sy,1);
        }
      }
      const drop = shut ? 2.46 : g.time === "atardecer" && early(id) ? 1.01 : early(id) ? 0.22 : 0;
      if (drop)
        batch.put(
          deep ? "slats" : "shutter",
          x - side * 0.59 * sx * cos + 0.18 * sin,
          0.15 + 2.599 * sy,
          z + side * 0.59 * sx * sin + 0.18 * cos,
          a,
          sx,
          drop * sy,
          1,
        );
      if (id === 0 && !shut) batch.put("masa", x - side * 0.59 * sx * cos, 0.15, z + side * 0.59 * sx * sin, a, sx, sy, 1);
      if (!shut && sy > 0.94 && [0, 1, 4, 6, 7, 9].includes(id)) batch.put("awning" + id, x, 0.15, z, a, sx, sy, 1);
      if (!shut && d2 < 32 ** 2) lit.push(x + 0.5 * sin, z + 0.5 * cos, a, q.w);
      if (d2 < 18 ** 2) {
        const at = (u: number, v: number, r: number) => contact(x + cos * u * sx + sin * v, z - sin * u * sx + cos * v, r);
        if (id === 1) for (let j = -1; j <= 1; j++) at(-side * 0.59 + 0.69 * j, 0.32, 0.2);
        if (id === 4 || id === 5 || id === 10) at(side * 0.89, 0.32, 0.19);
        if ([0, 4, 6, 9, 11].includes(id)) for (let u = -1.57; u <= 1.57; u += 0.38) at(-side * 0.59 + u, 0.207, 0.19);
      }
      if (!deep && (id === 8 || id === 5 || id === 3) && d2 < 27 ** 2)
        batch.put(
          "poster" + alt,
          x + 1.78 * side * sx * cos + 0.151 * sin,
          1.98,
          z - 1.78 * side * sx * sin + 0.151 * cos,
          a,
          sx,
          0.94,
        );
    }
    curbside(g, batch, blocks.values(), small, contact);
    cafe = cafeFronts.has(g);
    if (cafe) cafeContacts(contact);
    staticCount = batch.count;
  }
  const invalidate = () => {
    lx = Infinity;
  };
  g.chunks.onRemove.push(invalidate);
  g.chunks.onAdd.push(invalidate);
  const owner = {},
    discs: Game["collider"]["dynamic"] = [];
  const add: Contact = (x, z, r) => {
    if ((x - g.focus.x) ** 2 + (z - g.focus.z) ** 2 > 13 ** 2) return;
    const list = g.collider.dynamic;
    // Traffic reuses and mutates list entries after the player tick. Keep
    // authored positions in solid[], never retain a vehicle-owned object.
    const d = discs[used];
    const next = d?.owner === owner ? d : { x, z, r, owner };
    next.x = x;
    next.z = z;
    next.r = r;
    discs[used++] = next;
    list.push(next);
  };
  let used = 0, layoutChanged = false;
  function clearDiscs() {
    const list = g.collider.dynamic;
    while (list.length && list[list.length - 1].owner === owner) list.pop();
    used = 0;
  }
  function resetContacts() {
    invalidate();
    clearDiscs();
    if (enabled) refreshLayout(g, [], () => {});
  }
  g.on("teleport", resetContacts);
  g.on("mode", resetContacts);
  return {
    update(dt: number) {
      clearDiscs();
      const riding = g.mode === "drive" && g.vehicle === "moto";
      const on = g.mode === "walk" || riding;
      if (!on && !enabled) return false;
      if (!on) {
        enabled = false;
        batch.mesh.visible = false;
        rooms?.begin();
        scene.draw(dt, false);
        dogs.clear();
        invalidate();
        return true;
      }
      enabled = true;
      let changed = false;
      delay -= dt;
      if (cafe !== cafeFronts.has(g) || last !== g.time || (g.focus.x - lx) ** 2 + (g.focus.z - lz) ** 2 > (riding ? 49 : 16) || (version !== frontVersion && delay <= 0)) {
        refill();
        delay = 0.4;
        changed = true;
      }
      batch.begin(staticCount);
      scene.draw(dt, true);
      if (riding) dogs.clear();
      else {
        dogs.draw(dt);
        errands(g, batch);
      }
      batch.end();
      const dirty = scene.changed() || changed;
      layoutChanged = dogs.moved() || dirty;
      return dirty;
    },
    // The camera can replace the plate batch independently of a shop refill.
    // Publish both lists after that decision and before the player moves.
    syncContacts(postsChanged: boolean) {
      if (!enabled) return;
      contacts(add);
      for (let i = 0; i < solid.length; i += 3) add(solid[i], solid[i + 1], solid[i + 2]);
      if (layoutChanged || postsChanged) refreshLayout(g, solid, contacts);
    },
    // A service lead from a real utility pole to the nearest shop on
    // its side. The soffit must face the pole and the span must be clear.
    wire(wires: Swarm, poles: Post[]) {
      if (!enabled || !drops.length) return;
      for (const p of poles) {
        if ((p.x - lx) ** 2 + (p.z - lz) ** 2 > 32 ** 2) continue;
        let best = 11 ** 2,
          to = -1;
        for (let i = 0; i < drops.length; i += 5) {
          const dx = p.x - drops[i],
            dz = p.z - drops[i + 2],
            d2 = dx * dx + dz * dz;
          if (d2 >= best || dx * drops[i + 3] + dz * drops[i + 4] < 2.2) continue;
          if (g.collider.sweep(p.x, p.z, drops[i], drops[i + 2], 4) < 0.98) continue;
          best = d2;
          to = i;
        }
        if (to >= 0) wires.push(p.x, p.y + 5.53, p.z, 0.52, drops[to], drops[to + 1], drops[to + 2], 0.015);
      }
    },
    light(glow: Swarm, pool: Swarm, steam: Swarm) {
      if (!enabled) return;
      scene.light(glow, pool, steam);
      for (let i = 0; i < lit.length; i += 4) pool.push(lit[i], 0.172, lit[i + 1], lit[i + 2], lit[i + 3] * 0.6, 1.9, 0.3, 4);
    },
  };
}
