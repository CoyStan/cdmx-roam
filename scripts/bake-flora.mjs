// node scripts/bake-flora.mjs. All geometry, leaf sprays and bark are made here.
// Keep the first six heights in canopy.py order. Variants share the same envelope
// and never change the packed height or the crown radii used by ground-map.ts.
import { Vector3 } from "three";
import { gzipSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";
import { chromium } from "playwright";
import { createServer } from "vite";
const OUT = "public/flora/";
mkdirSync(OUT, { recursive: true });
const classes = [
  [12.11, 8, "jacaranda", "jacaranda", "jacaranda"],
  [11.26, 8, "jacaranda", "jacaranda", "jacaranda"],
  [12.32, 8, "ficus", "trueno", "ficus", "trueno"],
  [24.7, 10.5, "ahuehuete", "ahuehuete", "ahuehuete"],
  [17.25, 8.5, "fresno", "eucalyptus", "fresno", "eucalyptus"],
  [16.6, 3.6, "palma", "palma", "palma"],
];
const MODELS = [];
for (let v = 0; v < 4; v++)
  classes.forEach(([top, width, ...species], group) => {
    if (species[v]) MODELS.push({ top, width, group, species: species[v], variant: v });
  });
let seed = 5;
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t,
  range = (a, b) => mix(a, b, R());
const step = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const V = (...p) => new Vector3(...p),
  polar = (a, r, h) => V(Math.cos(a) * r, h, Math.sin(a) * r);
const out = { position: [], off: [], normal: [], tint: [], leaf: [], index: [] },
  meta = [];
const shade = (col, value) => col.map((x) => x * value);
const wood = [0.159, 0.125, 0.101];
// Linear albedo, height of first fork, radial trunk size, scaffolds,
// cards per terminal branch, and aspect of a spray.
const profiles = {
  jacaranda: [[0.104, 0.168, 0.052], 0.29, 0.32, 9, 15, 0.86],
  ficus: [[0.067, 0.133, 0.047], 0.26, 0.43, 10, 17, 1],
  trueno: [[0.08, 0.158, 0.057], 0.3, 0.29, 9, 17, 1.14],
  ahuehuete: [[0.095, 0.154, 0.05], 0.22, 0.72, 13, 15, 1.43],
  fresno: [[0.108, 0.177, 0.056], 0.27, 0.38, 10, 15, 1],
  eucalyptus: [[0.099, 0.158, 0.085], 0.36, 0.32, 9, 13, 1.21],
};

// Sweep connected rings along each crooked limb. A shared radial frame keeps
// the grain running up the bark through bends, including the flared foot.
function limb(put, line, radii, sides, color, trunk) {
  let axis = V(1, 0, 0),
    row;
  line.forEach((p, i) => {
    const dir = line[Math.min(i + 1, line.length - 1)]
      .clone()
      .sub(line[Math.max(i - 1, 0)])
      .normalize();
    const z = axis.clone().cross(dir).normalize();
    axis = dir.clone().cross(z).normalize();
    const next = [];
    for (let j = 0; j <= sides; j++) {
      const a = (j * 2 * Math.PI) / sides,
        n = axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a));
      const flute = Math.cos(5 * a + 0.17 * i) * (trunk && i < 2 ? 0.21 : 0.055);
      const pos = p.clone().addScaledVector(n, radii[i] * (1 + flute));
      next.push(
        put(
          pos.toArray(),
          [0, 0, 0],
          n.toArray(),
          shade(color, 1 + flute),
          4,
          [j / sides, i / (line.length - 1)],
          trunk ? [0.45, 0.9, 1, 0.93, 0.77, 0.62, 0.47][i] : 0.58,
          0,
          0,
          trunk ? clamp((i * i) / 9) : 1,
        ),
      );
      if (i && j) out.index.push(row[j - 1], next[j - 1], row[j], next[j - 1], next[j], row[j]);
    }
    row = next;
  });
}

