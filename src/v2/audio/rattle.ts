import type { Game } from "../../core/types";

// Dry impacts on the local effects bus. Nothing allocated when muted.
// Each hit has a short pitch fall and all sources stop within .4 s.
export function rattle(g: Game, speed: number, notes: readonly number[], volume: number) {
  const bus = g.soundBus?.();
  if (!bus) return;
  const { context: c, local } = bus;
  const level = Math.min(1,speed/26);
  for (let i=0; i<notes.length; i++) {
    const o = c.createOscillator(), gain = c.createGain();
    const t = c.currentTime + .018*i*i;
    const hz = notes[i];
    o.type = i<3 ? "triangle" : "sine";
    o.frequency.setValueAtTime(hz*1.6,t);
    o.frequency.exponentialRampToValueAtTime(hz*.63,t+.043);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(Math.max(.001,level*volume/(1+i*.85)),t+.002);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.078);
    o.connect(gain).connect(local);
    o.onended = () => { o.disconnect(); gain.disconnect(); };
    o.start(t); o.stop(t+.082);
  }
}
