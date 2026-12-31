import { asset } from "../../core/asset";

export type Bank = Record<string, AudioBuffer>;
const RATE = 22050;
// Audio starts on a gesture. Short timeout slices can take seconds if
// clamped by a mobile browser. Yield to input and painting between clips.
const tasks = (globalThis as { scheduler?: { yield?(): Promise<void> } }).scheduler;
const STEP = Array.from({ length: 89 }, (_, i) => Math.min(32767, Math.round(7 * 1.1 ** i)));
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];

// Work in short slices outside update(). The original bank uses IMA ADPCM,
// the extension uses little-endian PCM16 and a table of sample counts.
async function unpack(c: BaseAudioContext, name: "audio" | "roam") {
  const response = await fetch(asset(`ui/${name}.bin`));
  if (!response.ok) throw new Error(name + ": " + response.status);
  const bytes = await response.arrayBuffer(), n = new DataView(bytes).getUint32(0, true);
  const table: Record<string, number | [number, number]> =
    JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n)));
  const bank: Bank = {};
  let at = 4 + n, start = performance.now();
  for (const [key, span] of Object.entries(table)) {
    const count = typeof span === "number" ? span : span[1];
    const pcm = typeof span === "number" ? new Int16Array(bytes, at, count) : null;
    const codes = typeof span === "number" ? null : new Uint8Array(bytes, 4 + n + span[0], (count + 1) >> 1);
    const buffer = bank[key] = c.createBuffer(1, count, RATE), y = buffer.getChannelData(0);
    let p = 0, s = 30;
    for (let i = 0; i < count;) {
      const end = Math.min(count, i + 4096);
      if (pcm) for (; i < end; i++) y[i] = pcm[i] / 32768;
      else for (; i < end; i++) {
        const code = (codes![i >> 1] >> (i & 1 ? 4 : 0)) & 15, st = STEP[s];
        let q = st >> 3;
        if (code & 4) q += st;
        if (code & 2) q += st >> 1;
        if (code & 1) q += st >> 2;
        p = Math.max(-32768, Math.min(32767, p + (code & 8 ? -q : q)));
        s = Math.max(0, Math.min(88, s + MOVE[code & 7]));
        y[i] = p / 32768;
      }
      if (performance.now() - start >= 1.2) {
        await (tasks?.yield?.() ?? new Promise<void>(resolve => setTimeout(resolve)));
        start = performance.now();
      }
    }
    if (pcm) at += count * 2;
    else {
      // Old clips include unwindowed skids and horns. Match the first
      // sample to the last without shortening the engine's exact period.
      const delta = y[count - 1] - y[0];
      for (let i = 0; i < 96; i++) y[i] += delta * (1 - i / 96) ** 2;
    }
  }
  return bank;
}

export async function loadBank(c: BaseAudioContext): Promise<Bank> {
  const banks = await Promise.allSettled([unpack(c, "audio"), unpack(c, "roam")]);
  const result: Bank = {};
  for (const b of banks) {
    if (b.status === "fulfilled") Object.assign(result, b.value);
    else console.warn("Audio bank unavailable", b.reason);
  }
  return result;
}