function branchingTree(m, put, mid) {
  const { species, top: H, width: W, variant: v } = m;
  const [green, fork, thick, arms, count, aspect] = profiles[species];
  const jac = species === "jacaranda",
    cypress = species === "ahuehuete",
    gum = species === "eucalyptus";
  const bark = gum ? [0.263, 0.229, 0.185] : cypress ? [0.154, 0.113, 0.086] : wood;
  const lean = range(-0.08, 0.08),
    h = fork + range(-0.035, 0.035);
  const stem = [0, 0.032, 0.12, h, h + 0.105, h + 0.205, h + 0.32].map((y, i) =>
    V(H * (lean * y + 0.013 * Math.sin(i * 1.6)), y * H, H * 0.019 * Math.sin(i * 0.94) * Math.min(1, i * 0.46)),
  );
  limb(
    put,
    stem,
    [1.56, 1.17, 1, 0.89, 0.68, 0.45, 0.16].map((x) => x * thick),
    mid ? 5 : 10,
    bark,
    true,
  );

  // Lower arms spread out, upper arms climb. Forks share a centre with their
  // clusters. Deliberately leave clear space between neighbouring scaffolds.
  const clusters = [];
  for (let i = 0; i < arms; i++) {
    const t = i / (arms - 1),
      a = i * 2.4 + range(-0.43, 0.43),
      start = stem[3 + Math.floor(t * 2.95)];
    const reach = W * range(0.82, 1.0) * Math.sqrt(1 - t * 0.92);
    const height = H * (mix(jac ? 0.57 : gum ? 0.6 : 0.45, 0.91, t) + range(-0.055, 0.055));
    const end = polar(a, reach, height);
    const bend = start
      .clone()
      .lerp(end, 0.34)
      .add(polar(a + 1.57, range(-0.115, 0.115) * W, range(0.005, 0.09) * H));
    const split = bend
      .clone()
      .lerp(end, 0.58)
      .add(polar(a - 1.57, 0.062 * W, 0.006 * H));
    const r = thick * range(0.35, 0.53) * (1 - t * 0.26);
    limb(put, [start, bend, split, end], [r, r * 0.73, r * 0.42, 0.018], mid ? 3 : 5, bark);
    const inBloom = jac && R() < [0, 0.72, 1][v];
    for (const side of [0, -1, 1]) {
      const p = side ? split.clone().add(polar(a + side * range(0.65, 1.6), W * range(0.19, 0.39), H * range(0.035, 0.155))) : end;
      if (side) {
        const elbow = split
          .clone()
          .lerp(p, 0.53)
          .add(polar(a, 0.055 * W, -0.03 * H));
        limb(put, mid ? [split, p] : [split, elbow, p], mid ? [r * 0.38, 0.014] : [r * 0.38, r * 0.25, 0.014], 3, bark);
      }
      const bloom = inBloom && R() < 0.86;
      clusters.push({ p, a, bloom, size: range(0.82, 1.16), hue: range(0.78, 1.22) });
    }
  }
  // Bake diffuse occlusion from the actual neighbourhood above each spray.
  // Distribute the resident subset through every cluster at both mesh levels.
  for (const { p, a, bloom, size, hue } of clusters) {
    const n = jac && v === 0 && m.group === 1 ? 9 : count;
    for (let j = 0; j < n; j++) {
      const resident = j % 5 < 2,
        yaw = j * 2.4 + a,
        u = range(-1, 1);
      const offset = polar(yaw, Math.sqrt(1 - u * u), u).multiplyScalar(range(0.078, 0.24) * W * size);
      offset.y *= aspect;
      const c = p.clone().add(offset);
      let shadeAbove = 0;
      for (const b of clusters) {
        const dx = b.p.x - c.x,
          dz = b.p.z - c.z,
          dy = b.p.y - c.y;
        shadeAbove += clamp(1 - (dx * dx + dz * dz) / (0.14 * W * W)) * step(-0.15 * W, 0.14 * W, dy);
      }
      const light = clamp(1.09 - 0.14 * shadeAbove - 0.22 * (1 - c.y / H), 0.4, 1);
      const normal = offset
        .clone()
        .normalize()
        .addScaledVector(V(c.x / W, 0.7, c.z / W), 0.87)
        .normalize();
      const layer = bloom && R() < 0.87 ? 0 : gum || cypress || jac ? 2 : 1;
      const color = shade(layer === 0 ? [0.218, 0.137, 0.348] : green, hue * range(0.78, 1.18));
      const ang = yaw + range(-0.8, 0.8),
        tilt = gum || cypress ? range(-1.25, 0.56) : range(-1.36, 1.36);
      const span = W * range(0.105, 0.161) * size * (cypress ? 1.12 : 1);
      const right = polar(ang + Math.PI / 2, span, 0);
      const up = polar(ang, Math.sin(tilt), Math.cos(tilt)).multiplyScalar(span * Math.sqrt(aspect));
      if (gum || cypress) up.negate();
      // Roll within the card plane to avoid a repeated upright fan.
      const axis = right.clone().cross(up).normalize(),
        roll = Math.sin(3.7 * j + a) * 1.05;
      right.applyAxisAngle(axis, roll);
      up.applyAxisAngle(axis, roll);
      const phase = Math.floor(R() * 255);
      if (mid && !resident) continue;
      const ids = [];
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const off = right.clone().multiplyScalar(x).addScaledVector(up, y);
        const pos = c.clone().add(off);
        const norm = normal
          .clone()
          .addScaledVector(off, 0.38 / span)
          .normalize();
        ids.push(
          put(
            pos.toArray(),
            off.toArray(),
            norm.toArray(),
            color,
            layer,
            [(x + 1) / 2, (y + 1) / 2],
            light * (y > 0 ? 1 : 0.83),
            resident ? 0 : 1000,
            phase,
          ),
        );
      }
      out.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    }
  }
}
/** A palm of the Paseo: ringed trunk and arching fronds, each one a folded strip. The fronds shrink towards their base. */
function palmTree(put, count, level, variant) {
  const H = 12.9,
    sides = level ? 6 : 9,
    rings = level ? 5 : 17,
    ids = [];
  for (let r = 0; r <= rings; r++)
    for (let q = 0; q <= sides; q++) {
      const y = (H * r) / rings,
        a = (q / sides) * Math.PI * 2,
        rr = 0.3 + 0.16 * Math.exp(-y * 1.6) + 0.1 * step(H - 1.3, H - 0.2, y) + (level ? 0 : (r % 2) * 0.018),
        k = level ? 1 : r % 2 ? 1.12 : 0.8;
      ids.push(
        put(
          [Math.cos(a) * rr + Math.sin(y * 0.22) * (0.12 + 0.07 * variant), y, Math.sin(a) * rr],
          [0, 0, 0],
          [Math.cos(a), 0, Math.sin(a)],
          [0.145 * k, 0.112 * k, 0.084 * k],
          4,
          [q / sides, r / rings],
          0.9,
          0,
          0,
          0,
        ),
      );
    }
  for (let r = 0; r < rings; r++)
    for (let q = 0; q < sides; q++) {
      const a = r * (sides + 1) + q,
        b = a + sides + 1;
      out.index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  for (let t = 0; t < count; t++) {
    seed = 1000 + 317 * variant + t * 77;
    for (let q = 0; q < 5; q++) R();
    const f = (t * 0.7548777) % 1,
      dead = f > 0.93,
      yaw = t * 2.39996 + R() * 0.3,
      el = dead ? -1.0 - R() * 0.3 : mix(1.35, -0.5, Math.pow(f / 0.93, 0.85)),
      L = dead ? 2.6 : 3.5 + R() * 1.2,
      segs = 4,
      k = 0.8 + 0.4 * R(),
      tone = dead ? [0.3 * k, 0.2 * k, 0.09 * k] : [mix(0.054, 0.09, R()) * k, mix(0.11, 0.16, R()) * k, 0.05 * k],
      ph = Math.floor(R() * 255);
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      side = [-s, 0, c],
      root = [c * 0.12 + 0.07, H - 0.1, s * 0.12];
    let x = 0,
      y = 0,
      e = el;
    const row = [];
    for (let g = 0; g <= segs; g++) {
      const v = g / segs,
        half = 0.72 * Math.sin(Math.PI * clamp(v * 0.86 + 0.13)) ** 0.7,
        up = [-Math.sin(e) * c, Math.cos(e), -Math.sin(e) * s],
        ao = mix(0.45, 1, step(0, 0.55, v)) * (dead ? 0.7 : mix(1, 0.72, f)),
        here = [];
      for (const w2 of [-1, 0, 1]) {
        const lift = Math.abs(w2) * half * 0.42,
          off = [c * x + side[0] * w2 * half + up[0] * lift, y + up[1] * lift, s * x + side[2] * w2 * half + up[2] * lift],
          n = [up[0] - side[0] * w2 * 0.45, up[1] + 0.35, up[2] - side[2] * w2 * 0.45],
          nl = Math.hypot(...n);
        here.push(
          put(
            off.map((q, i) => q + root[i]),
            off,
            n.map((q) => q / nl),
            tone,
            3,
            [w2 * 0.5 + 0.5, v],
            ao,
            t < 32 ? 0 : 1000,
            ph,
          ),
        );
      }
      if (g) {
        const p = row[g - 1];
        for (const j of [0, 1]) out.index.push(p[j], here[j], p[j + 1], here[j], here[j + 1], p[j + 1]);
      }
      row.push(here);
      x += (Math.cos(e) * L) / segs;
      y += (Math.sin(e) * L) / segs;
      e -= (dead ? 0.1 : 0.36) * (5 / segs) * (0.6 + v);
    }
  }
}

for (const [index, m] of MODELS.entries()) {
  const levels = [],
    palm = m.species === "palma";
  let radius = 0;
  for (const mid of [false, true]) {
    seed = 1003 + index * 32771;
    const vertices = [],
      start = out.position.length / 4,
      at = out.index.length;
    const put = (p, off, n, tint, layer, uv, ao, rank, phase, clearance = 1) => {
      // Shrink transient sprays to their centres, broaden surviving sprays.
      const target = p.map((x, i) => x + off[i] * (rank ? -1 : palm ? 0.08 : 0.46));
      return vertices.push({ p, target, n, tint, layer, uv, ao, rank, phase, clearance }) - 1;
    };
    if (palm) palmTree(put, mid ? 32 : 54, mid, m.variant);
    else branchingTree(m, put, mid);
    // Match the measured envelope at BOTH ends of the morph. Store the
    // complete displacement in the existing millimetre offset attribute.
    function fit(key) {
      let high = 0,
        reach = 0;
      for (const vertex of vertices) {
        if (key === "target" && vertex.rank) continue;
        const [x, y, z] = vertex[key];
        high = Math.max(high, y);
        reach = Math.max(reach, Math.hypot(x, z));
      }
      return [m.width / reach, m.top / high, m.width / reach];
    }
    const from = fit("p"),
      to = fit("target");
    for (const { p, target, n, tint, layer, uv, ao, phase, clearance } of vertices) {
      const end = target.map((x, i) => Math.round(1000 * x * to[i]));
      const pos = mid ? end : p.map((x, i) => Math.round(1000 * x * from[i]));
      for (const [x, y, z] of [pos, end]) radius = Math.max(radius, Math.hypot(x, y - m.top * 500, z) / 1000);
      out.position.push(...pos, 0);
      out.off.push(...end.map((x, i) => x - pos[i]), Math.round(clearance * 1000));
      out.normal.push(...n.map((x) => Math.round(clamp(x, -1, 1) * 127)), 0);
      out.tint.push(...tint.map((x) => Math.round(255 * Math.sqrt(clamp(x)))), layer);
      out.leaf.push(...uv.map((x) => Math.round(255 * x)), Math.round(255 * clamp(ao)), phase);
    }
    levels.push([start, vertices.length, at, out.index.length - at]);
  }
  meta.push({ name: m.species + "_" + index, group: m.group, levels, top: m.top, radius: +(radius * 1.04).toFixed(2) });
  console.log(meta.at(-1).name, levels.map((l) => l[3] / 3).join(" / "), "triangles");
}
const TYPES = { position: Int16Array, off: Int16Array, normal: Int8Array, tint: Uint8Array, leaf: Uint8Array, index: Uint16Array },
  NAMES = { position: "int16", off: "int16", normal: "int8", tint: "uint8", leaf: "uint8", index: "uint16" };
{
  const head = { meta: { models: meta }, arrays: {} },
    blobs = [];
  let at = 0;
  for (const k in out) {
    const a = TYPES[k].from(out[k]);
    let b = Buffer.from(a.buffer);
    head.arrays[k] = [NAMES[k], at, a.length];
    if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]);
    blobs.push(b);
    at += b.length;
  }
  let h = Buffer.from(JSON.stringify(head));
  h = Buffer.concat([h, Buffer.alloc((4 - ((h.length + 4) % 4)) % 4, 32)]);
  const n = Buffer.alloc(4);
  n.writeUInt32LE(h.length);
  const z = gzipSync(Buffer.concat([n, h, ...blobs]), { level: 9 });
  writeFileSync(OUT + "trees.bin", z);
  console.log("trees.bin", z.length);
}
function frond() {
  // One palm leaf, base down.
  let t = "";
  seed = 31;
  for (const s of [-1, 1])
    for (let i = 0; i < 62; i++) {
      const f = i / 61,
        y = 500 - f * 440,
        l = 250 * Math.sin(Math.PI * Math.min(1, 0.16 + f * 0.8)) ** 0.75,
        a = mix(0.25, 1.05, f) + (R() - 0.5) * 0.14,
        x1 = 256 + s * Math.cos(a) * l,
        y1 = y - Math.sin(a) * l * 0.62 + 14,
        g = Math.round(150 + R() * 100),
        w = 4.4 + R() * 2.4;
      t += `<path d="M256 ${y - w} Q${256 + s * l * 0.45} ${y - Math.sin(a) * l * 0.4 - w} ${x1} ${y1} Q${256 + s * l * 0.45} ${y - Math.sin(a) * l * 0.4 + w} 256 ${y + w}Z" fill="rgb(${g},${g},${g})"/>`;
    }
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${t}<path d="M250 512 L254 40 L258 40 L262 512Z" fill="rgb(235,235,235)"/></svg>`,
  );
}

// Four cutout layers plus a fifth, opaque tile of fissured bark. Stems grow
// from the bottom centre, with lighter tips and asymmetric leaf pairs.
function spray(layer) {
  let svg = "";
  function stroke(x, y, u, v, w, g) {
    svg += `<path d="M${x} ${y}L${u} ${v}" stroke="rgb(${g},${g},${g})" stroke-width="${w}"/>`;
  }
  function blade(x, y, a, l, w, g) {
    svg += `<path transform="translate(${x} ${y}) rotate(${a * 57.296})" d="M0 0Q${l * 0.43} ${-w} ${l} 0Q${l * 0.49} ${w * 0.8} 0 0" fill="rgb(${g},${g},${g})"/>`;
  }
  for (let i = 0; i < 15; i++) {
    const f = i / 14,
      y = 500 - 350 * f,
      x = 254 + Math.sin(f * 4) * 12;
    const a = -1.57 + (i % 2 ? 1 : -1) * range(0.48, 1.36);
    const dist = Math.min(range(126, 227), (y - 14) / -Math.sin(a));
    stroke(256, 512, x, y, 6, 74);
    for (let j = 0; j < 10; j++) {
      const t = j / 10,
        u = x + dist * Math.cos(a) * t,
        v = y + dist * Math.sin(a) * t;
      stroke(x, y, u, v, 2.8, 90);
      for (let k = 0; k < 2; k++) {
        const theta = a + (k ? 1 : -1) * range(0.36, 1.38);
        const len = range(23, 52),
          g = Math.round(range(109, 235) * (1 - 0.22 * (1 - t)));
        if (layer === 0) {
          for (let m = 0; m < 5; m++)
            blade(
              u + range(-17, 17),
              v + range(-17, 17),
              theta + range(-1, 1),
              len * 0.53,
              range(9, 21),
              Math.round(g * range(0.78, 1.22)),
            );
        } else blade(u, v, theta, len * (layer === 2 ? 1.32 : 1), range(11, 31) * (layer === 2 ? 0.52 : 1), g);
      }
    }
  }
  if (layer === 4) {
    svg = '<rect width="512" height="512" fill="#999"/>';
    for (let i = 0; i < 5300; i++) {
      const x = R() * 512,
        y = R() * 580 - 68,
        w = range(0.6, 5),
        g = Math.round(range(50, 199));
      const X = x + Math.sin(y * 0.06 + x * 0.1) * range(0, 7),
        Y = y + range(3, 68);
      stroke(x + w, y, X + w, Y, w, 180);
      stroke(x, y, X, Y, w, g);
    }
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${svg}</svg>`);
}
seed = 931;
const S = 512,
  D = Buffer.alloc(S * S * 5 * 3);
