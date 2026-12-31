// The vector city shared by the minimap and the atlas. Paths are cut in cells and
// built the first time they are seen.
import { readPack } from "../core/pack";
import type { Chunk, Edge, Game, Lang, Place } from "../core/types";
import { asset } from "../core/asset";
import { street } from "./dom";

export const INK = { land: "#1c2334", beyond: "#131826", block: "#2b344a", park: "#2c5a45", water: "#2a5f8c", plaza: "#45425a", gold: "#f6c14b", pink: "#ff2d8f", cream: "#f8f1e4" };
const ROAD = [["#46506a", 1.2], ["#5a657f", 1.6], ["#8d95a8", 2.1], ["#c9c6c0", 2.6], ["#fff3dc", 3.2]] as const; // Colour and least width in px, minor to major.
const PAPER = { land:"#f7f0db", beyond:"#e2e6d5", block:"#e3d8b9", park:"#9bc396", water:"#73bab4", plaza:"#ead2a3" };
const PRINT_ROAD = [["#c2ccc0",.8], ["#aebfb6",1], ["#94aba2",1.3], ["#708e83",1.7], ["#436e65",2.6]] as const;
const group = (e: Edge) => (e.cls === 7 ? -1 : e.cls <= 1 ? 4 : e.cls === 2 ? 3 : e.cls === 3 ? 2 : e.cls === 6 ? 0 : 1);
const CELL = 512, KEY = (i: number, j: number) => (i + 64) * 256 + j + 64;
export type View = { x: number; z: number; w: number; h: number; scale: number }; // Centre in metres, size in px, px per metre.
type Hero = { id: string; name: string; x: number; z: number; height: number };
type World = { outline: [number, number][]; bounds: [number, number, number, number]; colonias: string[]; grid: { x: number; z: number; w: number; h: number; cell: number; data: number[] } };
export type Label = { text: string; x: number; z: number; a: number; rank: number };

// Use real distances for the rule and its grid, even between zoom stops.
export function mapInterval(scale: number, maxWidth: number) {
  const m = maxWidth / scale, unit = 10 ** Math.floor(Math.log10(m));
  return (m >= unit * 5 ? 5 : m >= unit * 2 ? 2 : 1) * unit;
}

function margins(c: CanvasRenderingContext2D, v: View) {
  const step = mapInterval(v.scale, 110) * v.scale;
  const ox = (v.w * .5 - v.x * v.scale) % step, oy = (v.h * .5 - v.z * v.scale) % step;
  // The hatch stops at the playable boundary. Draw onto the same sheet,
  // before the opaque ground plan, to avoid another clip or texture.
  c.beginPath();
  for (let x = (ox + oy) % 9 - v.h - 9; x < v.w; x += 9) {
    c.moveTo(x, v.h); c.lineTo(x + v.h, 0);
  }
  c.lineWidth = .7; c.strokeStyle = "#9cb8ab6e"; c.stroke();
  c.beginPath();
  for (let x = ox; x < v.w; x += step) { c.moveTo(x, 0); c.lineTo(x, v.h); }
  for (let y = oy; y < v.h; y += step) { c.moveTo(0, y); c.lineTo(v.w, y); }
  c.strokeStyle = "#739c8f72"; c.lineWidth = .8; c.stroke();
  c.beginPath();
  for (let x = ox; x < v.w; x += step) for (let y = oy; y < v.h; y += step) {
    c.moveTo(x - 2, y); c.lineTo(x + 2, y); c.moveTo(x, y - 2); c.lineTo(x, y + 2);
  }
  c.strokeStyle = "#6e948880"; c.lineWidth = 1; c.stroke();
}

/** Small invitations shared with the Atlas. Only opening one loads its game. */
export type MapActivity = {
  area: string; character: string; startInfo: Place; invitation: Record<Lang, string>;
  canStart(): boolean;
  start(): Promise<boolean>;
};

