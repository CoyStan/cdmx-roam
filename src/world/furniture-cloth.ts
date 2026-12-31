// Cloth and paper in the wind: the flag of the Zocalo, its small sisters and the
// papel picado hung from wall to wall. One draw call each, plus their shadows.
import { BufferAttribute, CanvasTexture, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshStandardMaterial, SRGBColorSpace, type WebGLProgramParametersWithUniforms } from "three";
import { dress, env } from "../core/env";
import { FLAG } from "./furniture-models";
import type { Garland } from "./furniture-place";

const TAU = Math.PI * 2;
/** Small masts of the plazas, 11.6 m tall. */
export const MASTS: [number, number][] = [[1338, -921], [1408, -912], [2738, -866], [2806, -857]];
const WIND = -0.42;

function flagTexture(mobile = false) {
  const scale = mobile ? 0.5 : 1;
  const c = document.createElement("canvas"); c.width = 1024 * scale; c.height = 584 * scale; const x = c.getContext("2d")!, W = 1024 / 3;
  if (scale !== 1) x.scale(scale, scale);
  x.fillStyle = "#006341"; x.fillRect(0, 0, W + 1, 584); x.fillStyle = "#f6f3ec"; x.fillRect(W, 0, W + 1, 584); x.fillStyle = "#c8102e"; x.fillRect(W * 2, 0, W + 2, 584);
  x.translate(512, 292); x.lineCap = "round"; x.lineJoin = "round";
  const leaf = (px: number, py: number, a: number, l: number, w: number, fill: string) => { x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -w, l, 0); x.quadraticCurveTo(l * 0.45, w, 0, 0); x.fillStyle = fill; x.fill(); x.restore(); };
  // Oak and laurel half wreath, tied with a ribbon.
  for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const a = Math.PI / 2 + s * (0.16 + i * 0.112), px = Math.cos(a) * 122, py = Math.sin(a) * 118; for (const k of [-0.65, 0.65]) leaf(px, py, a - s * -1.57 + k * s, 30 - i * 0.6, 8, s < 0 ? (i % 2 ? "#2f7d3c" : "#3f9449") : i % 2 ? "#3b8442" : "#56a152"); }
  x.lineWidth = 9; for (const [col, o] of [["#006341", -8], ["#f6f3ec", 0], ["#c8102e", 8]] as const) { x.strokeStyle = col; x.beginPath(); x.moveTo(-26, 118 + o); x.quadraticCurveTo(0, 130 + o, 26, 118 + o); x.stroke(); }
  // Water, stone and prickly pear.
  x.fillStyle = "#3f94a8"; x.beginPath(); x.ellipse(0, 92, 62, 13, 0, 0, TAU); x.fill(); x.strokeStyle = "#d9efee"; x.lineWidth = 2.5; for (const y of [88, 95]) { x.beginPath(); for (let i = -50; i <= 50; i += 4) x.lineTo(i, y + Math.sin(i * 0.3) * 2); x.stroke(); }
  x.fillStyle = "#a88d55"; x.beginPath(); x.ellipse(0, 80, 26, 10, 0, 0, TAU); x.fill();
  const pad = (px: number, py: number, rx: number, ry: number, a: number) => { x.fillStyle = "#3d8f49"; x.strokeStyle = "#22602f"; x.lineWidth = 2.5; x.beginPath(); x.ellipse(px, py, rx, ry, a, 0, TAU); x.fill(); x.stroke(); };
  pad(0, 58, 14, 20, 0); pad(-24, 40, 11, 17, -0.75); pad(25, 42, 11, 17, 0.75); pad(-44, 24, 9, 14, -0.6); pad(45, 27, 9, 14, 0.6); pad(-4, 32, 12, 16, 0.1);
  x.fillStyle = "#c8102e"; for (const [px, py] of [[-52, 10], [-40, 9], [53, 13], [42, 12], [-31, 24], [33, 25]]) { x.beginPath(); x.arc(px, py, 4, 0, TAU); x.fill(); }
  // The eagle, in profile looking left: tail, far wing, body, near wing, head.
  const B = ["#4e2f14", "#6b431d", "#8a5a26", "#a97432"];
  for (let i = 0; i < 6; i++) leaf(18, 8, 0.55 + i * 0.13, 62, 8, B[i % 3]);
  for (let i = 0; i < 9; i++) leaf(-6, -22, -2.15 + i * 0.105, 84 - i * 3, 9, B[i % 2]);
  x.fillStyle = B[2]; x.beginPath(); x.ellipse(2, -8, 19, 32, -0.42, 0, TAU); x.fill();
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9 - r; i++) leaf(2, -20, -1.32 + i * 0.17 + r * 0.05, 100 - r * 28 - i * 1.8, 10 - r * 1.4, B[(i + r) % 2 + r > 3 ? 3 : (i % 2) + r]);
  x.strokeStyle = "#e0a52c"; x.lineWidth = 7; x.beginPath(); x.moveTo(2, 18); x.lineTo(-3, 36); x.moveTo(-8, 14); x.lineTo(-30, 22); x.stroke(); x.lineWidth = 3; for (const [px, py] of [[-3, 36], [-30, 22]]) for (const a of [-0.7, 0, 0.7]) { x.beginPath(); x.moveTo(px, py); x.lineTo(px - Math.cos(a) * 9, py + Math.sin(a) * 9 + 3); x.stroke(); }
  x.fillStyle = B[2]; x.beginPath(); x.moveTo(8, -34); x.quadraticCurveTo(-4, -66, -28, -64); x.quadraticCurveTo(-46, -60, -42, -46); x.quadraticCurveTo(-30, -40, -20, -20); x.fill();
  x.fillStyle = "#e6ab2f"; x.beginPath(); x.moveTo(-38, -60); x.quadraticCurveTo(-60, -58, -58, -42); x.quadraticCurveTo(-50, -48, -39, -47); x.fill(); x.fillStyle = "#fff6df"; x.beginPath(); x.arc(-31, -54, 3.6, 0, TAU); x.fill(); x.fillStyle = "#1c1008"; x.beginPath(); x.arc(-32, -54, 1.9, 0, TAU); x.fill();
  // The snake in beak and claw.
  x.strokeStyle = "#5d9c3f"; x.lineWidth = 6.5; x.beginPath(); x.moveTo(-72, -56); x.quadraticCurveTo(-60, -40, -52, -46); x.bezierCurveTo(-40, -30, -84, -18, -62, 0); x.bezierCurveTo(-44, 14, -34, 14, -30, 24); x.stroke();
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

