import type { Game } from "../../core/types";
import { CAT } from "../../world/furniture-models";
import { chance, inCentro, KINDS, STRIDE, type Block } from "../../world/furniture-place";
import type { Batch } from "./batch";
import { Piece, label, postcard, brass, cream, iron, oak } from "./batch";
import type { Contact } from "./contacts";
import { within } from "./encounters";
import { plant } from "./shops";

export function curbModels(models: Map<string, Piece>) {
  const bench = new Piece(),
    rack = new Piece(),
    pit = new Piece(),
    kiosk = new Piece();
  for (let j = 0; j < 5; j++) {
    bench.box(0, 0.443, j * 0.098 - 0.19, 1.814, 0.056, 0.083, j % 2 ? oak : 0xb47448);
    if (j < 3) bench.box(0, 0.63 + j * 0.109, -0.232 - j * 0.017, 1.8, 0.09, 0.043, oak);
  }
  for (const u of [-0.67, 0.67]) {
    bench
      .box(u, 0.392, 0, 0.082, 0.063, 0.55, iron)
      .box(u, 0.196, 0, 0.076, 0.39, 0.435, iron)
      .box(u, 0.61, -0.251, 0.077, 0.55, 0.053, iron, CAT.METAL, 0, -0.15);
  }
  for (const z of [-0.24, 0.24])
    rack.pipe(
      [
        [-0.45, 0, z],
        [-0.45, 0.75, z],
        [-0.37, 0.86, z],
        [0.37, 0.86, z],
        [0.45, 0.75, z],
        [0.45, 0, z],
      ],
      0.034,
      0.034,
      6,
      0x388e86,
      CAT.METAL,
    );
  for (let s of [-1, 1]) {
    pit.box(0.68 * s, 0.019, 0, 0.07, 0.053, 1.427, 0x77716b).box(0, 0.019, 0.68 * s, 1.29, 0.055, 0.07, 0x77716b);
    for (let j = 0; j < 10; j++) pit.box(0.47 * s, 0.024, j * 0.13 - 0.59, 0.31, 0.025, 0.044, 0x494641);
    kiosk.box(s * 0.81, 1.16, 0, 0.103, 2.32, 0.77, iron);
  }
  pit.box(0, 0.012, 0, 1.335, 0.017, 1.335, 0x594638);
  kiosk
    .box(0, 0.4, 0, 1.59, 0.8, 0.72, 0x136359)
    .box(0, 1.41, -0.31, 1.57, 1.22, 0.105, oak)
    .box(0, 2.281, 0, 1.96, 0.157, 1.13, 0x1c564c)
    .box(0, 2.045, 0.304, 1.66, 0.321, 0.169, iron)
    .panel(0, 2.046, 0.398, 1.61, 0.329, label(10));
  for (let j = 0; j < 3; j++) {
    kiosk.box(0, 0.859 + j * 0.34, 0.083, 1.57, 0.079, 0.66, cream);
    for (let n = 0; n < 4; n++) kiosk.panel(n * 0.388 - 0.58, 1.031 + j * 0.34, 0.244, 0.354, 0.243, postcard((n + j) % 4));
  }
  const bin = new Piece()
    .lathe(
      0,
      0,
      [
        [0.192, 0],
        [0.229, 0.69],
        [0.25, 0.706],
        [0.25, 0.778],
        [0.167, 0.798],
        [0.15, 0.715],
        [0, 0.715],
      ],
      10,
      iron,
      CAT.METAL,
    )
    .lathe(
      0,
      0,
      [
        [0.226, 0.553],
        [0.236, 0.636],
      ],
      10,
      brass,
    );
  const planter = new Piece().box(0, 0.22, 0, 1.395, 0.44, 0.615, 0x907562).box(0, 0.424, 0, 1.48, 0.094, 0.66, 0xb99773);
  for (let j = -1; j <= 1; j++) plant(planter, j * 0.433, 0.177, 0, true);
  const patch = new Piece().box(0, 0.005, 0, 0.788, 0.008, 0.576, 0x9d948a);
  patch.box(0.303, 0.012, 0.15, 0.115, 0.004, 0.097, 0xb7afa5);
  for (const [id, obj] of Object.entries({ bench, rack, pit, kiosk, bin, planter, patch })) models.set(id, obj);
}

