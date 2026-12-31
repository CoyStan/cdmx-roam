// El pregón and the small sounds of the run. The voice is one replaceable
// file; everything that makes it a cheap loudspeaker in a street happens here,
// so a new recording gets the same treatment.
import { asset } from "../../core/asset";
import type { Game } from "../../core/types";

const VOLUMES = [1, .45, 0] as const;
const KEY = "cdmx-fierro-bocina";

export function createFierroAudio(g: Game) {
  let voice: AudioBuffer | null = null, failed = false, loading: Promise<void> | undefined;
  let level = 0; try { level = Math.max(0, Math.min(2, Number(localStorage.getItem(KEY)) || 0)); } catch { /* default */ }
  let playing: { stop(): void; pan: StereoPannerNode; gain: GainNode; echo: GainNode[]; until: number } | undefined;
  let restUntil = 0, curve: Float32Array<ArrayBuffer> | undefined;

  function load(c: BaseAudioContext) {
    // One replaceable file. Without it the loudspeaker plays a short chime instead.
    return loading ??= Promise.resolve().then(() => fetch(asset("audio/fierro-viejo/pregon.mp3")))
      .then((r) => { if (!r.ok) throw new Error("pregon " + r.status); return r.arrayBuffer(); })
      .then((bytes) => c.decodeAudioData(bytes)).then((b) => { voice = b; })
      .catch((e) => { failed = true; console.warn("Fierro viejo: sin pregón, queda el timbre", e); });
  }
  // Three notes of a PA chime, in case the file is missing.
  function chime(c: BaseAudioContext) {
    const rate = c.sampleRate, b = c.createBuffer(1, Math.floor(rate * 2.6), rate), y = b.getChannelData(0);
    [523.25, 659.25, 783.99, 659.25].forEach((hz, n) => {
      for (let i = 0, at = Math.floor(n * .55 * rate); i < rate * .9 && at + i < y.length; i++) {
        const t = i / rate; y[at + i] += Math.sin(t * hz * 6.2832) * Math.exp(-t * 3.2) * .5 + Math.sin(t * hz * 12.566) * Math.exp(-t * 5) * .12;
      }
    });
    return b;
  }
  function shaper() {
    if (curve) return curve;
    curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * 3.2; curve[i] = Math.tanh(x) * .82 + Math.tanh(x * 3) * .1; }
    return curve;
  }
  /** Distance to the nearest wall on each side of the truck, for the echo. */
  function walls(x: number, z: number, heading: number) {
    const reach = 60, s = Math.sin(heading), c = Math.cos(heading);
    return [1, -1].map((side) => g.collider.sweep(x, z, x + c * side * reach, z - s * side * reach, 2.5) * reach);
  }

  function shout(x: number, z: number, heading: number) {
    const bus = g.soundBus?.(); if (!bus || !VOLUMES[level]) return false;
    const c = bus.context, buffer = voice ?? (failed ? chime(c) : null);
    if (!buffer) { void load(c); return false; }
    playing?.stop();
    const t = c.currentTime, src = c.createBufferSource(); src.buffer = buffer;
    // Horn driver: no lows, a nasal peak, a hard knee and no air on top.
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 430; hp.Q.value = .8;
    const peak = c.createBiquadFilter(); peak.type = "peaking"; peak.frequency.value = 1750; peak.Q.value = 1.4; peak.gain.value = 9;
    const drive = c.createWaveShaper(); drive.curve = shaper(); drive.oversample = "2x";
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3300; lp.Q.value = .9;
    const gain = c.createGain(), pan = c.createStereoPanner();
    gain.gain.value = 0;
    src.connect(hp).connect(peak).connect(drive).connect(lp).connect(gain); gain.connect(pan).connect(bus.local);
    // Two walls answer: the nearer one first and brighter. Fixed delays per shout, never swept.
    const [left, right] = walls(x, z, heading), echo: GainNode[] = [];
    for (const [d, side] of [[left, -1], [right, 1]] as const) {
      const open = d >= 59, delay = c.createDelay(.6), tone = c.createBiquadFilter(), send = c.createGain(), back = c.createGain(), p = c.createStereoPanner();
      delay.delayTime.value = Math.min(.5, .05 + (2 * d) / 343 + (open ? .12 : 0));
      tone.type = "lowpass"; tone.frequency.value = open ? 1300 : 2300;
      send.gain.value = open ? .1 : Math.max(.16, .46 - d * .007); back.gain.value = open ? .12 : .3; p.pan.value = side * .75;
      gain.connect(delay); delay.connect(tone).connect(send).connect(p).connect(bus.local); send.connect(back).connect(delay);
      echo.push(send);
    }
    src.start(t);
    const stop = () => { try { gain.gain.cancelScheduledValues(c.currentTime); gain.gain.setTargetAtTime(0, c.currentTime, .05); src.stop(c.currentTime + .4); } catch { /* already over */ } playing = undefined; };
    src.onended = () => { if (playing?.pan === pan) playing = undefined; setTimeout(() => { try { gain.disconnect(); pan.disconnect(); for (const e of echo) e.disconnect(); } catch { /* closed graph */ } }, 1600); };
    playing = { stop, pan, gain, echo, until: t + buffer.duration };
    return true;
  }

  // Short synthesised sounds: a clang for steel, a whump for a mattress, a bong for a drum.
  function noise(c: BaseAudioContext, seconds: number) { const b = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate), y = b.getChannelData(0); for (let i = 0; i < y.length; i++) y[i] = Math.random() * 2 - 1; return b; }
  function tone(c: BaseAudioContext, out: AudioNode, hz: number, at: number, seconds: number, level: number, type: OscillatorType = "sine", glide = 1) {
    const o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(hz, at); if (glide !== 1) o.frequency.exponentialRampToValueAtTime(hz * glide, at + seconds);
    v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(level, at + .004); v.gain.exponentialRampToValueAtTime(.0008, at + seconds);
    o.connect(v).connect(out); o.start(at); o.stop(at + seconds + .02);
  }
  return {
    preload() { const bus = g.soundBus?.(); if (bus) void load(bus.context); },
    get level() { return level; },
    /** Loud, soft, off. */
    cycle() { level = (level + 1) % 3; try { localStorage.setItem(KEY, String(level)); } catch { /* session only */ } if (!VOLUMES[level]) playing?.stop(); return level; },
    /** now: seconds of the run clock. Shouts only after a rest, never twice in a row. */
    shout(now: number, x: number, z: number, heading: number, force = false) {
      if (playing || (!force && now < restUntil)) return false;
      if (!shout(x, z, heading)) return false;
      restUntil = now + (voice?.duration ?? 3) + 24 + Math.random() * 14;
      return true;
    },
    /** Every frame: where the horn is relative to the listener. */
    place(dx: number, dz: number, right: { x: number; z: number }) {
      if (!playing) return;
      const d = Math.hypot(dx, dz), c = playing.pan.context;
      playing.pan.pan.setTargetAtTime(Math.max(-.85, Math.min(.85, ((dx * right.x + dz * right.z) / Math.max(d, 4)) * 1.1)), c.currentTime, .06);
      playing.gain.gain.setTargetAtTime((VOLUMES[level] * .5) / (1 + (d / 26) ** 2), c.currentTime, .08);
    },
    hush() { playing?.stop(); },
    thing(kind: number, chain: number) {
      const bus = g.soundBus?.(); if (!bus) return;
      const c = bus.context, t = c.currentTime, out = bus.fx;
      if (kind === 2) { // Mattress.
        const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(); s.buffer = noise(c, .3); f.type = "lowpass"; f.frequency.value = 260;
        v.gain.setValueAtTime(.5, t); v.gain.exponentialRampToValueAtTime(.001, t + .28); s.connect(f).connect(v).connect(out); s.start(t);
        tone(c, out, 82, t, .22, .3, "sine", .6);
      } else if (kind === 1) { tone(c, out, 148, t, .7, .26, "sine", .97); tone(c, out, 236, t, .5, .14); tone(c, out, 371, t, .3, .07); }
      else {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(); s.buffer = noise(c, .09); f.type = "bandpass"; f.frequency.value = kind === 3 ? 900 : 1500; f.Q.value = 1.2;
        v.gain.setValueAtTime(.34, t); v.gain.exponentialRampToValueAtTime(.001, t + .08); s.connect(f).connect(v).connect(out); s.start(t);
        const base = [0, 0, 0, 310, 205, 240, 150][kind] || 420;
        for (const [k, a, d] of [[1, .16, .5], [2.31, .09, .34], [3.86, .06, .22], [5.2, .03, .14]]) tone(c, out, base * k, t, d, a, "triangle");
        tone(c, out, 70, t, .16, .32, "sine", .7);
      }
      // The till: one coin per step of the chain.
      for (let i = 0; i <= Math.min(4, chain); i++) tone(c, out, 1180 * 2 ** (i / 6), t + .1 + i * .07, .16, .05, "square");
    },
    beep(high: boolean) { const bus = g.soundBus?.(); if (bus) tone(bus.context, bus.fx, high ? 880 : 440, bus.context.currentTime, high ? .5 : .16, .09, "square"); },
    buzz() { const bus = g.soundBus?.(); if (bus) tone(bus.context, bus.fx, 96, bus.context.currentTime, .3, .12, "sawtooth", .7); },
  };
}
