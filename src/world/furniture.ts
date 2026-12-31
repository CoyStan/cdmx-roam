// Street furniture and night light. Everything solid shares one batched draw that
// is refilled as the camera moves; halos, pools, wires and water add one each.
import { ArrivalSpace, propBounds } from "./arrival-space";
import { stops as stalls } from "../v2/scenes/stands";
import { createStreets } from "../v2/scenes";
import { SceneryBatch } from "./scenery-batch";
import { parkingProps } from "./parking-props";
import { createStreetPlates } from "./street-plates";
import { Matrix4, PointLight, type BufferGeometry } from "three";
import { env } from "../core/env";
import { readPack } from "../core/pack";
import type { Chunk, Game, System } from "../core/types";
import type { PropSet } from "./landmarks";
import { createBirds } from "./furniture-birds";
import { createFlags, createPaper, MASTS } from "./furniture-cloth";
import { AMBER, CYCLE, cables, furnitureMaterial, GREEN, halos, jets, lampOn, lampSeed, pools, screen } from "./furniture-material";
import { drawnModels, FLAG, furnitureGeometry, SIGNAL_HEAD } from "./furniture-models";
import { chance, KINDS, LAMPS, Placer, SIGNAL_KIND, STRIDE, type Block, type Garland, type Post } from "./furniture-place";

/** Light seen by the traffic that arrives at a signal. `rot` is the heading of the signal (or of the lane, the axis is what counts), `time` is env.uTime.value. Neighbours are out of step on purpose: a green wave. */
export function signalPhase(x: number, z: number, rot: number, time: number): "red" | "yellow" | "green" {
  const axis = Math.abs(Math.sin(rot)) > Math.abs(Math.cos(rot)) ? 0 : 1, t = (((time + x * 0.045 + z * 0.03 + (axis * CYCLE) / 2) % CYCLE) + CYCLE) % CYCLE;
  return t < GREEN ? "green" : t < AMBER ? "yellow" : "red";
}

const WARM = [[1, 0.66, 0.34], [1, 0.45, 0.14]];
type Pack = { pos: Int16Array; nor: Int8Array; tone: Uint8Array; idx: Uint16Array };
async function packedModels(): Promise<Record<string, BufferGeometry[]>> {
  const { meta, arrays: r } = await readPack<Pack>("props/props.bin"), out: Record<string, BufferGeometry[]> = {};
  for (const [id, lods] of Object.entries<[number, number, number, number][]>(meta.models)) out[id] = lods.map(([v, nv, i, ni]) => furnitureGeometry(Float32Array.from(r.pos.subarray(v * 3, (v + nv) * 3), (q) => q / meta.q), r.nor.subarray(v * 3, (v + nv) * 3), 3, r.tone.slice(v * 4, (v + nv) * 4), r.idx.subarray(i, i + ni)));
  return out;
}