export class City {
  readonly activities: MapActivity[] = [];
  bounds: [number, number, number, number] = [0, 0, 1, 1];
  private outline = new Path2D();
  heroes: Hero[] = []; colonias: Label[] = []; streets: Label[] = [];
  ready = false; version = 0;
  /** Drawn over the atlas by a running mission. */
  pins: ((c: CanvasRenderingContext2D, sx: (x: number) => number, sy: (z: number) => number) => void) | null = null;
  /** Hosts can reserve the map even before an activity has drawn its HUD. */
  missionBusy?: () => boolean;
  private cells = new Map<number, Map<number, Path2D>>(); private areas: { green?: Path2D; water?: Path2D; plaza?: Path2D } = {};
  private blocks = new WeakMap<Chunk, Path2D>(); private lines: { color: string; path: Path2D }[] = [];
  constructor(private g: Game) {}
  async load() {
    const [m, world] = await Promise.all([readPack<Record<"go" | "wo" | "po", Uint32Array> & Record<"gp" | "wp" | "pp", Float32Array>>("world/map.bin"), this.g.worldIndex ?? fetch(asset("world/world.json")).then((r) => r.json() as Promise<World>)]);
    for (const [x, z] of world.outline) this.outline.lineTo(x, z);
    this.outline.closePath();
    const a = m.arrays, rings = (o: Uint32Array, p: Float32Array) => { const d = new Path2D(); for (let i = 0; i + 1 < o.length; i++) { for (let k = o[i]; k < o[i + 1]; k++) d[k === o[i] ? "moveTo" : "lineTo"](p[k * 2], p[k * 2 + 1]); d.closePath(); } return d; };
    this.areas = { green: rings(a.go, a.gp), water: rings(a.wo, a.wp), plaza: rings(a.po, a.pp) }; this.bounds = world.bounds;
    for (const e of this.g.graph.edges) {
      const k = group(e); if (k < 0) continue;
      const p = e.pts, mid = (p.length >> 2) * 2, c = KEY(Math.floor(p[mid] / CELL), Math.floor(p[mid + 1] / CELL)), wide = Math.max(1, Math.min(9, Math.round(e.half / 1.6))), id = k * 16 + wide;
      const cell = this.cells.get(c) ?? this.cells.set(c, new Map()).get(c)!, d = cell.get(id) ?? cell.set(id, new Path2D()).get(id)!;
      d.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) d.lineTo(p[i], p[i + 1]);
    }
    for (const l of this.g.graph.metrobus) { const path = new Path2D(); l.pts.forEach(([x, z], i) => path[i ? "lineTo" : "moveTo"](x, z)); this.lines.push({ color: l.color ?? "#f2a33c", path }); }
    this.label(world); this.ready = true; this.version++;
  }
  private label(w: World) {
    // Colonias: the centre of the widest piece that carries each name.
    const g = w.grid, sum = new Map<number, [number, number, number]>(); let at = 0;
    for (let i = 0; i < g.data.length; i += 2) for (let k = 0; k < g.data[i + 1]; k++, at++) { const s = sum.get(g.data[i]) ?? sum.set(g.data[i], [0, 0, 0]).get(g.data[i])!; s[0]++; s[1] += at % g.w; s[2] += Math.floor(at / g.w); }
    const best = new Map<string, Label>(), total = new Map<string, number>();
    for (const [id, [n, x, z]] of sum) { const text = w.colonias[id]; if (!text) continue; total.set(text, (total.get(text) ?? 0) + n); const l = { text, x: g.x + (x / n + 0.5) * g.cell, z: g.z + (z / n + 0.5) * g.cell, a: 0, rank: n }; if (!best.has(text) || best.get(text)!.rank < n) best.set(text, l); }
    this.colonias = [...best.values()].map((l) => ({ ...l, rank: total.get(l.text)! })).sort((a, b) => b.rank - a.rank);
    // Streets: the longest straight stretches of every named street, spaced along it.
    const names = new Map<string, Edge[]>(); for (const e of this.g.graph.edges) if (e.name && e.cls <= 5) (names.get(e.name) ?? names.set(e.name, []).get(e.name)!).push(e);
    for (const [text, edges] of names) {
      const length = edges.reduce((s, e) => s + e.length / (e.back ? 1 : 2), 0), major = Math.min(...edges.map((e) => e.cls)), put: [number, number][] = [];
      for (const e of [...edges].sort((a, b) => b.length - a.length)) {
        const o = { x: 0, z: 0, dx: 0, dz: 0 }; this.g.graph.at(e, e.length / 2, o);
        if (put.some(([x, z]) => Math.hypot(x - o.x, z - o.z) < 620)) continue; put.push([o.x, o.z]);
        let a = Math.atan2(o.dz, o.dx); if (a > Math.PI / 2) a -= Math.PI; if (a <= -Math.PI / 2) a += Math.PI;
        this.streets.push({ text: street(text), x: o.x, z: o.z, a, rank: (7 - major) * 4000 + length - put.length * 900 }); if (put.length > 5) break;
      }
    }
    this.streets.sort((a, b) => b.rank - a.rank);
  }
  /** Draws the ground plan. Leaves the context in the same state. */
  draw(c: CanvasRenderingContext2D, v: View, homes: boolean, print = false) {
    const hw = v.w / 2 / v.scale, hh = v.h / 2 / v.scale, px = 1 / v.scale;
    const ink = print ? PAPER : INK, roads = print ? PRINT_ROAD : ROAD;
    c.save(); c.fillStyle = ink.beyond; c.fillRect(0, 0, v.w, v.h);
    if (print) margins(c, v);
    c.translate(v.w / 2, v.h / 2); c.scale(v.scale, v.scale); c.translate(-v.x, -v.z);
    if (print) {
      c.strokeStyle = "#f7f0db"; c.lineWidth = 9 * px; c.stroke(this.outline);
      c.strokeStyle = "#6a8e82"; c.lineWidth = 2.5 * px; c.stroke(this.outline);
    }
    c.fillStyle = ink.land; c.fill(this.outline); c.clip(this.outline);
    if (this.areas.plaza) { c.fillStyle = ink.plaza; c.fill(this.areas.plaza, "evenodd"); c.fillStyle = ink.park; c.fill(this.areas.green!, "evenodd"); c.fillStyle = ink.water; c.fill(this.areas.water!, "evenodd"); }
    if (homes) { c.fillStyle = ink.block; for (const k of this.g.chunks.list.values()) if (Math.abs(k.x - v.x) < hw + 256 && Math.abs(k.z - v.z) < hh + 256) c.fill(this.block(k)); }
    c.lineCap = c.lineJoin = "round";
    const seen: Map<number, Path2D>[] = [];
    for (let i = Math.floor((v.x - hw) / CELL) - 1; i <= Math.floor((v.x + hw) / CELL) + 1; i++) for (let j = Math.floor((v.z - hh) / CELL) - 1; j <= Math.floor((v.z + hh) / CELL) + 1; j++) { const m = this.cells.get(KEY(i, j)); if (m) seen.push(m); }
    const least = v.scale < 0.16 ? 2 : v.scale < 0.3 ? 1 : 0, thin = Math.min(1, 0.35 + v.scale * 0.9);
    for (let k = least; k < 5; k++) {
      const [color, min] = roads[k];
      c.strokeStyle = color;
      for (let w = 1; w < 10; w++) {
        const weight = Math.max(w * 3.2 * .86, min * px * thin);
        c.lineWidth = print ? Math.min(weight, (1 + .55 * k) * px) : weight;
        for (const m of seen) { const p = m.get(k * 16 + w); if (p) c.stroke(p); }
      }
    }
    c.lineWidth = print ? 1.65 * px : Math.max(2.4, 1.6 * px);
    for (const l of this.lines) { c.strokeStyle = print ? "#c45736" : l.color; c.stroke(l.path); }
    c.restore();
  }
  private block(k: Chunk) {
    let p = this.blocks.get(k); if (p) return p;
    p = new Path2D(); const { bv, bn } = k.data; let at = 0;
    for (const n of bn) { for (let i = 0; i < n; i++, at += 2) p[i ? "lineTo" : "moveTo"](k.x + bv[at] / 50, k.z + bv[at + 1] / 50); p.closePath(); }
    this.blocks.set(k, p); return p;
  }
}

export function diamond(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill = INK.gold) {
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.lineWidth = r * 0.42; c.strokeStyle = "#171c2a"; c.stroke(); c.fillStyle = fill; c.fill();
}
export function arrow(c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  c.save(); c.translate(x, y); c.rotate(turn); c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.74, r * 0.8); c.lineTo(0, r * 0.4); c.lineTo(-r * 0.74, r * 0.8); c.closePath();
  c.lineJoin = "round"; c.lineWidth = r * 0.42; c.strokeStyle = "#fff"; c.stroke(); c.fillStyle = INK.pink; c.fill(); c.restore();
}