const FLAG_VERTEX = /* glsl */ `
  float gust = .82 + .18 * sin(uTime * .37 + aFlag.x), u = position.x, v = position.y, tt = uTime * (4.6 / sqrt(aFlag.w)) + aFlag.x;
  float swell = u * (1.25 - .35 * u), w1 = 8.2 * u + 1.5 * v - tt, w2 = 14.5 * u - 2.4 * v - tt * 1.63, w3 = 3.4 * u + 3.2 * v - tt * .52;
  float zz = swell * (.075 * sin(w1) + .03 * sin(w2) + .07 * sin(w3)) * gust;
  float dzu = (1.25 - .7 * u) * (.075 * sin(w1) + .03 * sin(w2) + .07 * sin(w3)) * gust + swell * (.075 * 8.2 * cos(w1) + .03 * 14.5 * cos(w2) + .07 * 3.4 * cos(w3)) * gust;
  float dzv = swell * (.075 * 1.5 * cos(w1) - .03 * 2.4 * cos(w2) + .07 * 3.2 * cos(w3)) * gust;
  float droop = u * u * (.17 - .11 * (gust - .64) * 2.5); vec3 fp = vec3(u * (.965 - .05 * (1. - gust)), (v - 1.) * .5714 - droop, zz) * aFlag.w;
  vec3 fn3 = normalize(vec3(-dzu, -dzv * 1.75, 1.)); float fc = cos(aWind), fs = sin(aWind);
  vec3 flagAt = vec3(fp.x * fc + fp.z * fs, fp.y, -fp.x * fs + fp.z * fc) + aPole, flagN = vec3(fn3.x * fc + fn3.z * fs, fn3.y, -fn3.x * fs + fn3.z * fc);`;