export async function createFurniture(g: Game, props: PropSet[], arrivals: { x: number; z: number }[], warmStreetPlates = false): Promise<System> {
  const tier = g.quality.tier, high = tier === "high", low = tier === "low", share = high ? 1 : low ? 0.5 : 0.72;
  const models = { ...(await packedModels().catch((e) => { console.error("props", e); return {}; })), ...drawnModels() } as Record<string, BufferGeometry[]>;
  const blocks = new Map<string, Block>();
  const fixed = [{ ...FLAG, r: 7.7 }, ...MASTS.map(([x, z]) => ({ x, z, r: .5 })), ...stalls.map(p => ({ ...p, r: 2 }))];
  const space = g.arrivals = new ArrivalSpace(arrivals, propBounds(models), blocks, fixed);
  space.land(g.focus);
  const MAX = high ? 3400 : low ? 1300 : 2200, all = Object.values(models).flat();
  const batch = new SceneryBatch(MAX, all.reduce((s, m) => s + m.getAttribute("position").count, 0), all.reduce((s, m) => s + m.getIndex()!.count, 0), furnitureMaterial());
  batch.castShadow = batch.receiveShadow = true; batch.frustumCulled = false; batch.sortObjects = false; g.scene.add(batch);
  const ids = Object.fromEntries(Object.entries(models).map(([k, l]) => [k, l.map((m) => { const id = batch.addGeometry(m); m.dispose(); return id; })]));
  const kinds = KINDS.map((k, i) => { const id = ids[k.models] ?? [], far = k.far.map((f, q) => (i < LAMPS && q ? f * (low ? 0.6 : high ? 1 : 0.8) : f * share)); return { ...k, id, far2: far.map((f) => f * f), last: far[far.length - 1] ** 2 }; });
  const parking = parkingProps(g, batch);
  const slots = Array.from({ length: MAX }, () => { const s = batch.addInstance(0); batch.setVisibleAt(s, false); return s; });
  const glow = halos(high ? 1500 : low ? 420 : 900), light = pools(high ? 420 : low ? 120 : 260), wires = cables(high ? 900 : low ? 260 : 560), water = jets(96), flags = createFlags(!!models.flagpole, g.quality.mobile), paper = createPaper(high ? 72 : low ? 24 : 48), birds = createBirds(g, high ? 70 : low ? 24 : 44);
  g.scene.add(glow.mesh, light.mesh, wires.mesh, water.mesh, flags, paper.mesh, birds.mesh);
  const bulbs = Array.from({ length: high ? 4 : low ? 0 : 2 }, () => { const l = new PointLight(0xffb066, 0, 21, 1.7); l.position.set(0, -50, 0); g.scene.add(l); return { l, x: 0, y: 0, z: 0, tone: 0, seed: 0, power: 0, on: false }; });

  const placer = new Placer(g, props), queue: Chunk[] = [...g.chunks.list.values()];
  g.chunks.onAdd.push((c) => queue.push(c)); g.chunks.onRemove.push((c) => { blocks.delete(c.cx + "," + c.cz); const i = queue.indexOf(c); if (i >= 0) queue.splice(i, 1); });
  const plates = createStreetPlates(g, warmStreetPlates);
  const streets = await createStreets(g, blocks, plates.contacts).catch(e => { console.error("street detail", e); return null; });
  const eye = g.camera.position, wantHalo = high ? 780 : low ? 330 : 540;
  function build(limit: number, at: { x: number; z: number } = eye) {
    let best = -1, d = limit; for (let i = 0; i < queue.length; i++) { const c = queue[i], q = Math.max(Math.abs(c.x - at.x), Math.abs(c.z - at.z)) - 256; if (q < d) { d = q; best = i; } }
    if (best < 0) return false; const c = queue.splice(best, 1)[0]; try { blocks.set(c.cx + "," + c.cz, placer.build(c)); } catch (e) { console.error("furniture chunk", e); } return true;
  }
  const m = new Matrix4(), near: number[] = [], poles: Post[] = [], strings: Garland[] = [], pairs = new Set<number>(); let used = 0;
  const show = (gid: number, x: number, y: number, z: number, rot: number, s: number) => {
    if (used >= MAX || gid === undefined) return; const c = Math.cos(rot) * s, n = Math.sin(rot) * s, e = m.elements; e[0] = c; e[2] = -n; e[5] = s; e[8] = n; e[10] = c; e[12] = x; e[13] = y; e[14] = z;
    const slot = slots[used++]; batch.setGeometryIdAt(slot, gid); batch.setMatrixAt(slot, m); batch.setVisibleAt(slot, true);
    return slot;
  };
  function refill() {
    const ex = eye.x, ez = eye.z, before = used; used = 0; near.length = poles.length = strings.length = 0; glow.begin(); light.begin(); water.begin();
    parking.begin();
    streets?.light(glow, light, water);
    if (Math.hypot(FLAG.x - ex, FLAG.z - ez) < 2600) show(ids.flagpole[0], FLAG.x, 0.15, FLAG.z, 0.12, 1);
    for (const [x, z] of MASTS) if (Math.hypot(x - ex, z - ez) < 500) show(ids.mast[0], x, 0.15, z, 0, 1);
    const sorted = [...blocks.values()].sort((a, b) => Math.hypot(a.x - ex, a.z - ez) - Math.hypot(b.x - ex, b.z - ez)), halo2 = wantHalo * wantHalo, pool2 = (high ? 230 : low ? 90 : 160) ** 2;
    for (const b of sorted) {
      if (Math.max(Math.abs(b.x - ex), Math.abs(b.z - ez)) - 256 > wantHalo) continue;
      const D = b.data;
      for (let i = 0, o = 0; i < b.n; i++, o += STRIDE) {
        const x = D[o], z = D[o + 2], d2 = (x - ex) ** 2 + (z - ez) ** 2, k = kinds[b.kind[i]]; if (d2 > halo2 || (d2 > k.last && !k.light)) continue;
        const y = D[o + 1], rot = D[o + 3], s = D[o + 4];
        if (space.hides(x, z, b.kind[i], rot, s)) continue;
        if (d2 < k.last) {
          let q = 0;
          while (d2 > k.far2[q]) q++;
          const slot = show(k.id[Math.min(q, k.id.length - 1)], x, y, z, rot, s);
          const kind = k.models;
          if (slot !== undefined && (kind === "cone" || kind === "crate" || kind === "bucket")) {
            parking.show(slot, kind, x, z, rot);
          }
        }
        if (k.light && (k.light.night ? d2 < 90000 : true)) {
          const l = k.light, sn = Math.sin(rot), cs = Math.cos(rot), lx = x + sn * l.z * s, lz = z + cs * l.z * s, ly = y + l.y * s, kind = l.night ? 4 : lampSeed(x, z), w = l.tone;
          glow.push(lx, ly, lz, l.glow * (l.night ? 1 : s), WARM[0][0], WARM[0][1] + (WARM[1][1] - WARM[0][1]) * w, WARM[0][2] + (WARM[1][2] - WARM[0][2]) * w, kind);
          if (d2 < pool2) light.push(x + sn * l.z * 1.5, Math.max(y, 0.15) + 0.035, z + cs * l.z * 1.5, rot, l.pool[0] * s, l.pool[1] * s, w, kind);
          if (d2 < 4900 && ly - y > 1.5) near.push(lx, ly - 0.35, lz, w, kind);
        }
        if (k.steam && d2 < 3600) { const [a, h, f, q] = k.steam, sn = Math.sin(rot), cs = Math.cos(rot); water.push(x + a * cs + f * sn, y + h, z - a * sn + f * cs, 1, 0.5, 0, 0.3, q); }
        if (b.kind[i] === SIGNAL_KIND && d2 < 62500) {
          // Both lenses and the traffic controller use the phase at the
          // pole. Keep the root and facing in the unused colour channels.
          const sn = Math.sin(rot), cs = Math.cos(rot), axis = Math.abs(sn) > Math.abs(cs) ? 2 : 3;
          const f = (SIGNAL_HEAD.z + .05) * s, arm = SIGNAL_HEAD.x * s;
          glow.push(x + arm*cs + f*sn, y + SIGNAL_HEAD.y*s, z - arm*sn + f*cs, s, x, z, rot, axis);
          glow.push(x + .02*s*cs + f*sn, y + SIGNAL_HEAD.side*s, z - .02*s*sn + f*cs, s, x, z, rot, axis);
        }
      }
      for (const p of b.posts) if ((p.x - ex) ** 2 + (p.z - ez) ** 2 < 44100) poles.push(p);
      for (const q of b.garlands) if ((q.ax - ex) ** 2 + (q.az - ez) ** 2 < (190 * share) ** 2) strings.push(q);
      for (const f of b.fountains) if ((f.x - ex) ** 2 + (f.z - ez) ** 2 < 48400) spout(f.x, f.y, f.z, f.r);
    }
    for (const f of FOUNTAINS) if ((f.x - ex) ** 2 + (f.z - ez) ** 2 < 62500) for (const [r, y, n, v, inward, size] of f.rings) for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); water.push(f.x + c * r, y, f.z + s * r, 0, -c * inward, v, -s * inward, size); }
    for (let i = used; i < before; i++) batch.setVisibleAt(slots[i], false);
    parking.finish();
    glow.end(); light.end(); water.end(); paper.fill(strings); hang();
  }
  function spout(x: number, y: number, z: number, r: number) {
    water.push(x, y + 0.2, z, 0, 0, Math.min(7.5, 3.2 + r * 0.9), 0, 0.085); if (r < 1.6) return;
    const n = r > 4 ? 8 : 6, v = 3.6 + r * 0.22; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, c = Math.cos(a), s = Math.sin(a), q = r * 0.78; water.push(x + c * q, y + 0.1, z + s * q, 0, (-c * q * 0.8 * 4.9) / v, v, (-s * q * 0.8 * 4.9) / v, 0.05); }
  }
  /** Wires from each post to the next one on both sides, and to the houses. */
  function hang() {
    wires.begin(); pairs.clear();
    for (let i = 0; i < poles.length; i++) {
      const p = poles[i], c = Math.cos(p.rot), s = Math.sin(p.rot);
      for (const sign of [1, -1]) {
        let best = -1, score = 74;
        for (let j = 0; j < poles.length; j++) { if (j === i) continue; const q = poles[j], dx = q.x - p.x, dz = q.z - p.z, u = (dx * c - dz * s) * sign, v = Math.abs(dx * s + dz * c); if (u < 14 || u > 62 || v > 17) continue; if (u + v * 1.4 < score) { score = u + v * 1.4; best = j; } }
        if (best < 0) continue; const key = Math.min(i, best) * 4096 + Math.max(i, best); if (pairs.has(key)) continue; pairs.add(key);
        const q = poles[best], qc = Math.cos(q.rot), qs = Math.sin(q.rot), flip = c * qc + s * qs < 0 ? -1 : 1, wire = (f: number, h0: number, h1: number, sag: number, r: number) => wires.push(p.x + s * f, p.y + h0, p.z + c * f, sag, q.x + qs * f * flip, q.y + h1, q.z + qc * f * flip, r);
        for (const f of [-0.7, -0.2, 0.55, 1.05]) wire(f, 9.18, 9.18, 0.45 + score * 0.004, 0.011);
        for (let k = 0; k < 6; k++) { const a = chance(p.x, q.z, k), b = chance(q.x, p.z, k + 9); wire((a - 0.5) * 0.24, 5.45 + a * 0.65, 5.45 + b * 0.65, 0.5 + a * b * 1.5, 0.01 + b * 0.016); }
      }
      if (!p.drops) { // Service cables to the facades across the street and behind.
        p.drops = []; for (const [turn, far] of [[0.25, 26], [-0.4, 26], [Math.PI + 0.7, 10]]) { const a = p.rot + turn, dx = Math.sin(a) * far, dz = Math.cos(a) * far, f = g.collider.sweep(p.x, p.z, p.x + dx, p.z + dz, 5.2); if (f < 0.98 && f * far > 1) p.drops.push(p.x + dx * f, 4.6 + chance(p.x, p.z, turn) * 1.2, p.z + dz * f); }
      }
      if ((p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 < 14400) for (let k = 0; k < p.drops.length; k += 3) { const a = chance(p.x, p.z, k); wires.push(p.x, p.y + 5.9, p.z, 0.35 + a, p.drops[k], p.drops[k + 1], p.drops[k + 2], 0.011); if (a > 0.5) wires.push(p.x, p.y + 5.7, p.z, 0.8 + a, p.drops[k] + 0.6, p.drops[k + 1] - 0.4, p.drops[k + 2] + 0.3, 0.009); }
    }
    streets?.wire(wires, poles);
    wires.end();
  }
  /** The real lights walk to the closest lamps, off while they move. */
  function lamps(dt: number) {
    if (!bulbs.length) return; const night = env.uNight.value, hx = g.focus.x + Math.sin(g.heading) * 5, hz = g.focus.z + Math.cos(g.heading) * 5, taken = new Set<number>();
    const score = (i: number) => Math.hypot(near[i] - hx, near[i + 2] - hz), want: number[] = [];
    if (night > 0.12) for (let n = 0; n < bulbs.length; n++) { let best = -1, d = 48; for (let i = 0; i < near.length; i += 5) { if (taken.has(i)) continue; const s = score(i); if (s < d) { d = s; best = i; } } if (best < 0) break; taken.add(best); want.push(best); }
    const free: number[] = []; for (const w of want) { const has = bulbs.find((b) => b.on && Math.abs(b.x - near[w]) + Math.abs(b.z - near[w + 2]) < 0.1); if (!has) free.push(w); }
    for (const b of bulbs) {
      const keep = b.on && want.some((w) => Math.abs(b.x - near[w]) + Math.abs(b.z - near[w + 2]) < 0.1); if (!keep) b.power -= dt * 2.6;
      if (!keep && b.power <= 0) { b.power = 0; b.on = false; const w = free.shift(); if (w !== undefined) { b.on = true; b.x = near[w]; b.y = near[w + 1]; b.z = near[w + 2]; b.tone = near[w + 3]; b.seed = near[w + 4]; b.l.position.set(b.x, b.y, b.z); b.l.color.setRGB(1, 0.66 - 0.2 * b.tone, 0.36 - 0.2 * b.tone); } }
      if (keep) b.power = Math.min(1, b.power + dt * 1.8);
      b.l.intensity = Math.max(0, b.power) * (b.seed > 1.5 ? Math.min(1, night * 3) * 9 : lampOn(b.seed, night) * (18 + b.y * 6.5)) * Math.min(1, 0.25 + night);
    }
  }

  // The visible set can already contain furniture at an unscheduled
  // recovery point. Refresh it before the first frame after the handoff.
  const protect = (p: { x: number; z: number }) => {
    if (!p) return;
    if (g.mode === "drive") {
      // Driving chooses a lane up to 160 m away on this same event.
      while (build(180, p));
      return;
    }
    space.land(p);
    refill();
  };
  g.on("teleport", protect);
  g.on("mode", protect);
  while (build(260)); refill();
  let px = eye.x, pz = eye.z, dirty = true, idle = 0;
  return {
    name: "furniture",
    update(dt) {
      if (streets?.update(dt)) dirty = true;
      if (queue.length && build(wantHalo)) dirty = true;
      const refresh = (idle += dt) > 0.3 && (dirty || (eye.x - px) ** 2 + (eye.z - pz) ** 2 > 49);
      if (refresh) { idle = 0; dirty = false; px = eye.x; pz = eye.z; refill(); }
      const postsChanged = plates(refresh);
      streets?.syncContacts(postsChanged);
      g.renderer.getDrawingBufferSize(screen.uScreen.value); flags.visible = MASTS.some(([x, z]) => Math.hypot(x - eye.x, z - eye.z) < 420) || Math.hypot(FLAG.x - eye.x, FLAG.z - eye.z) < 3000;
      lamps(dt); birds.update(dt); parking.update(dt);
    },
  };
}
/** Rings of jets: radius, height of the mouth, jets, speed upwards, speed to the centre, drop size. */
const FOUNTAINS: { x: number; z: number; rings: [number, number, number, number, number, number][] }[] = [
  { x: -416.39, z: 206.91, rings: [[10.2, 1.3, 16, 7.6, 2.6, 0.075], [4.4, 3.4, 10, 4.2, -1.7, 0.06]] },
  { x: 142.31, z: 772.45, rings: [[10.4, 1.2, 14, 7.2, 2.4, 0.075], [5.2, 1.6, 8, 5.4, -1.2, 0.06]] },
  { x: -199.82, z: 1717.88, rings: [[4.2, 0.8, 6, 5.2, 0, 0.06]] },
];
