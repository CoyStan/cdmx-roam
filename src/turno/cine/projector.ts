import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";
import type { Game } from "../../core/types";
import { sample } from "../sound";
import { drawFilm, type FilmStyle } from "./film";
import { lastCard } from "./credits";
import type { Bill } from "./bill";

export function projector(g:Game,style:FilmStyle) {
  const stock=document.createElement("canvas"),card=document.createElement("canvas");
  const small=g.quality.mobile || g.quality.tier==="low";
  stock.width=card.width=small?544:800;
  stock.height=card.height=stock.width*9/16;
  const c=stock.getContext("2d",{alpha:false})!, proof=card.getContext("2d",{alpha:false})!;
  const film=new CanvasTexture(stock);
  film.colorSpace=SRGBColorSpace;
  film.minFilter=LinearFilter;film.generateMipmaps=false;
  let stamp=-1,split=-1,dead=false;
  // Use the same exposed strip in the bike viewfinder and on the sheet.
  // Only upload on a new cell. A stopped reel costs no canvas paints.
  function expose(phase:number,error=0) {
    const cell=Math.round(phase*216);
    const n=Math.abs(error)<.044?0:Math.round(error*160);
    if (cell===stamp && split===n) return;
    if (n===0) drawFilm(c,cell/216,style);
    else {
      if (!split || cell!==stamp) drawFilm(proof,cell/216,style);
      const w=card.width, h=card.height, shift=n*w/470;
      c.fillStyle="#151820";c.fillRect(0,0,w,h);
      c.drawImage(card,0,0,w,h/2,shift,0,w,h/2);
      c.drawImage(card,0,h/2,w,h/2,-shift,h/2,w,h/2);
      c.fillStyle="rgba(255,237,163,.85)";
      c.fillRect(0,h/2-1,w,2);
    }
    stamp=cell;split=n;film.needsUpdate=true;
  }
  function credits(bill:Bill) {
    const key=bill.lang==="es"?-2:-3;
    if (stamp===key) return;
    lastCard(c,bill);
    stamp=key;split=0;film.needsUpdate=true;
  }
  let source:AudioBufferSourceNode|undefined, gain:GainNode|undefined;
  let playing=false,loading=false,clip:AudioBuffer|undefined,fetchTime=-10,age=0;
  function hush() {
    if (!source || !gain) return;
    const node=source,bus=gain, now=bus.context.currentTime;
    const detach=()=>{node.disconnect();bus.disconnect();};
    if (dead || bus.context.state!=="running") {
      node.stop();detach();
    } else {
      bus.gain.setTargetAtTime(.0001,now,.025);
      node.onended=detach;node.stop(now+.14);
    }
    source=undefined;gain=undefined;
  }
  function motor(dt:number,rate:number) {
    age+=dt;
    const bus=g.soundBus?.();
    if (dead || !bus) {hush();return;}
    const ctx=bus.context;
    if (!loading && !clip && age-fetchTime>5) {
      loading=true;fetchTime=age;
      void sample(ctx,"ui/cine-proyector.mp3").then(take=>{loading=false;if(!dead)clip=take;});
    }
    if (rate===0) {
      if (playing) {playing=false;hush();}
      return;
    }
    if (!clip) return;
    if (!source || !gain) {
      playing=true;
      source=ctx.createBufferSource();source.buffer=clip;
      gain=ctx.createGain();gain.gain.value=.001;source.connect(gain);gain.connect(bus.fx);
      source.loop=true;source.loopStart=1.55;source.loopEnd=3.68;
      source.playbackRate.value=rate;source.start();
    }
    source.playbackRate.setTargetAtTime(rate,ctx.currentTime,.08);
    gain.gain.setTargetAtTime(rate<.8?.15:.30,ctx.currentTime,.15);
  }
  expose(0);
  return {film,stock,expose,credits,motor,dispose() {
    dead=true;hush();film.dispose();stock.remove();
    stock.width=stock.height=card.width=card.height=0;
  }};
}
