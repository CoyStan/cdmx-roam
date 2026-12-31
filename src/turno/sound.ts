import { asset } from "../core/asset";
import type { Game } from "../core/types";
import { play } from "../v2/audio/nodes";

const cache = new WeakMap<BaseAudioContext, Map<string, Promise<AudioBuffer | undefined>>>();
export function sample(c: BaseAudioContext, path: string, priority: RequestPriority = "auto") {
  let bank = cache.get(c);
  if (!bank) cache.set(c, bank = new Map());
  let entry = bank.get(path);
  if (!entry) {
    entry = fetch(asset(path), { priority }).then(async response => {
      if (!response.ok) throw Error("No sample");
      return c.decodeAudioData(await response.arrayBuffer());
    }).catch(() => { bank.delete(path); return undefined; });
    bank.set(path, entry);
  }
  return entry;
}

/** Two short glass transients, routed through the existing effects fader. */
function chime(to: AudioNode) {
  const c = to.context;
  for (const delay of [0, .11]) {
    const osc = c.createOscillator(), body = c.createGain();
    const t = c.currentTime+delay;
    osc.frequency.setValueAtTime(delay ? 1250 : 910, t);
    osc.frequency.exponentialRampToValueAtTime(delay ? 1100 : 811, t+.035);
    body.gain.setValueAtTime(0, t);
    body.gain.linearRampToValueAtTime(.085, t+.006);
    body.gain.exponentialRampToValueAtTime(.0001, t+.32);
    osc.connect(body); body.connect(to);
    osc.start(t); osc.stop(t+.33);
  }
}

export function createShiftSound(g: Game, resuming = false) {
  let closed = false, elapsed = 0, ordered = resuming, cooking = resuming, notice = resuming;
  let ignition: (() => void) | undefined, kitchen: (() => void) | undefined;
  let object: (() => void) | undefined, cue = 0;
  let shutter: AudioBuffer | undefined, loaded = false;
  return {
    update(dt: number) {
      elapsed += dt;
      if (closed) return;
      const bus = g.soundBus?.();
      if (!bus) return;
      if (!ordered && elapsed < 1.9) {
        ordered = true;
        void sample(bus.context, "ui/turno-arranque.mp3", "high").then(buffer => {
          if (!closed && elapsed < 1.9 && g.soundBus?.() && g.mode === "drive") ignition = play(bus.fx, buffer, 1.15);
        });
      }
      if (!cooking && elapsed < 2 && g.speed < 5) {
        cooking = true;
        void sample(bus.context, "ui/turno-comal.mp3", "high").then(buffer => {
          if (!closed && elapsed < 2 && g.soundBus?.() && g.speed < 6) kitchen = play(bus.local, buffer, .78, 1, .52);
        });
      }
      if (!loaded) {
        loaded = true;
        void sample(bus.context, "ui/turno-obturador.mp3").then(buffer => { shutter = buffer; });
      }
      if (!notice && elapsed >= .64 && elapsed < 2.1) { notice = true; chime(bus.fx); }
      if (g.speed > 7 || g.mode !== "drive") {
        ignition?.(); ignition = undefined;
        kitchen?.(); kitchen = undefined;
      }
    },
    message() { const bus = g.soundBus?.(); if (bus) chime(bus.fx); },
    tick() {
      const bus = g.soundBus?.();
      if (!bus || closed) return;
      const c = bus.context, t = c.currentTime;
      const osc = c.createOscillator(), level = c.createGain();
      osc.frequency.value = 1470;
      level.gain.setValueAtTime(0,t);
      level.gain.linearRampToValueAtTime(.046,t+.003);
      level.gain.exponentialRampToValueAtTime(.0001,t+.064);
      osc.connect(level); level.connect(bus.fx);
      osc.start(t); osc.stop(t+.065);
    },
    click() { const bus = g.soundBus?.(); if (bus) play(bus.fx, shutter, .42); },
    prop(id: "llave" | "prensa" | "paquete" | "tablas" | "aplausos" | "barro" | "globo" | "refri" | "maleta" | "liston" | "canela" | "vochito", rate = 1) {
      const bus = g.soundBus?.();
      if (!bus || closed) return;
      const ticket = ++cue, start = elapsed;
      void sample(bus.context, "ui/turno-"+id+".mp3").then(buffer => {
        if (closed || ticket !== cue || g.paused || elapsed-start > .34 || !g.soundBus?.()) return;
        object?.();
        object = play(bus.fx, buffer, id === "prensa" ? (rate > 1 ? .35 : .67) : id==="globo" ? .29 :
          id==="barro" ? .55 : id==="vochito" ? .59 : .82, rate);
      });
    },
    dispose() { closed = true; ignition?.(); kitchen?.(); object?.(); },
  };
}
