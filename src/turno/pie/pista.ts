import type { Game } from "../../core/types";
import { asset } from "../../core/asset";

// One pause hook per game. Game.on has no unsubscribe and a previous
// visit must not retain any decoded audio, HUD or dance state.
const stops=new WeakMap<Game,{silence?:()=>void}>();
export function createPista(g:Game) {
  if (!stops.has(g)) {
    const slot:{silence?:()=>void}={};
    g.on("pause",on=>{if(on)slot.silence?.();});
    g.on("sound",on=>{if(!on)slot.silence?.();});
    stops.set(g,slot);
  }
  const slot=stops.get(g)!, abort=new AbortController();
  let source:AudioBufferSourceNode|undefined, buffer:AudioBuffer|undefined, gain:GainNode|undefined;
  let requested=false, origin=0, dead=false;
  function stop() {
    if (!source) return;
    source.stop(); source.disconnect(); gain?.disconnect();
    source=undefined; gain=undefined;
  }
  slot.silence=stop;
  function load(c:BaseAudioContext) {
    requested=true;
    void fetch(asset("ui/turno-pista.mp3"),{signal:abort.signal}).then(async r=>{
      if (!r.ok || dead) return;
      const data=await r.arrayBuffer();
      if (dead) return;
      const song=await c.decodeAudioData(data);
      if (!dead) buffer=song;
    }).catch(()=>{ /* The visual track also runs without sound. */ });
  }
  function warm() {
    if (dead || requested) return;
    const c=g.soundBus?.()?.context;
    if (c) load(c);
  }
  function update(seconds:number) {
    const bus=g.soundBus?.();
    if (dead || !bus || document.hidden || g.paused) { stop(); return; }
    const c=bus.context;
    if (!buffer) { if (!requested) load(c); return; }
    if (source && Math.abs(seconds-(c.currentTime-origin))<.15) return;
    stop();
    const now=c.currentTime;
    origin=now-seconds;
    gain=c.createGain();
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.66,now+.047);
    gain.connect(bus.fx);
    source=c.createBufferSource();
    source.buffer=buffer;
    source.loop=true; source.loopStart=0; source.loopEnd=24;
    source.connect(gain);
    source.start(now,seconds%24);
  }
  warm();
  return {
    warm,update,stop,
    release() {
      if (!source || !gain) return;
      const player=source, node=gain, now=node.context.currentTime;
      source=undefined; gain=undefined;
      node.gain.cancelScheduledValues(now);
      node.gain.setValueAtTime(node.gain.value,now);
      node.gain.linearRampToValueAtTime(0,now+.51);
      player.onended=()=>{ player.disconnect(); node.disconnect(); };
      player.stop(now+.52);
    },
    dispose() {
      dead=true; stop(); buffer=undefined; abort.abort();
      if (slot.silence===stop) delete slot.silence;
    },
  };
}
