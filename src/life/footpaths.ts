import { streetBlocked } from "../v2/scenes/contacts";
import { fondaBlocked } from "../turno/fonda-site";
import { customerBlocked } from "../turno/route";
// Obstacles for walkers only. The driving and player colliders stay untouched.
import { project } from "../core/region";
import type { Chunk, Game } from "../core/types";
import type { Car, Fleet } from "../drive/fleet";
import { STREET_LIFE_PLACEMENTS } from "../v2/props/street_life";
import { FLAG } from "../world/furniture-models";
import { MASTS } from "../world/furniture-cloth";
import { KINDS, Placer, STRIDE } from "../world/furniture-place";
import type { PropSet } from "../world/landmarks";

export type Fixture = { kind: string; x: number; z: number; rot: number; scale: number };
type Solid = { x: number; z: number; sin: number; cos: number; w: number; l: number; fixture?: Fixture };
type Ring = { c: Chunk; first: number; end: number; b: number };
type CarCells = { i0: number; i1: number; j0: number; j1: number; extent: number; width: number; radius: number };
const nearby = (car: Car, focus: Game["focus"]) => Math.abs(car.x-focus.x) <= 150 && Math.abs(car.z-focus.z) <= 150;
const key = (x: number, z: number) => Math.floor(x / 8) * 65536 + Math.floor(z / 8);
function insert<T>(cells: Map<number, T[]>, item: T, x0: number, z0: number, x1: number, z1: number) {
  for (let i = Math.floor(x0 / 8); i <= Math.floor(x1 / 8); i++)
    for (let j = Math.floor(z0 / 8); j <= Math.floor(z1 / 8); j++) {
      const k = i * 65536 + j;
      let cell = cells.get(k);
      if (!cell) cells.set(k, cell = []);
      cell.push(item);
    }
}
function inside(v: Int16Array, first: number, end: number, x: number, z: number) {
  let hit = false;
  for (let i = first, j = end - 1; i < end; j = i++) {
    const az = v[2 * i + 1], bz = v[2 * j + 1];
    if ((az > z) !== (bz > z) && x < v[2 * i] + (v[2 * j] - v[2 * i]) * (z - az) / (bz - az)) hit = !hit;
  }
  return hit;
}
// Half extents of the solid part below head height, local X and Z, optional Z offset.
const sizes: Record<string, number[]> = {
  banca_alameda: [.96, .38, -.055], puesto_tacos_lona: [1.15, .82, .31], tacos: [1.37, .81, -.12],
  triciclo_tamales: [1.17, .56], tamales: [1.3, .62], maceton_reforma: [.76, .75], planter: [.94, .94],
  bin: [.36, .36], cone: [.25, .25], bucket: [.26, .26], crate: [.4, .4], bollard: [.13, .13],
  parabus_reforma: [2.04, .66, -.07], metrobus: [2.8, .44, -.32], modulo_policia: [1.16, 1.14],
  carro_organillero: [.81, .3], ecobici_bici: [.33, .97], ecobici_dock: [1.8, 1], ecobici: [3.25, 1.15],
  acceso_metro: [2.33, 1.95], metro: [2.8, 2.3], totem_metro_cdmx: [.63, .35], el_david: [14.1, 14.1],
  kiosco_flores_cdmx: [1.36, 1.16], metrobus_estacion: [2.33, 15.46], puesto_periodicos_cdmx: [1.72, 1],
  revistas: [1.6, 1], toldo_tianguis_rosa: [1.81, 1.46], signal: [.23, .23],
};
const trunks = [.54, 1.35, 1.15, 1.13, .47]; // Includes roots and the tapered ahuehuete in flora.ts.
const empty: never[] = [];
export class Footpaths {
  private solids = new Map<number, Solid[]>();
  private buildings = new Map<number, Ring[]>();
  private active = new Set<Chunk>();
  private placer: Placer;
  private signals: Fixture[] = [];
  readonly fixtures: Fixture[] = [];
  private cars = new Map<number, Car[]>();
  private coverage = new Map<Car, CarCells>();
  private pool: Car[][] = [];
  constructor(private g: Game, props: PropSet[], private fleet?: Fleet) {
    this.placer = new Placer(g, props);
  }

