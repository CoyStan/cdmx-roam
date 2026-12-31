import { reducedMotion } from "../../core/camera/boom";
import { el } from "../../ui/dom";
import { assist, go, later, lens, trip, type Desk, type Scene } from "../azul/scene";
import type { Choice } from "../monday/panel";
import { capture } from "../camera";
import { createDancers, type DanceMove } from "./dancers";
import { createPista } from "./pista";
import { bestDance, pieTemporary, saveDance } from "./save";
import { matinee } from "./scene";
import { beats, callAt, direction, downbeat, early, endBeat, lesson, sequence, span, type Step } from "./steps";
import "./baile.css";

type Stage="foro"|"rhythm"|"pose"|"duet"|"invitation";
const arrows={left:"←",up:"↑",right:"→",down:"↻"};
const keys={left:"A",up:"W",right:"D",down:"S"} as const;
const order:Step[]=["left","up","right","down"];
const rehearsal:Step[]=["left","right","up","down"];

export function salsa(ctx:Desk):Scene {
  const {g,text,ui,sound,begin}=ctx, {camera}=g;
  const calm=reducedMotion(), cast=createDancers(ctx), song=createPista(g), restore=matinee(ctx);
  let lang="", stage:Stage="foro", age=0, pupil=lesson(), hit="", gentle=calm, pending=false, dead=false;
  let current=0, seconds=0, rest=0, held=0, pose=true, tried=0, failed=false;
  let photo:string|undefined, selected=-1;
  const status=el("","span"), count=el("","strong"), bar=el("","i");
  const score=el("pie-meter","div",status,bar,count);
  score.setAttribute("role","status");
  ui.root.querySelector(".mo-bottom")!.prepend(score);
  let controls:HTMLButtonElement[]=[];
  const names=()=>({
    left:text("Izquierda","Left"),right:text("Derecha","Right"),up:text("Adelante","Forward"),down:text("Vuelta","Turn"),
  });
  const result=()=>gentle?text("A tu ritmo","At your pace"):text("A tiempo","On beat")+"  "+pupil.presses.size+"/13";
  function updateCue() {
    const beat=seconds/downbeat;
    const i=gentle?current:callAt(beat);
    const step:Step|undefined=gentle?rehearsal[i]:sequence[i];
    const lead=beats[i]-beat;
    const ready=!!step && (gentle?rest<=0:!pupil.presses.has(i) && lead<=early);
    const applause=beat<held;
    const pulse=gentle?Number(ready):!step?1:1-Math.max(0,Math.min(1,lead/2));
    const serial=[i,ready,applause,hit,lang,gentle,Math.max(0,Math.ceil(4-beat))].join("|");
    if (serial!==score.dataset.call) {
      score.dataset.call=serial;
      score.dataset.cue=ready?step:"";
      count.textContent=gentle?Math.min(4,current)+"/4":pupil.presses.size+"/13";
      status.textContent=applause ? hit :
        !step ? text("¡Eso!","That’s it!") :
        ready ? arrows[step]+"   "+names()[step] :
        !gentle && beat<2.8 ? text("Entramos en ","Get ready in ")+Math.ceil(4-beat):
        text("Sigue el paso","Stay with her");
      controls.forEach((b,n)=>{
        const key=order[n];
        b.classList.toggle("pie-on",ready && key===step);
        b.classList.toggle("pie-next",!!step && !ready && key===step && !pupil.presses.has(i));
      });
    }
    if (!calm) bar.style.transform="scaleX("+pulse.toFixed(2)+")";
  }
  function draw() {
    lang=g.lang;
    score.hidden=stage!=="rhythm";
    const tag=text("Pasito de domingo","Sunday steps"), mom=text("Mamá","Mom");
    const rewind:Choice={action:"back",key:"R",label:text("Otra vez","Again")};
    const leave=later(ctx);
    if (stage==="foro") {
      const best=bestDance();
      ui.draw({stage,tag,caption:"Parque México  ·  Foro Lindbergh",
        text:text("Mamá · Ponle el temporizador. Si te piso, tú di que así es el paso.",
          "Mom · Set the timer. If I step on you, tell them it’s part of the dance."),
        note:text("Toca la flecha cuando se encienda.","Tap each arrow as it lights up."),
        status:best>0?text("Récord   ","Best   ")+best+"/13":"",
        buttons:[go(text("Bailar","Dance")),assist(text("Sin reloj","Untimed")),leave]});
    } else if (stage==="rhythm") {
      const action=names();
      ui.draw({stage,tag:gentle?text("Sin reloj","Untimed"):tag,
        text:gentle ? text("Sigue a mamá. Un paso a la vez.","Follow Mom. One step at a time.") :
          text("Toca la flecha amarilla.","Tap the yellow arrow."),
        choices:order.map((key):Choice=>({action:key,label:arrows[key],aria:action[key],key:keys[key]})),
        buttons:[gentle ? {action:"nudge",key:"R",label:text("Con música y reloj","Timed dance")}:
          assist(text("Sin reloj","Untimed")),leave]});
      controls=Array.from(ui.root.querySelectorAll<HTMLButtonElement>(".mo-choices button"));
      score.dataset.call=""; updateCue();
    } else if (stage==="pose") {
      ui.draw({stage,tag:mom,caption:result(),
        text:text("Si oyes un clic, que sea de la cámara. Mis rodillas ya empezaron.",
          "If you hear a click, I hope it’s the camera. My knees already started."),
        status:failed?text("No salió. Prueba otra vez.","It didn’t take. Try again."):"",
        choices:[{action:"way",key:"Z",label:pose?text("Otro paso","Try a step"):text("¡Esos cinco!","High five!")}],
        buttons:[go(text("Tomar la foto","Take photo")),rewind,leave]});
    } else if (stage==="duet") {
      ui.draw({stage,tag:mom,picture:photo,caption:"Parque México",
        text:photo?text("¡Mira nada más! La primera de las dos generaciones donde nadie sale cortado.",
          "Look at us! Two generations in one frame, and nobody got cut off."):
          text("Se veló. Inés nos hace una ilustración.","The film fogged up. Inés can draw us."),
        buttons:[go(text("Mandar a Inés","Send to Inés")),
          {action:"back",key:"R",label:text("Repetir foto","Retake")},leave]});
    } else {
      ui.draw({stage,tag:"Inés",caption:"Las Islas  ·  CU",
        text:text("No le pongas «Mamá». Pregúntale cómo quiere firmar.",
          "Don’t put “Mom” in the credits. Ask her what name she wants in print."),
        status:pieTemporary()?text("Guardado en esta sesión","Saved for this session"):"",
        buttons:[go(text("Ir a la feria","Go to the fair")),trip(ctx),leave]});
    }
  }
  function show(next:Stage) {
    age=0; pending=false; selected=-1;
    stage=next; draw();
  }
  function start(easy:boolean) {
    pupil=lesson(); seconds=rest=held=0; hit="";
    gentle=easy; current=0; failed=false; photo=undefined; pose=true;
    song.stop();
    show("rhythm");
  }
  function react(step:Step) {
    const beat=seconds/downbeat;
    if (gentle) {
      if (rest>0 || rehearsal[current]!==step) return;
      rest=span(step)*downbeat;
      current++;
    } else if (!pupil.give(beat,step)) return;
    hit=step==="down"?text("¡Vuelta!","Spin!"):
      ["¡Eso!","¡Ándale!","¡Así!"][pupil.presses.size%3];
    held=beat+.6; updateCue();
  }
  function dance(dt:number) {
    seconds+=dt;
    const beat=seconds/downbeat;
    song.update(seconds);
    if (gentle) {
      rest=Math.max(0,rest-dt);
      const step=rehearsal[Math.max(0,current-1)];
      cast.update(dt,beat,rest>0?direction[step]:"rest",rest>0?1-rest/(span(step)*downbeat):0);
    } else {
      const d=pupil.current(beat);
      if (d) cast.update(dt,beat,d.move,d.phase,d.pupil,d.pupilPhase);
      else cast.update(dt,beat,"rest",0);
    }
    updateCue();
    if (gentle?current===4 && rest===0:beat>=endBeat) {
      song.release(); show("pose");
    }
  }
  draw();
  return {
    act(key) {
      if (dead || g.paused || pending) return;
      if (stage==="foro") {
        if (key==="go" || key==="nudge") start(key==="nudge");
      } else if (stage==="rhythm") {
        if (key==="nudge") start(!gentle);
        if (key==="left" || key==="right" || key==="up" || key==="down") react(key);
      } else if (stage==="pose") {
        if (key==="go" && (age>.67 && cast.ready() || age>6)) pending=true;
        if (key==="back") show("foro");
        if (key==="way") { pose=!pose; failed=false; show("pose"); }
      } else if (stage==="duet") {
        if (key==="back") { failed=false; show("pose"); }
        else if (key==="go" && saveDance(pupil.presses.size,photo)) {sound.message();show("invitation");}
      } else if (key==="go" || key==="extra") begin("issue",key==="go");
    },
    update(dt) {
      if (g.paused || dead) return;
      if (lang!==g.lang) draw();
      age+=dt;
      const a=camera.aspect, x=-190.22;
      if (stage==="foro") {
        song.warm();
        cast.update(dt,age/downbeat,"rest",0);
        const s=calm?0:Math.min(1,age/5);
        camera.position.set(x,1.86+.22*s,1699.63-3.45*s);
        camera.lookAt(x,3.87-.38*s,1684.13);
        lens(g,a<1?54:37);
      } else {
        if (stage==="rhythm") dance(dt);
        else {
          const move:DanceMove=pose?"pose":"forward";
          cast.update(dt,seconds/downbeat,move,pose?Math.min(1,age):.37);
          if (stage==="pose") {
            const ready=age>.67 && cast.ready() || age>6;
            if (selected!==Number(ready)) {
              selected=Number(ready);
              ui.primary(ready?text("Tomar la foto","Take photo"):text("Preparando…","Getting ready…"),ready);
            }
          }
        }
        const shift=stage==="rhythm" && !calm?.10*Math.sin(seconds*.73):0;
        camera.position.set(x+shift,2.37,1688.48);
        const framing=stage==="rhythm" && a>=1 ? innerHeight<540?2.07:1.97 : a<1?2.1:innerHeight<540?2.08:2.22;
        camera.lookAt(x,framing,1684.13);
        lens(g,Math.max(stage==="rhythm" && a>1?42:35,360/Math.PI*Math.atan(1.46/(4.35*a))));
      }
    },
    afterRender() {
      if (!pending || dead || g.paused || stage!=="pose" || age<.67) return;
      pending=false;
      photo=cast.ready()?capture(g):undefined;
      if (!photo && tried++===0) { failed=true; draw(); return; }
      sound.click(); show("duet");
    },
    dispose() { dead=true; cast.dispose(); song.dispose(); score.remove(); restore(); },
  };
}
