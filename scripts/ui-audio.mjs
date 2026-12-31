// Packs the project's own sounds into public/ui/audio.bin: mono, 22 kHz, 4 bit IMA ADPCM,
// small and decoded in a few milliseconds by src/ui/sound.ts in every browser.
import { readFileSync, writeFileSync } from "node:fs";
import { sourceDir } from "./source-paths.mjs";
const SRC = sourceDir("CDMX_AUDIO", ".cache/audio"), RATE = 22050;
const NAMES = "ciudad murmullo motor claxon sirena puerta paso0 paso1 paso2 paso3 paso4 organillo golpe derrape viento".split(" ");
const STEP = Array.from({ length: 89 }, (_, i) => Math.min(32767, Math.round(7 * 1.1 ** i))), MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
function wav(name) {
  const b = readFileSync(SRC + name + ".wav"), ch = b.readUInt16LE(22), rate = b.readUInt32LE(24); let at = 12;
  while (b.toString("latin1", at, at + 4) !== "data") at += 8 + b.readUInt32LE(at + 4);
  const n = b.readUInt32LE(at + 4) / 2 / ch, x = new Float32Array(n); for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) x[i] += b.readInt16LE(at + 8 + (i * ch + c) * 2) / 32768 / ch;
  // Windowed sinc resample. Loops wrap around.
  const m = Math.round((n * RATE) / rate), y = new Float32Array(m), k = rate / RATE, W = 16;
  for (let i = 0; i < m; i++) { const p = i * k, q = Math.floor(p); let s = 0, w = 0; for (let j = q - W; j <= q + W; j++) { const d = (p - j) / k, h = (d ? Math.sin(Math.PI * d) / (Math.PI * d) : 1) * (0.5 + 0.5 * Math.cos((Math.PI * (p - j)) / (W + 1))); s += x[(j + n * 2) % n] * h; w += h; } y[i] = s / w; }
  let peak = 0; for (const v of y) peak = Math.max(peak, Math.abs(v)); for (let i = 0; i < m; i++) y[i] *= 0.9 / peak;
  return y;
}
function encode(x) {
  const out = Buffer.alloc((x.length + 1) >> 1); let p = 0, s = 30;
  for (let i = 0; i < x.length; i++) {
    let d = Math.round(x[i] * 32767) - p, code = d < 0 ? 8 : 0; d = Math.abs(d); const st = STEP[s]; let q = st >> 3;
    if (d >= st) { code |= 4; d -= st; q += st; } if (d >= st >> 1) { code |= 2; d -= st >> 1; q += st >> 1; } if (d >= st >> 2) { code |= 1; q += st >> 2; }
    p = Math.max(-32768, Math.min(32767, p + (code & 8 ? -q : q))); s = Math.max(0, Math.min(88, s + MOVE[code & 7]));
    out[i >> 1] |= code << (i & 1 ? 4 : 0);
  }
  return out;
}
const head = {}, parts = []; let at = 0;
for (const n of NAMES) { const x = wav(n), b = encode(x); head[n] = [at, x.length]; parts.push(b); at += b.length; }
const h = Buffer.from(JSON.stringify(head)), len = Buffer.alloc(4); len.writeUInt32LE(h.length);
writeFileSync("public/ui/audio.bin", Buffer.concat([len, h, ...parts])); console.log(at / 1024, "KB");
