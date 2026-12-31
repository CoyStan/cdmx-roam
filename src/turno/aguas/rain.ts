import { asset } from "../../core/asset";
import type { Game } from "../../core/types";
import { weatherFor } from "../../v2/gameplay/cdmx_weather";

const cuts={
  flap:[.55,1.45,.56], catch:[1.68,.56,.89], slide:[6.24,1.03,.83], tug:[3.11,.97,.37],
};
export function downpour(g:Game) {
  const weather=weatherFor(g), before=weather?.getMode();
  const abort=new AbortController(), sources=new Set<AudioBufferSourceNode>();
  let hissing:AudioBufferSourceNode|undefined, volume:GainNode|undefined;
  let vinyl:AudioBuffer|undefined, drops:AudioBuffer|undefined;
  let active=false, requested=false, dead=false;
  async function sample(context:BaseAudioContext,key:"lona"|"lluvia") {
    try {
      const response=await fetch(asset("ui/turno-"+key+".mp3"),{signal:abort.signal});
      if (!response.ok || dead) return;
      const data=await response.arrayBuffer();
      if (dead) return;
      const sound=await context.decodeAudioData(data);
      if (dead) return;
      if (key==="lona") vinyl=sound; else drops=sound;
    } catch { /* The visual and tactile cues are independent. */ }
  }
  function one(id:keyof typeof cuts) {
    const bus=g.soundBus?.();
    if (dead || !bus || !vinyl) return;
    const c=bus.context, now=c.currentTime;
    const src=c.createBufferSource(), gain=c.createGain();
    const [offset,duration,amplitude]=cuts[id];
    src.buffer=vinyl;
    src.connect(gain); gain.connect(bus.fx);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(amplitude,now+.015);
    gain.gain.setValueAtTime(amplitude,now+duration-.07);
    gain.gain.linearRampToValueAtTime(0,now+duration);
    src.onended=()=>{ src.disconnect();gain.disconnect();sources.delete(src); };
    sources.add(src); src.start(now,offset,duration);
  }
  function update() {
    if (dead) return;
    const bus=g.soundBus?.();
    if (!bus) return;
    const c=bus.context;
    if (!requested) {
      requested=true;
      void sample(c,"lona");void sample(c,"lluvia");
    }
    if (active && drops && !hissing) {
      const now=c.currentTime;
      volume=c.createGain();
      volume.gain.setValueAtTime(0,now);
      volume.gain.linearRampToValueAtTime(.76,now+1.1);
      volume.connect(bus.local);
      hissing=c.createBufferSource();
      hissing.buffer=drops;
      hissing.loop=true;hissing.loopStart=6.46;hissing.loopEnd=14.24;
      hissing.connect(volume);hissing.start();
    }
  }
  update();
  return {
    one,update,
    start() {
      if (active || dead) return;
      active=true;
      if (weather?.getMode()===before) weather?.setMode("rain");
    },
    dispose() {
      dead=true;abort.abort();
      if (active && before && weather?.getMode()==="rain") weather.setMode(before);
      hissing?.stop();hissing?.disconnect();volume?.disconnect();
      for (const n of sources) { n.stop();n.disconnect(); }
      sources.clear();
      vinyl=drops=undefined;
    },
  };
}