for (let l = 0; l < 5; l++) {
  const pixels = await sharp(l === 3 ? frond() : spray(l))
    .ensureAlpha()
    .raw()
    .toBuffer();
  for (let i = 0; i < S * S; i++) {
    const q = (l * S * S + i) * 3,
      alpha = pixels[4 * i + 3],
      value = pixels[4 * i];
    D[q] = mix(145, value, alpha / 255);
    D[q + 1] = alpha;
    D[q + 2] = l === 4 ? 0 : 255 * clamp((95 - value) / 30);
  }
}
await sharp(D, { raw: { width: S, height: 5 * S, channels: 3 } })
  .webp({ quality: 91, effort: 5 })
  .toFile(OUT + "leaves.webp");

// Nine views per model in row-major order. Supersample and dilate the edges
// so bilinear filtering through empty texels never adds a dark fringe.
const C = 160,
  SS = 2,
  W = C * 12,
  H = C * Math.ceil((MODELS.length * 9) / 12);
const color = Buffer.alloc(W * H * 3),
  normal = Buffer.alloc(W * H * 3);
const server = await createServer({
  base: "/",
  server: { host: "127.0.0.1", port: 5214, hmr: false },
  cacheDir: ".cache/flora",
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e));
  await page.goto(server.resolvedUrls.local[0] + "scripts/flora-bake.html?" + C * SS);
  await page.waitForFunction(() => window.ready);
  for (let s = 0; s < MODELS.length; s++)
    for (let q = 0; q < 9; q++) {
      const [a, b] = (await page.evaluate(([s, q]) => window.shoot(s, q), [s, q])).map((x) => Buffer.from(x, "base64")),
        X = ((9 * s + q) % 12) * C,
        Y = Math.floor((9 * s + q) / 12) * C,
        N = C * SS;
      const c = new Float32Array(C * C * 4),
        nn = new Float32Array(C * C * 2);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const i = ((N - 1 - y) * N + x) * 4,
            o = ((y / SS) | 0) * C + ((x / SS) | 0);
          if (!a[i + 3]) continue;
          for (let k = 0; k < 3; k++) c[o * 4 + k] += (a[i + k] / 255) ** 2;
          c[o * 4 + 3]++;
          nn[o * 2] += b[i] / 127.5 - 1;
          nn[o * 2 + 1] += b[i + 1] / 127.5 - 1;
        }
      const col = new Float32Array(C * C * 3),
        full = new Uint8Array(C * C);
      let mean = [0, 0, 0, 0];
      for (let i = 0; i < C * C; i++)
        if (c[i * 4 + 3] > 0) {
          full[i] = 1;
          for (let k = 0; k < 3; k++) {
            col[i * 3 + k] = c[i * 4 + k] / c[i * 4 + 3];
            mean[k] += c[i * 4 + k];
          }
          mean[3] += c[i * 4 + 3];
        }
      // Spread the colour into the empty pixels, then the mean.
      let now = full;
      for (let r = 0; r < 6; r++) {
        const next = now.slice();
        for (let y = 0; y < C; y++)
          for (let x = 0; x < C; x++) {
            const i = y * C + x;
            if (now[i]) continue;
            let m = 0;
            const t = [0, 0, 0, 0, 0];
            for (const [dx, dy] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]) {
              const u = x + dx,
                v = y + dy,
                j = v * C + u;
              if (u < 0 || v < 0 || u >= C || v >= C || !now[j]) continue;
              m++;
              for (let k = 0; k < 3; k++) t[k] += col[j * 3 + k];
              t[3] += nn[j * 2] / Math.max(1, c[j * 4 + 3] || 1);
              t[4] += nn[j * 2 + 1] / Math.max(1, c[j * 4 + 3] || 1);
            }
            if (m) {
              next[i] = 1;
              for (let k = 0; k < 3; k++) col[i * 3 + k] = t[k] / m;
              nn[i * 2] = t[3] / m;
              nn[i * 2 + 1] = t[4] / m;
            }
          }
        now = next;
      }
      for (let y = 0; y < C; y++)
        for (let x = 0; x < C; x++) {
          const i = y * C + x,
            o = ((Y + y) * W + X + x) * 3,
            w = Math.max(1, c[i * 4 + 3]);
          for (let k = 0; k < 3; k++)
            color[o + k] = Math.round(255 * Math.sqrt(clamp(now[i] ? col[i * 3 + k] : mean[k] / mean[3])));
          normal[o] = Math.round(127.5 + 127.5 * clamp(nn[i * 2] / w, -1, 1));
          normal[o + 1] = Math.round(127.5 + 127.5 * clamp(nn[i * 2 + 1] / w, -1, 1));
          normal[o + 2] = Math.round((255 * c[i * 4 + 3]) / (SS * SS));
        }
    }
} finally {
  await browser.close();
  await server.close();
}
for (const [data, file] of [
  [color, "far_color"],
  [normal, "far_normal"],
]) {
  await sharp(data, { raw: { width: W, height: H, channels: 3 } })
    .webp({ quality: 88, effort: 5 })
    .toFile(OUT + file + ".webp");
}
