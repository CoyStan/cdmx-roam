// Renders the cloud panorama of public/sky/clouds.webp. Real volume marching, done once here so the game pays one lookup.
// node scripts/sky_bake.mjs [preview.png]
// The image is one grey atlas with four stacked panels of bearing x elevation (row = sqrt(elevation / 90 deg), horizon at the bottom):
// light of the dusk sun, light of the midday sun, light of the sky, opacity.
import { chromium } from "playwright";
import sharp from "sharp";
import { mkdirSync, rmdirSync, statSync } from "node:fs";
mkdirSync(".cache", { recursive: true });
let slot = "";
for (; !slot; ) { for (let i = 0; i < 3 && !slot; i++) { const d = `.cache/slot${i}`; try { mkdirSync(d); slot = d; } catch { try { if (Date.now() - statSync(d).mtimeMs > 300000) rmdirSync(d); } catch {} } } if (!slot) await new Promise((r) => setTimeout(r, 700)); }
process.on("exit", () => { try { rmdirSync(slot); } catch {} });
const W = 4096, H = 1024, rad = Math.PI / 180, dir = (b, e) => [Math.sin(b * rad) * Math.cos(e * rad), Math.sin(e * rad), -Math.cos(b * rad) * Math.cos(e * rad)];
const frag = `#version 300 es
precision highp float; precision highp int;
uniform vec2 size; uniform vec3 sunA, sunB; out vec4 o;
uint hash(uvec3 p){ p = p * uvec3(1597334673u, 3812015801u, 2798796415u); uint h = (p.x ^ p.y ^ p.z) * 1597334673u; return h ^ (h >> 16); }
float h1(ivec3 p){ return float(hash(uvec3(p + 100000)) & 0xffffffu) / 16777215.; }
vec3 h3(ivec3 p){ uint h = hash(uvec3(p + 100000)); return vec3(uvec3(h, h * 16807u, h * 48271u) & 0xffffu) / 65535.; }
float vn(vec3 p){ ivec3 i = ivec3(floor(p)); vec3 f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(h1(i), h1(i+ivec3(1,0,0)), f.x), mix(h1(i+ivec3(0,1,0)), h1(i+ivec3(1,1,0)), f.x), f.y), mix(mix(h1(i+ivec3(0,0,1)), h1(i+ivec3(1,0,1)), f.x), mix(h1(i+ivec3(0,1,1)), h1(i+ivec3(1,1,1)), f.x), f.y), f.z); }
float worley(vec3 p){ ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 1.; for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) for (int z=-1;z<=1;z++){ vec3 c = vec3(x,y,z), q = c + h3(i + ivec3(x,y,z)) - f; d = min(d, dot(q,q)); } return 1. - sqrt(d); }
float fbm(vec3 p){ return vn(p)*.53 + vn(p*2.03+7.)*.27 + vn(p*4.1+3.)*.13 + vn(p*8.2+11.)*.07; }
const float BASE = 1500., TOP = 3900.;
// Cells of rising air: where one stands, a flat base and a cauliflower top.
float density(vec3 p, bool fine){
  float h = (p.y - BASE) / (TOP - BASE); if (h < -.02 || h > 1.) return 0.;
  vec2 w = p.xz + (vec2(vn(vec3(p.xz / 1300., 4.)), vn(vec3(p.xz / 1300., 14.))) - .5) * 1500.;
  float region = vn(vec3(w / 11000. + 31.7, 2.)) * .6 + vn(vec3(w / 4300. + 11.3, 5.)) * .4;
  float cover = smoothstep(.47, .80, region + (vn(vec3(w / 1700. + 3., 8.)) - .5) * .42 - smoothstep(20000., 52000., length(p.xz)) * .10);
  if (cover <= 0.) return 0.;
  float top = sqrt(cover) * (.22 + .78 * smoothstep(.2, .85, vn(vec3(p.xz / 2300. + 5., 1.))));
  float x = h / max(top, .01); if (x > 1.) return 0.;
  float shape = smoothstep(-.02, .05 , h + (vn(p / 330.) - .5) * .05) * (1. - x * x) * (.25 + .75 * pow(cover, .45));
  float body = worley(p / 1050.) * .46 + worley(p / 470. + 3.1) * .33 + worley(p / 220. + 1.7) * .21;
  float d = shape - (1. - body) * (1.12 + .3 * x) + .03;
  if (d <= 0.) return 0.;
  if (fine) { float e = worley(p / 105. + vn(p / 80.) * .7) * .55 + worley(p / 47.) * .45; d -= mix(1. - e, e, clamp(.35 - h * 3., 0., 1.)) * .20 * (1. - smoothstep(.0, .45, d)); }
  return clamp(d * 3.4, 0., 1.);
}
vec3 around(vec3 ro, vec3 rd, float t){ vec3 p = ro + rd * t; p.y += dot(rd.xz, rd.xz) * t * t / 2. / 2.4e6; return p; } // Curved layer, so rows of clouds sink into the haze.
float shade(vec3 p, vec3 s){ float t = 0., tau = 0.; for (int i = 0; i < 9; i++){ float dt = 34. * pow(1.42, float(i)); tau += density(p + s * (t + dt * .5), i < 4) * dt; t += dt; } return tau; }
void main(){
  vec2 uv = gl_FragCoord.xy / size; float az = uv.x * 6.2831853, el = uv.y * uv.y * 1.5707963;
  vec3 rd = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el)), ro = vec3(0., 0., 0.);
  float k = dot(rd.xz, rd.xz) / 4.8e6, a = max(rd.y, 1e-4), t0 = 2. * BASE / (a + sqrt(a*a + 4.*k*BASE)), t1 = 2. * TOP / (a + sqrt(a*a + 4.*k*TOP));
  t1 = min(t1, t0 + 16000.); if (t0 > 60000.) { o = vec4(.7, .7, .7, 0.); return; }
  float N = 240., dt = (t1 - t0) / N, T = 1., A = 0., B = 0., C = 0., sum = 0.; float t = t0 + dt * h1(ivec3(gl_FragCoord.xy, 7));
  for (int i = 0; i < 240; i++){
    vec3 p = around(ro, rd, t); float d = density(p, true);
    if (d > .004) {
      float sig = d * .016, al = 1. - exp(-sig * dt), ta = shade(p, sunA) * .016, tb = shade(p, sunB) * .016, h = clamp((p.y - BASE) / (TOP - BASE) * 1.7, 0., 1.);
      float la = exp(-ta) * .55 + exp(-ta * .2) * .29 + exp(-ta * .04) * .16, lb = exp(-tb) * .55 + exp(-tb * .2) * .29 + exp(-tb * .04) * .16;
      float w = T * al; A += w * la; B += w * lb; C += w * (.22 + .78 * sqrt(h)) * (1. - .45 * d); sum += w; T *= 1. - al; if (T < .01) break;
    }
    t += dt;
  }
  o = sum > .0005 ? vec4(sqrt(A / sum), sqrt(B / sum), sqrt(C / sum), sum) : vec4(.8, .8, .8, 0.);
}`;
const browser = await chromium.launch({ args: ["--use-angle=gl-egl", "--ignore-gpu-blocklist", "--enable-gpu"] }), page = await browser.newPage();
page.on("console", (m) => console.log(m.text()));
const S = 256, panels = Buffer.alloc(W * H * 4);
await page.evaluate(([frag, W, H, S, a, b]) => {
  const c = document.createElement("canvas"); c.width = c.height = S; const gl = c.getContext("webgl2", { alpha: true, premultipliedAlpha: false, antialias: false }), p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }"], [gl.FRAGMENT_SHADER, frag.replaceAll("gl_FragCoord.xy", "(gl_FragCoord.xy + off)").replace("uniform vec2 size;", "uniform vec2 size, off;")]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); gl.useProgram(p); const u = (n) => gl.getUniformLocation(p, n); gl.uniform2f(u("size"), W, H); gl.uniform3fv(u("sunA"), a); gl.uniform3fv(u("sunB"), b);
  window.tile = (x, y) => { gl.uniform2f(u("off"), x, y); gl.viewport(0, 0, S, S); gl.drawArrays(gl.TRIANGLES, 0, 3); const d = new Uint8Array(S * S * 4); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, d); let s = ""; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(s); };
}, [frag, W, H, S, dir(238, 17), dir(215, 58)]);
for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) { const d = Buffer.from(await page.evaluate(([x, y]) => window.tile(x, y), [x, y]), "base64"); for (let r = 0; r < S; r++) d.copy(panels, ((H - 1 - y - r) * W + x) * 4, r * S * 4, (r + 1) * S * 4); }
await browser.close();
const atlas = Buffer.alloc(W * H * 4); for (let c = 0; c < 4; c++) for (let i = 0; i < W * H; i++) atlas[c * W * H + i] = panels[i * 4 + c];
const grey = () => sharp(atlas, { raw: { width: W, height: H * 4, channels: 1 } });
for (const [name, k] of [["clouds", 1], ["clouds_s", 2]]) { const f = await grey().resize(W / k, (H * 4) / k, { kernel: "cubic" }).webp({ quality: 72, effort: 5 }).toFile(`public/sky/${name}.webp`); console.log(name, f.size); }
if (process.argv[2]) { // A rough look over blue: four camera views.
  const w = 960, h = 540, out = Buffer.alloc(w * h * 4 * 3);
  [252, 68, 125, 340].forEach((b, n) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i / w - 0.5) * 1.5, y = (0.86 - j / h) * 0.844, el = Math.atan2(y, Math.hypot(1, x)), az = (b * rad + Math.atan(x) + 8 * Math.PI) % (2 * Math.PI), at = ((n >> 1) * h + j) * w * 2 + (n & 1) * w + i;
    const u = Math.floor((az / 2 / Math.PI) * W) % W, v = Math.floor((1 - Math.sqrt(Math.max(0, el) / (Math.PI / 2))) * (H - 1)), k = (v * W + u) * 4, a = panels[k + 3] / 255, l = (panels[k] / 255) ** 2, q = (panels[k + 2] / 255) ** 2;
    for (let c = 0; c < 3; c++) out[at * 3 + c] = 255 * Math.min(1, [0.42, 0.56, 0.78][c] * (1 - a) + a * (l * [1, 0.85, 0.65][c] * 0.95 + q * [0.42, 0.46, 0.55][c]));
  } });
  await sharp(out, { raw: { width: w * 2, height: h * 2, channels: 3 } }).png().toFile(process.argv[2]);
}
