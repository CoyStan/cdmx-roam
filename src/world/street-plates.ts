// One small atlas for the nearest street corners. The two enamel blades and
// their post are a single instance, including when the camera crosses a tile.
import { CanvasTexture, ShaderMaterial, SRGBColorSpace } from "three";
import { env } from "../core/env";
import { project, SIZE } from "../core/region";
import type { Edge, Game } from "../core/types";
import type { Contact } from "../v2/scenes/contacts";
import { Swarm } from "./furniture-material";
import { Kit } from "./furniture-models";
import { inCentro } from "./furniture-place";

const RANGE = 46, DIVIDED = 52, LIMIT = 4, W = 256, H = 72;
const LOWER = 2.52, SPACING = .92, HALF_WIDTH = 1.06, FOOT = .095;
type Arm = { edge: Edge; dx: number; dz: number; out: number };
type Corner = { node: number; x: number; y: number; z: number; streets: [Arm, Arm] };

// The fixed plaques in v2/props/cdmx_signage within these districts already
// cover Reforma, Álvaro Obregón, Tacuba and Chapultepec, respectively.
const existing = [
  project(19.4263098, -99.1701201), project(19.4186612, -99.1570937),
  project(19.4352868, -99.1346691), project(19.4210506, -99.1736593),
];

// Approximate the Roma Norte and Sur outline in the baked colonia grid.
// Use the junction, not the player's current colonia, at district boundaries.
const inRoma = (x: number, z: number) => z > 495 - .24*x && z < 2890 - .35*x
  && x < 1470 - .07*z && x > (z < 1180 ? z - 1610 : 630 - .30*z);

function clear(g: Game, x: number, z: number) {
  if (g.arrivals?.reserved(x, z, .25) || g.arrivals?.occupied(x, z, .9)) return false;
  if (g.collider.resolve({ x, z }, 1.23, .15)) return false;
  // A missing neighbour otherwise looks like a flat 15 cm sidewalk to floor().
  for (let i = Math.floor((x - 2) / SIZE); i <= Math.floor((x + 2) / SIZE); i++)
    for (let j = Math.floor((z - 2) / SIZE); j <= Math.floor((z + 2) / SIZE); j++) {
      const c = g.chunks.list.get(i + "," + j);
      if (!c) return false;
      const d = c.data;
      for (let k = 0; k < d.pk.length; k++) {
        if (d.pk[k] <= 4 && (c.x + d.pp[2*k] / 50 - x) ** 2 + (c.z + d.pp[2*k+1] / 50 - z) ** 2 < 4) return false;
      }
    }
  return true;
}

function corner(g: Game, node: number, edges: Edge[]): Corner | undefined {
  const { graph } = g, cx = graph.nodes[2*node], cz = graph.nodes[2*node+1];
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  const arms = edges.sort((a, b) => a.id - b.id).map(edge => {
    const out = edge.a === node ? 1 : -1, s = Math.min(3, edge.length / 2);
    graph.at(edge, out > 0 ? s : edge.length - s, p);
    // Keep the tangent in the legal a -> b direction even for incoming arms.
    return { edge, dx: p.dx, dz: p.dz, out };
  });
  for (let i = 0; i < arms.length; i++) for (let j = i+1; j < arms.length; j++) {
    const a = arms[i], b = arms[j];
    if (a.edge.name === b.edge.name) continue;
    const sine = Math.abs(a.dx * b.dz - a.dz * b.dx);
    if (sine < .83) continue;
    // Intersect the two offset kerbs, inside the wedge between these arms.
    const u = a.out * (b.edge.half + 1.15) / sine, v = b.out * (a.edge.half + 1.15) / sine;
    const x = cx + u*a.dx + v*b.dx, z = cz + u*a.dz + v*b.dz;
    if (Math.abs(u) > a.edge.length || Math.abs(v) > b.edge.length) continue;
    const y = g.collider.floor(x, z, .3);
    if (Math.abs(y - .15) > .018 || !clear(g, x, z) || g.collider.sweep(cx, cz, x, z, 2.5) < 1) continue;
    return { node, x, y, z, streets: [a, b] };
  }
}