const FLAG_PARS = "attribute vec4 aFlag; attribute vec3 aPole; attribute float aWind; varying float vFold;";
export function createFlags(tall = true, mobile = false) {
  const U = 44, V = 22, pos: number[] = [], uv: number[] = [], idx: number[] = [], geo = new InstancedBufferGeometry();
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { pos.push(i / U, j / V, 0); uv.push(i / U, j / V); if (i < U && j < V) { const q = j * (U + 1) + i; idx.push(q, q + 1, q + U + 2, q, q + U + 2, q + U + 1); } }
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute("normal", new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); geo.setIndex(idx);
  const all = [...(tall ? [[FLAG.x, FLAG.height - 0.75, FLAG.z, 28]] : []), ...MASTS.map(([x, z]) => [x, 11.55, z, 4.4])], n = all.length;
  geo.setAttribute("aFlag", new InstancedBufferAttribute(new Float32Array(all.flatMap((f) => [(f[0] * 0.37) % 6.28, 0, 0, f[3]])), 4)); geo.setAttribute("aPole", new InstancedBufferAttribute(new Float32Array(all.flatMap((f) => [f[0], f[1] + 0.15, f[2]])), 3)); geo.setAttribute("aWind", new InstancedBufferAttribute(new Float32Array(n).fill(WIND), 1)); geo.instanceCount = n;
  const pars = (s: WebGLProgramParametersWithUniforms) => s.vertexShader.replace("#include <common>", `#include <common>\nuniform float uTime; ${FLAG_PARS}`);
  const mat = dress(new MeshStandardMaterial({ map: flagTexture(mobile), side: DoubleSide, roughness: 0.72 }), "flag", (s) => {
    s.vertexShader = pars(s).replace("#include <beginnormal_vertex>", `${FLAG_VERTEX} vFold = zz * 9.; vec3 objectNormal = flagN;`).replace("#include <begin_vertex>", "vec3 transformed = flagAt;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFold;").replace("#include <map_fragment>", `#include <map_fragment>\n diffuseColor.rgb *= .8 + .24 * smoothstep(-.9, .9, vFold); float back = max(0., dot(normalize(vNormal), normalize(mat3(viewMatrix) * uSunDir)) * -1.);`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * (uSunColor * (1. - uNight) * .13 + vec3(1., .86, .66) * uNight * .55);");
  });
  const depth = new MeshDepthMaterial({ side: DoubleSide }); depth.onBeforeCompile = (s) => { s.uniforms.uTime = env.uTime; s.vertexShader = pars(s).replace("#include <begin_vertex>", `${FLAG_VERTEX} vFold = 0.; vec3 transformed = flagAt;`); }; depth.customProgramCacheKey = () => "cdmx-flag-depth";
  const mesh = new Mesh(geo, mat); mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh;
}

function paperTexture() {
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, S, S - 22);
  for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(16 + i * 32, S - 24, 15, 0, Math.PI); x.fill(); }
  x.globalCompositeOperation = "destination-out"; const hole = (f: () => void) => { x.beginPath(); f(); x.fill(); };
  for (let i = 0; i < 8; i++) { hole(() => x.arc(16 + i * 32, S - 27, 5, 0, TAU)); hole(() => { const u = 16 + i * 32; x.moveTo(u, 22); x.lineTo(u + 9, 34); x.lineTo(u, 46); x.lineTo(u - 9, 34); }); }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) hole(() => { const u = 128 + s * 104, v = 72 + i * 30; x.ellipse(u, v, 7, 11, s * 0.5, 0, TAU); });
  // A laughing skull between flowers.
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; hole(() => x.ellipse(128 + Math.cos(a) * 74, 134 + Math.sin(a) * 70, 14, 7, a, 0, TAU)); }
  hole(() => x.ellipse(106, 124, 14, 16, 0.2, 0, TAU)); hole(() => x.ellipse(150, 124, 14, 16, -0.2, 0, TAU)); hole(() => { x.moveTo(128, 142); x.lineTo(136, 158); x.lineTo(120, 158); }); for (let i = 0; i < 6; i++) hole(() => x.rect(101 + i * 9.5, 170, 5.5, 13));
  const t = new CanvasTexture(c); t.anisotropy = 4; return t;
}
const SHEETS = 17;
const PAPER_VERTEX = /* glsl */ `
  float s = position.x, k = 4. * s * (1. - s), sway = sin(uTime * 1.1 + aA.w * 40. + s * 3.) * .16 * k; vec3 dir = aB.xyz - aA.xyz; float len = length(dir); dir /= len; vec3 out3 = normalize(vec3(-dir.z, 0., dir.x));
  float sheet = position.z, flap = sheet < 0. ? 0. : (.34 * sin(uTime * 2.3 + sheet * 1.7 + aA.w * 60.) + .18 * sin(uTime * 4.1 + sheet * 2.9)) * position.y, drop = position.y * min(.62, len / ${SHEETS}. * .92);
  vec3 paperAt = aA.xyz + dir * len * s + out3 * (sway + sin(flap) * drop) - vec3(0., aB.w * k + cos(flap) * drop + (sheet < 0. ? corner * .018 : .0), 0.);
  vec3 paperN = normalize(out3 * cos(flap) + vec3(0., sin(flap), 0.) + dir * .25 * sin(uTime * 3. + sheet + s * 90.)); vSheet = sheet < 0. ? -1. : mod(floor(sheet + aA.w * 5.), 5.);`;