// Offset from the kerb on the furniture strip. Require a continuous 1.6 m
// walking lane behind it and a margin from crosswalks, roots and saved props.
export function curbside(g: Game, batch: Batch, blocks: Iterable<Block>, small: boolean, add: Contact) {
  const { x: cx, z: cz } = g.focus,
    r = small ? 30 : 54;
  const centro = inCentro(cx, cz),
    roma = cx > -140 && cx < 1650 && cz > 425 && cz < 1990;
  if (!centro && !roma && !(cx > -1510 && cx < 2300 && Math.abs(cz + 0.49 * cx) < 370)) return;
  const occupied: number[] = [];
  for (const block of blocks) {
    if (Math.abs(block.x - cx) > r + 268 || Math.abs(block.z - cz) > r + 268) continue;
    for (let i = 0; i < block.n; i++) {
      const x = block.data[i * STRIDE],
        z = block.data[i * STRIDE + 2];
      if ((x - cx) ** 2 + (z - cz) ** 2 < (r + 6) ** 2) occupied.push(x, z, KINDS[block.kind[i]].light?.night ? 2.1 : 0.58);
    }
  }
  for (const c of g.chunks.list.values()) {
    if (Math.abs(c.x - cx) > r + 264 || Math.abs(c.z - cz) > r + 264) continue;
    const d = c.data;
    for (let i = 0; i < d.pk.length; i++) {
      if (d.pk[i] > 4) continue;
      const x = c.x + d.pp[i * 2] / 50,
        z = c.z + d.pp[i * 2 + 1] / 50;
      if ((x - cx) ** 2 + (z - cz) ** 2 > (r + 5) ** 2) continue;
      occupied.push(x, z, Math.max(0.95, d.ps[i] / 90));
      if ((x - cx) ** 2 + (z - cz) ** 2 > (small ? 17 : 31) ** 2) continue;
      const road = g.graph.nearest(x, z, 17);
      if (!road || road.distance - road.edge.half < 0.78 || road.distance - road.edge.half > 3.69) continue;
      const y = g.collider.floor(x, z, 0.3);
      if (y > 0.12 && y < 0.22) batch.put("pit", x, y, z, Math.atan2(-road.dz, road.dx));
    }
  }
  const p = { x: 0, z: 0, dx: 0, dz: 0 },
    r2 = r * r;
  const clear = (x: number, z: number, d: number) => {
    if (g.arrivals?.reserved(x, z, d) || g.arrivals?.overlaps(x, z, d)) return false;
    for (let j = 0; j < occupied.length; j += 3)
      if ((occupied[j] - x) ** 2 + (occupied[j + 1] - z) ** 2 < (occupied[j + 2] + d) ** 2) return false;
    return true;
  };
  // The Álvaro Obregón promenades are split into short graph edges at
  // driveways. Use the continuous kerb for these three measured gaps.
  const gaps: [number, number, number, string, number][] = [
    [1269.19, 892.24, 1.79, "planter", 0.69],
    [1293.68, 886.92, 1.79, "bench", 0.89],
    [1310.65, 882.97, 1.79, "rack", 0.46],
  ];
  for (const [x, z, a, kind, w] of gaps) {
    if ((x - cx) ** 2 + (z - cz) ** 2 > r2 || !clear(x, z, 1.35)) continue;
    const y = g.collider.floor(x, z, 0.3);
    if (Math.abs(y - 0.15) > 0.025 || g.collider.resolve({ x, z }, 0.84, y)) continue;
    const turn = a + Math.PI / 2;
    batch.put(kind, x, y, z, turn);
    occupied.push(x, z, 3.45);
    for (const u of [0, w - 0.26, 0.26 - w]) add(x + u * Math.cos(turn), z - u * Math.sin(turn), 0.3);
  }
  let count = 0;
  const choices = centro
    ? ["bench", "kiosk", "bin", "bench", "planter", "rack"]
    : roma
      ? ["planter", "bench", "rack", "bin", "kiosk", "planter"]
      : ["bench", "rack", "planter", "bench", "bin", "rack"];
  for (const e of g.graph.around(cx, cz, r + 20)) {
    if (!e.name || e.cls < 1 || e.cls > 5 || e.length < 21 || e.walk & 8) continue;
    for (let t = 9 + chance(e.id, 5) * 5; t < e.length - 9; t += 14.5) {
      g.graph.at(e, t, p);
      if ((p.x - cx) ** 2 + (p.z - cz) ** 2 > (r + 16) ** 2) continue;
      for (const side of [-1, 1]) {
        if (!(e.walk & (side > 0 ? 1 : 2))) continue;
        const nx = -p.dz * side,
          nz = p.dx * side,
          angle = Math.atan2(-nx, -nz);
        const u = p.x + nx * e.half,
          v = p.z + nz * e.half;
        if ((u - cx) ** 2 + (v - cz) ** 2 > r2 || !withinSidewalk(g, u, v, nx, nz)) continue;
        const roll = chance(e.id, side * t);
        if (!small && roll < 0.29) {
          const x = u + nx * 1.97,
            z = v + nz * 1.97,
            y = g.collider.floor(x, z, 0.3);
          if (y > 0.13 && y < 0.17 && clear(x, z, 0.43)) batch.put("patch", x, y, z, angle, 1, 0.96, 1);
        }
        const x = u + nx * 0.94,
          z = v + nz * 0.94;
        if (!clear(x, z, 1.31) || within(x, z, 4) || g.collider.resolve({ x, z }, 1.13, 0.16)) continue;
        const gate = 3.09;
        if (
          g.collider.sweep(x, z, u + nx * gate, v + nz * gate, 1) < 1 ||
          g.collider.resolve({ x: u + nx * 2.34, z: v + nz * 2.34 }, 0.81, 0.17)
        )
          continue;
        const kind = choices[Math.floor(roll * choices.length)];
        const half = kind === "bin" ? 0.23 : kind === "rack" ? 0.46 : kind === "planter" ? 0.71 : 0.9;
        const y = g.collider.floor(x, z, 0.3);
        if (
          Math.abs(y - 0.15) > 0.026 ||
          [-1, 1].some((sign) => Math.abs(g.collider.floor(x + p.dx * sign * half, z + p.dz * sign * half, 0.3) - y) > 0.04)
        )
          continue;
        batch.put(kind, x, y, z, angle);
        const radius = kind === "bin" ? 0.244 : kind === "kiosk" ? 0.392 : 0.29,
          spread = half - radius;
        add(x, z, radius);
        if (spread > 0.12) for (const f of [-spread, spread]) add(x + p.dx * f, z + p.dz * f, radius);
        occupied.push(x, z, 2);
        if (++count >= (small ? 6 : 17)) return;
      }
    }
  }
}
function withinSidewalk(g: Game, x: number, z: number, nx: number, nz: number) {
  for (const off of [0.44, 1.37, 2.97]) if (Math.abs(g.collider.floor(x + off * nx, z + off * nz, 0.3) - 0.15) > 0.026) return false;
  return g.collider.floor(x - nx * 0.6, z - nz * 0.6, 0.3) < 0.08;
}