export function nearbyCorners(g: Game): Corner[] {
  const { x, y, z } = g.camera.position, { graph } = g;
  if (g.mode === "title" || y > 35 || z > 3100 || z < -1850 || x < -1000 || x > 4400) return [];
  // graph.out omits incoming one-way streets. Collect both ends, including
  // neighbouring nodes just outside the draw radius to settle divided roads.
  const incident = new Map<number, Edge[]>();
  const reach = RANGE + 16 + DIVIDED;
  for (const e of graph.around(x, z, reach + 12)) {
    if (e.cls < 1 || e.cls > 5 || !e.name.trim() || e.walk & 8) continue;
    for (const node of [e.a, e.b]) {
      if ((graph.nodes[2*node] - x) ** 2 + (graph.nodes[2*node+1] - z) ** 2 > reach ** 2) continue;
      const list = incident.get(node);
      if (list) list.push(e); else incident.set(node, [e]);
    }
  }
  const seen: { x: number; z: number; names: Set<string> }[] = [], result: Corner[] = [];
  for (const node of [...incident.keys()].sort((a, b) => a - b)) {
    const edges = incident.get(node)!;
    if (edges.length < 3) continue;
    const names = new Set(edges.map(e => e.name));
    if (names.size !== 2) continue;
    const cx = graph.nodes[2*node], cz = graph.nodes[2*node+1];
    if (!inCentro(cx, cz) && !inRoma(cx, cz) && !names.has("Avenida Paseo de la Reforma")) continue;
    if (existing.some(p => (cx-p.x)**2 + (cz-p.z)**2 < 38**2)) continue;
    if (seen.some(p => (cx-p.x)**2 + (cz-p.z)**2 < DIVIDED**2 && edges.every(e => p.names.has(e.name)))) continue;
    seen.push({ x: cx, z: cz, names });
    if ((cx-x)**2 + (cz-z)**2 > (RANGE+16)**2) continue;
    const c = corner(g, node, edges);
    if (!c || (c.x-x)**2 + (c.z-z)**2 > RANGE**2 || g.arrivals?.overlaps(c.x, c.z, .2)) continue;
    result.push(c);
  }
  const distance = (c: Corner) => (c.x-x)**2 + (c.z-z)**2;
  return result.sort((a, b) => distance(a) - distance(b)).slice(0, LIMIT);
}

// Warm white enamel, a dark keyline, two mounting rivets and a coloured
// direction strip. Move the street type to the strip to keep long names large.
function paint(ctx: CanvasRenderingContext2D, e: Edge, column: number, row: number, band: string) {
  const full = e.name.trim().toUpperCase(), split = /^(AVENIDA|CALLE|CALZADA|CALLEJÓN|CERRADA|AV\.|PLAZA|PRIVADA) (.+)$/.exec(full);
  const name = split?.[2] ?? full;
  ctx.save();
  ctx.translate(column * W, row * H);
  ctx.fillStyle = "#20262a";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff9e9";
  ctx.beginPath();
  ctx.roundRect(6, 5, 244, 62, 4);
  ctx.fill();
  ctx.fillStyle = band;
  ctx.fillRect(8, 49, 240, 16);
  ctx.textAlign = "center";
  ctx.fillStyle = "#0b141c";
  // Leave room above the caps for tildes and acute accents. Balance the
  // longest names across two lines without abbreviating personal names.
  let cut = 0;
  if (name.length > 21) for (let i = 1; i < name.length; i++) {
    if (name[i] === " " && Math.abs(2*i - name.length) < Math.abs(2*cut - name.length)) cut = i;
  }
  if (cut) {
    ctx.font = '700 21px "Barlow Condensed", Arial, sans-serif';
    ctx.fillText(name.slice(0, cut), 128, 25, 218);
    ctx.fillText(name.slice(cut+1), 128, 46, 218);
  } else {
    ctx.font = '700 40px "Barlow Condensed", Arial, sans-serif';
    ctx.fillText(name, 128, /[ÁÉÍÓÚÑÜ]/.test(name) ? 44 : 42, 218);
  }
  for (const x of [13, 243]) {
    ctx.beginPath();
    ctx.arc(x, 27, 2.2, 0, Math.PI*2);
    ctx.fill();
  }
  ctx.fillStyle = "#fffdf4";
  ctx.font = '700 16px "Barlow Condensed", Arial, sans-serif';
  ctx.fillText(split?.[1] ?? "CDMX", 49, 62, 74);
  ctx.fillText(split ? "CDMX" : "MÉXICO", 207, 62, 74);
  ctx.fillRect(105, 55, 46, 4);
  for (const side of e.back ? [-1, 1] : [1]) {
    ctx.beginPath();
    ctx.moveTo(128 + side * 31, 57);
    ctx.lineTo(128 + side * 21, 50);
    ctx.lineTo(128 + side * 21, 64);
    ctx.fill();
  }
  ctx.restore();
}