const PAPER_PARS = "attribute vec4 aA, aB; attribute float corner; varying float vSheet;";
export function createPaper(max: number) {
  const pos: number[] = [], uv: number[] = [], cor: number[] = [], idx: number[] = [], geo = new InstancedBufferGeometry(), ROWS = 3;
  for (let i = 0; i < SHEETS; i++) for (let j = 0; j <= ROWS; j++) for (const q of [0, 1]) { pos.push((i + 0.05 + q * 0.9) / SHEETS, j / ROWS, i); uv.push(q, 1 - j / ROWS); cor.push(0); if (j < ROWS && !q) { const k = pos.length / 3 - 1; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  for (let i = 0; i <= 16; i++) for (const q of [-1, 1]) { pos.push(i / 16, 0, -1); uv.push(0.5, 0.985); cor.push(q); if (i < 16 && q < 0) { const k = pos.length / 3 - 1; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
  geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute("normal", new BufferAttribute(new Float32Array(pos.length).fill(1), 3)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); geo.setAttribute("corner", new BufferAttribute(new Float32Array(cor), 1)); geo.setIndex(idx);
  const a = new Float32Array(max * 4), b = new Float32Array(max * 4), A = new InstancedBufferAttribute(a, 4), B = new InstancedBufferAttribute(b, 4); geo.setAttribute("aA", A); geo.setAttribute("aB", B); geo.instanceCount = 0;
  const map = paperTexture(), pars = (s: WebGLProgramParametersWithUniforms) => s.vertexShader.replace("#include <common>", `#include <common>\nuniform float uTime; ${PAPER_PARS}`);
  const mat = dress(new MeshStandardMaterial({ map, side: DoubleSide, roughness: 0.9, alphaTest: 0.42 }), "paper", (s) => {
    s.vertexShader = pars(s).replace("#include <beginnormal_vertex>", `${PAPER_VERTEX} vec3 objectNormal = paperN;`).replace("#include <begin_vertex>", "vec3 transformed = paperAt;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSheet;")
      .replace("#include <map_fragment>", `#include <map_fragment>\n diffuseColor.rgb = vSheet < -.5 ? vec3(.3) : vSheet < .5 ? vec3(.86, .03, .3) : vSheet < 1.5 ? vec3(.95, .5, .02) : vSheet < 2.5 ? vec3(.02, .42, .5) : vSheet < 3.5 ? vec3(.3, .06, .5) : vec3(.12, .5, .08);`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * (uSunColor * (1. - uNight) * .16 + vec3(1., .8, .6) * uNight * .1);");
  });
  const depth = new MeshDepthMaterial({ side: DoubleSide, map, alphaTest: 0.42 }); depth.onBeforeCompile = (s) => { s.uniforms.uTime = env.uTime; s.vertexShader = pars(s).replace("#include <begin_vertex>", `${PAPER_VERTEX} vec3 transformed = paperAt;`); }; depth.customProgramCacheKey = () => "cdmx-paper-depth";
  const mesh = new Mesh(geo, mat); mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false;
  return { mesh, fill(list: Garland[]) {
    const n = Math.min(max, list.length); for (let i = 0; i < n; i++) { const q = list[i]; a.set([q.ax, q.ay, q.az, q.seed], i * 4); b.set([q.bx, q.by, q.bz, 0.55 + q.seed * 0.5], i * 4); }
    geo.instanceCount = n; mesh.visible = n > 0; A.needsUpdate = B.needsUpdate = true;
  } };
}