  private add(x: number, z: number, rot: number, w: number, l = 0, fixture?: Fixture) {
    const pad = Math.hypot(w, l) + 1;
    insert(this.solids, { x, z, sin: Math.sin(rot), cos: Math.cos(rot), w, l, fixture }, x - pad, z - pad, x + pad, z + pad);
  }
  private furniture(kind: string, x: number, z: number, rot: number, scale: number) {
    const s = { kind, x, z, rot, scale };
    if (kind === "signal") this.signals.push(s);
    if (["banca_alameda", "puesto_tacos_lona", "tacos", "tamales", "triciclo_tamales", "parabus_reforma", "metrobus", "revistas", "puesto_periodicos_cdmx", "kiosco_flores_cdmx"].includes(kind)) this.fixtures.push(s);
    const [w, l, offset = 0] = sizes[kind] ?? [.22, .22];
    this.add(x + Math.sin(rot) * offset * scale, z + Math.cos(rot) * offset * scale, rot, w * scale, l * scale, s);
  }
  private index(c: Chunk) {
    const d = c.data;
    for (let i = 0; i < d.pk.length; i++) if (d.pk[i] < trunks.length)
      this.add(c.x + d.pp[2*i]/50, c.z + d.pp[2*i+1]/50, 0, trunks[d.pk[i]] * d.ps[i]/100);
    if (!this.fleet) for (let i = 0; i < d.cs.length; i++)
      this.add(c.x + d.cp[2*i]/50, c.z + d.cp[2*i+1]/50, d.cr[i] * Math.PI/32768, 1.07, 2.75);
    const block = this.placer.build(c), p = block.data;
    for (let i = 0, j = 0; i < block.n; i++, j += STRIDE)
      this.furniture(KINDS[block.kind[i]].models, p[j], p[j+2], p[j+3], p[j+4]);
    for (const f of block.fountains) this.add(f.x, f.z, 0, f.r);
    for (let b = 0, first = 0; b < d.bn.length; b++) {
      const end = first + d.bn[b];
      if (d.bh[b]) {
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let i = first; i < end; i++) {
          const x = c.x + d.bv[2*i]/50, z = c.z + d.bv[2*i+1]/50;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        }
        insert(this.buildings, { c, b, first, end }, x0, z0, x1, z1);
      }
      first = end;
    }
  }

  // Rebuild only when the set of nearby chunks changes. Include a margin for
  // objects which extend across a seam and use hysteresis on the way out.
  sync() {
    const { chunks, focus } = this.g;
    let dirty = false;
    for (const c of this.active) if (chunks.list.get(c.cx + "," + c.cz) !== c || Math.max(Math.abs(c.x-focus.x), Math.abs(c.z-focus.z)) > 460) {
      this.active.delete(c); dirty = true;
    }
    for (const c of chunks.list.values()) if (Math.max(Math.abs(c.x-focus.x), Math.abs(c.z-focus.z)) < 412 && !this.active.has(c)) {
      this.active.add(c); dirty = true;
    }
    if (!dirty) return false;
    this.solids.clear(); this.buildings.clear(); this.fixtures.length = this.signals.length = 0;
    for (const c of this.active) this.index(c);
    this.add(FLAG.x, FLAG.z, 0, 5.4, 5.4);
    for (const [x,z] of MASTS) this.add(x,z,0,.2);
    for (const s of STREET_LIFE_PLACEMENTS) {
      const { x, z } = project(s.lat, s.lon);
      this.furniture(s.kind.startsWith("metrobus") ? "metrobus" : s.kind.startsWith("metro") ? "metro" : s.kind, x, z, s.heading ?? 0, s.scale ?? 1);
    }
    return true;
  }

  signal(x: number, z: number) {
    let best: Fixture | undefined, d = 14*14;
    for (const signal of this.signals) {
      const q = (signal.x-x)**2 + (signal.z-z)**2;
      if (q < d) { best = signal; d = q; }
    }
    return best;
  }

  private unindex(car: Car, box: CarCells) {
    for (let i = box.i0; i <= box.i1; i++) for (let j = box.j0; j <= box.j1; j++) {
      const key = i*65536+j, cell = this.cars.get(key)!;
      const last = cell.pop()!;
      if (last !== car) cell[cell.indexOf(car)] = last;
      if (!cell.length) { this.cars.delete(key); this.pool.push(cell); }
    }
  }

  // The shared dynamic discs stop at 62 m. With the fleet we can check the
  // entire crowd radius and the corners between bumper discs.
  traffic() {
    if (!this.fleet) return;
    const f = this.g.focus;
    let active = 0;
    for (const car of this.fleet.cars) {
      if (!nearby(car, f)) continue;
      active++;
      const { nose, tail, width } = car.kind;
      // The largest query is a 2.7 m crossing check. This radius covers
      // all headings. The narrow phase still uses the live car transform.
      const extent = Math.max(nose,-tail);
      const box = this.coverage.get(car);
      const r = box && extent === box.extent && width === box.width ? box.radius : Math.hypot(extent, width/2) + 2.7;
      const i0 = Math.floor((car.x-r)/16), i1 = Math.floor((car.x+r)/16);
      const j0 = Math.floor((car.z-r)/16), j1 = Math.floor((car.z+r)/16);
      if (box) {
        if (i0 === box.i0 && i1 === box.i1 && j0 === box.j0 && j1 === box.j1) continue;
        this.unindex(car, box);
        box.i0 = i0; box.i1 = i1; box.j0 = j0; box.j1 = j1;
        box.extent = extent; box.width = width; box.radius = r;
      } else {
        this.coverage.set(car, { i0, i1, j0, j1, extent, width, radius: r });
      }
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const k = i*65536+j;
          let cell = this.cars.get(k);
          if (!cell) this.cars.set(k, cell = this.pool.pop() ?? []);
          cell.push(car);
        }
    }
    // All current cars have an entry now. Only scan for departures when
    // there are extra entries, including a replacement in the same slot.
    if (active !== this.coverage.size) for (const car of this.coverage.keys()) {
      if (this.fleet.cars.has(car) && nearby(car, f)) continue;
      this.unindex(car, this.coverage.get(car)!);
      this.coverage.delete(car);
    }
  }
  vehicle(x: number, z: number, r: number) {
    if (!this.fleet) {
      for (const d of this.g.collider.dynamic) if ((x-d.x)**2 + (z-d.z)**2 < (d.r+r)**2) return true;
      return false;
    }
    const cars = this.cars.get(Math.floor(x/16)*65536 + Math.floor(z/16));
    if (cars) for (const car of cars) {
      const bound = Math.max(car.kind.nose,-car.kind.tail) + car.kind.width/2 + r;
      if (Math.abs(x-car.x) <= bound && Math.abs(z-car.z) <= bound && car.reach(x,z) < r) return true;
    }
    return false;
  }
  blocked(x: number, z: number, r: number, seat?: Fixture) {
    if (streetBlocked(this.g, x, z, r) || fondaBlocked(this.g, x, z, r) || customerBlocked(this.g, x, z, r)) return true;
    const k = key(x, z);
    for (const o of this.solids.get(k) ?? empty) {
      if (seat && seat === o.fixture) continue;
      const dx = x-o.x, dz = z-o.z;
      if (!o.l) { if (dx*dx + dz*dz < (o.w+r)**2) return true; }
      else if (Math.abs(dx*o.cos - dz*o.sin) < o.w+r && Math.abs(dx*o.sin + dz*o.cos) < o.l+r) return true;
    }
    for (const { c, first, end, b } of this.buildings.get(k) ?? empty) {
      const u = (x-c.x)*50, v = (z-c.z)*50;
      if (!inside(c.data.bv, first, end, u, v)) continue;
      const { bho, bhi, bhv } = c.data as Chunk["data"] & { bho?: Uint32Array; bhi?: Uint32Array; bhv?: Int16Array };
      let courtyard = false;
      if (bho && bhi && bhv) for (let h = bho[b]; h < bho[b+1]; h++) if (inside(bhv, bhi[h], bhi[h+1], u, v)) { courtyard = true; break; }
      if (!courtyard) return true;
    }
    return false;
  }
}