const chasing = (g: Game) => g.mode === "drive" && !g.firstPerson && !g.photo;

function makeBatch(g: Game) {
  // Use the same turned metal and instancing layout as the other furniture.
  // aA holds the foot and atlas row. aB holds the two a -> b street tangents.
  const kit = new Kit().lathe(0, 0, [
    [FOOT, -.025], [FOOT, .18], [.043, .23], [.043, 3.73], [.056, 3.73], [.056, 3.77], [0, 3.77],
  ], 8, 0x526067);
  for (let i = 0; i < 2; i++) kit.box(0, LOWER + SPACING*i, 0, 2*HALF_WIDTH, .56, .10, 0x586266, i+1);
  const geo = kit.geometry();
  const material = new ShaderMaterial({
    uniforms: { ...env, atlas: { value: null }, uFocus: { value: g.focus }, uChase: { value: chasing(g) } },
    vertexShader: `
      attribute vec4 tone, aA, aB;
      uniform float uNight;
      uniform vec3 uSunDir, uFocus;
      uniform bool uChase;
      varying vec3 vMetal;
      varying vec2 vPixel, vTile;
      flat varying float vFace, vHide;
      void main() {
        float blade = floor(tone.a * 255. + .5);
        vec2 d = blade > 1.5 ? aB.zw : aB.xy;
        mat2 turn = mat2(d, vec2(-d.y, d.x));
        vec3 at = position;
        at.xz = turn * at.xz;
        at += aA.xyz;
        vec3 n = normal;
        n.xz = turn * n.xz;
        vMetal = tone.rgb * tone.rgb * mix(.53 + .84 * max(0., dot(n, uSunDir)), .19, uNight);
        vFace = blade > .5 ? normal.z : 0.;
        vTile = vec2(blade - 1., aA.w);
        vPixel = vec2(128. + position.x * normal.z * (124. / ${HALF_WIDTH}),
                      36. - (position.y - ${LOWER} - ${SPACING} * (blade - 1.)) * (33. / .28));
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
        // A name is useful on approach. Once the car passes the post,
        // clear both blades together if they sweep across the road ahead.
        vHide = 0.;
        if (uChase && blade > .5) {
          vec2 arm = uFocus.xz - cameraPosition.xz;
          float past = dot(uFocus.xz - aA.xz, arm) / max(length(arm), .01);
          vec4 post = projectionMatrix * viewMatrix * vec4(aA.xyz + vec3(0., ${LOWER}, 0.), 1.);
          float edge = (abs(post.x) - ${HALF_WIDTH} * projectionMatrix[0][0]) / max(.5, post.w);
          vHide = smoothstep(.05, 1.8, past) * (1. - smoothstep(.10, .28, edge));
        }
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      uniform float uNight;
      varying vec3 vMetal;
      varying vec2 vPixel, vTile;
      flat varying float vFace, vHide;
      void main() {
        vec3 colour = vMetal;
        if (abs(vFace) > .5) {
          // Text reads left to right on both sides. Only the arrow keeps
          // its world direction when seen from the reverse face.
          vec2 p = vPixel;
          vec2 scale = vec2(1., -1.) / vec2(${2 * W}., ${LIMIT * H}.);
          if (vFace < 0. && p.y >= 49. && abs(p.x - 128.) < 36.) {
            p.x = 256. - p.x;
            scale.x = -scale.x;
          }
          vec2 uv = (vTile + p / vec2(256., 72.)) / vec2(2., ${LIMIT}.);
          // Take derivatives before the mirror seam to keep its mip level.
          colour = textureGrad(atlas, vec2(uv.x, 1. - uv.y), dFdx(vPixel) * scale, dFdy(vPixel) * scale).rgb
                 * mix(1., .38, uNight);
        }
        if (vHide > 0. && fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))) < vHide) discard;
        gl_FragColor = vec4(colour, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const batch = new Swarm(LIMIT, kit.pos, Array.from(geo.index!.array), material, 0);
  for (const name of ["normal", "tone"]) batch.mesh.geometry.setAttribute(name, geo.getAttribute(name));
  batch.mesh.name = "Placas de calle";
  g.scene.add(batch.mesh);
  return batch;
}

function createPainter(g: Game, prepared?: Swarm) {
  const canvas = document.createElement("canvas");
  canvas.width = 2 * W;
  canvas.height = LIMIT * H;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return null;
  const atlas = new CanvasTexture(canvas);
  atlas.colorSpace = SRGBColorSpace;
  atlas.anisotropy = 4;
  const batch = prepared ?? makeBatch(g);
  batch.mesh.material.uniforms.atlas.value = atlas;
  const keys: string[] = [];
  const fill = (corners: Corner[]) => {
    let changed = batch.count !== corners.length;
    batch.begin();
    for (let row = 0; row < corners.length; row++) {
      const { x, y, z, streets: [a, b] } = corners[row];
      if (batch.a[row * 4] !== Math.fround(x) || batch.a[row * 4 + 2] !== Math.fround(z)) changed = true;
      const key = a.edge.id + "," + b.edge.id;
      if (keys[row] !== key) {
        const band = inCentro(x, z) ? "#173b65" : inRoma(x, z) ? "#78223d" : "#005349";
        paint(ctx, a.edge, 0, row, band);
        paint(ctx, b.edge, 1, row, band);
        keys[row] = key;
        atlas.needsUpdate = true;
      }
      batch.push(x, y, z, row, a.dx, a.dz, b.dx, b.dz);
    }
    batch.end();
    return changed;
  };
  return { batch, fill };
}

export function createStreetPlates(g: Game, warm = false) {
  // Orizaba needs a street name as soon as the ride starts. Include the
  // empty, invisible mesh in the scene's existing shader compilation. Only
  // a real corner may allocate the atlas, show an instance or add a contact.
  const prepared = warm && g.mode === "title" ? makeBatch(g) : undefined;
  let plates: ReturnType<typeof createPainter> | undefined;
  // Furniture ticks before the walking/driving camera. Hide the old set
  // immediately and sample the destination once that camera has settled.
  let travel = 0;
  g.on("teleport", () => { plates?.fill([]); travel = 2; });
  function syncView() {
    const batch = plates?.batch ?? prepared;
    if (batch) batch.mesh.material.uniforms.uChase.value = chasing(g);
  }
  g.on("photo", syncView);
  g.on("view", syncView);
  g.on("mode", () => {
    syncView();
    // Recheck arrival clearance before the first walking step out of a car.
    if (g.mode === "walk" && plates && !travel) travel = 1;
  });
  function update(refresh: boolean) {
    if (travel > 0) {
      if (--travel > 0) return false;
    } else if (!refresh) return false;
    const corners = nearbyCorners(g);
    if (corners.length && plates === undefined) plates = createPainter(g, prepared);
    return plates?.fill(corners) ?? false;
  }
  // Use the active prefix of the instance buffer, including its float rounding.
  update.contacts = (add: Contact) => {
    if (!plates) return;
    const { a, count } = plates.batch;
    for (let i = 0; i < count * 4; i += 4) add(a[i], a[i + 2], FOOT);
  };
  return update;
}
