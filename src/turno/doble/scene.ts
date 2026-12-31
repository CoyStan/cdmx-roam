import { avatar, orangeJacket } from "../../core/config";
import { reducedMotion } from "../../core/camera/boom";
import { el } from "../../ui/dom";
import { readShift } from "../save";
import { assist, go, later, type Desk, type Scene } from "../azul/scene";
import { prepareCast } from "./cast";
import { createSweep } from "./sweep";
import { shotList } from "./camera";
import { Dash, stride, sweepTime } from "./dash";
import { newNegative, pocketPrint } from "./negative";
import { annotated } from "./edition";
import { printAlbum } from "./print";
import { face, spot } from "./marks";
import { keep, keepsake, flushAlbums, type Exposure } from "./save";
import "./scene.css";

type Beat="hello"|"pose"|"dash"|"finish"|"print";

export async function preparePhoto(ctx:Desk):Promise<()=>Scene> {
  const {g}=ctx;
  const cast=await prepareCast(g,ctx.host.prepareProp);
  return ()=>{
    const previous={firstPerson:g.firstPerson,selfPortrait:g.selfPortrait,markRun:g.markRun,portraitSpace:g.portraitSpace};
    const actors=cast();
    let sweep:ReturnType<typeof createSweep>|undefined;
    function release() {
      sweep?.dispose();
      actors.dispose();
      Object.assign(g,previous);
    }
    try {
      sweep=createSweep(g);
      return doubleShift(ctx,actors,sweep,release);
    } catch (error) {
      release();
      ctx.ui.root.querySelectorAll(".db-clock,.db-mount").forEach(node=>node.remove());
      throw error;
    }
  };
}

function doubleShift(ctx:Desk,actors:ReturnType<Awaited<ReturnType<typeof prepareCast>>>,
    sweep:ReturnType<typeof createSweep>,release:()=>void):Scene {
  const {g,host,ui,sound,text}=ctx;
  const center=spot(0), left=spot(-7), right=spot(7);
  const breakfast=readShift().runs>0;
  const camera=shotList(g);
  const oldSprint=keepsake("sprint")?.meta;
  let record=oldSprint && !oldSprint.guided?oldSprint.seconds:undefined;
  const start={...left,heading:face+.18,time:1,wave:true};
  const last={...right,heading:face-.24,time:.59,wave:true};
  const runner={...left,heading:face+Math.PI,speed:0};
  g.firstPerson=false;
  g.portraitSpace={...center,radiusSq:191};
  g.selfPortrait=start;
  const progress=el("db-needle","i");
  const strip=el("db-timer","div",progress), clock=el("","b");
  const meter=el("db-clock","div",strip,clock);
  meter.setAttribute("aria-hidden","true");
  const mat=el("db-viewer","div"), mount=el("db-mount","div",mat);
  const zoom=el("db-zoom","button");
  zoom.type="button";
  mount.append(zoom);
  ui.root.append(meter,mount);
  let dead=false,time=0,beat:Beat="hello",lang="",part=0,wide=false;
  let dash=new Dash(), lane=0, negative:ReturnType<typeof newNegative>|undefined;
  let failure=false,temporary=false,best=false, print:HTMLCanvasElement|undefined,meta:Exposure|undefined;
  let call="";
  const assistText=()=>dash.guided?text("Con reloj","Timed"):text("Sin reloj","No timer");
  const leave=()=>({...later(ctx),label:text("Paseo libre","Free roam")});
  const curtain=()=>text("Doble turno","Double shift");
  function pose() {
    releaseFilm();
    failure=false;temporary=false;part=0;best=false;
    dash=new Dash(dash.guided);
    start.time=1;
    runner.speed=0;runner.x=left.x;runner.z=left.z;
    g.selfPortrait=start;g.markRun=undefined;
    try {
      negative=newNegative(g);
      show("pose");
    } catch {failedPrint();}
  }
  function show(next:Beat) {
    beat=next;time=0;call="";
    draw();
  }
  let pointer=-1, fromX=0, fromScroll=0;
  function toggle(value:boolean) {
    pointer=-1;
    wide=value;
    mount.classList.toggle("is-wide",wide);
    zoom.setAttribute("aria-pressed",String(wide));
    zoom.textContent=wide?text("Vista completa","Full view"):text("Ver de cerca","Look closer");
    mat.setAttribute("aria-label",wide?text("Arrastra la foto o usa las flechas.","Drag the photo or use the arrow keys."):curtain());
    if (wide) mat.scrollLeft=0;
  }
  mat.setAttribute("role","group");
  // Pan the actual print. The surrounding game owns touch scrolling,
  // and a mouse shouldn't need to catch the narrow native scrollbar.
  mat.onpointerdown=e=>{
    if (!wide || g.paused || e.button!==0 || pointer!==-1) return;
    mat.setPointerCapture(e.pointerId);
    pointer=e.pointerId;
    fromX=e.clientX;fromScroll=mat.scrollLeft;
    e.stopPropagation();
  };
  mat.onpointermove=e=>{
    if (e.pointerId===pointer && !g.paused) mat.scrollLeft=fromScroll+fromX-e.clientX;
  };
  mat.onlostpointercapture=mat.onpointerup=mat.onpointercancel=e=>{
    if (e.pointerId===pointer) pointer=-1;
  };
  zoom.onclick=()=>{if(!g.paused)toggle(!wide);};
  function draw() {
    lang=g.lang;
    meter.hidden=beat!=="dash";
    mount.hidden=beat!=="print" || !print;
    const extra=assist(assistText());
    switch (beat) {
      case "hello":
        ui.draw({stage:"db-hello",tag:"Tere",caption:"Plaza de la República",
          text:breakfast?text("Guardé un lugar para quien trajo el desayuno y otro para quien tomó las fotos.",
            "I saved a spot for whoever brought breakfast. And one for whoever took the pictures."):
            text("Uno para quien nos juntó y otro para quien nos tomó las fotos.",
              "One spot for the person who got us all together. One for the photographer."),
          buttons:[go(text("¡Los dos soy yo!","That’s me twice!")),later(ctx)]});
        break;
      case "pose":
        ui.draw({stage:"db-pose",tag:"Tere",text:text("Ya sé, corazón. ¡Por eso te dije que trajeras tenis!",
            "I know, honey. Why do you think I told you to wear sneakers?"),
          note:dash.guided?text("Pasa por la cámara y posa al otro lado. Te esperamos.",
            "Grab the camera and pose at the other end. We’ll wait."):
            text("Toma la cámara y posa al otro lado en 6.4 s.","Grab the camera and pose at the far end in 6.4s."),
          buttons:[go(text("¡Correr!","Run!")),extra,later(ctx)]});
        ui.primary(text("¡Correr!","Run!"),part===2);
        break;
      case "dash":
        ui.draw({stage:"db-dash",tag:"Nico",buttons:[go(text("Tomar cámara","Grab camera")),
          ...dash.guided?[]:[extra],leave()]});
        call="";
        indicators();
        break;
      case "finish":
        ui.draw({stage:"db-finish",tag:dash.posed?"Nico":"Tere",
          text:dash.posed?text("¡Saliste dos veces!","You’re in it twice!"):text("Dame un lápiz. Yo lo arreglo.","Pass me a pencil. I’ll fix it."),
          buttons:[]});
        break;
      case "print": {
        toggle(false);
        const score=dash.guided?"":dash.elapsed.toFixed(2)+" s";
        const title=failure?curtain():dash.posed?"Nico":"Tere";
        const line=failure?text("Se veló la foto. Vamos de nuevo.","The shot didn’t take. Let’s try again."):
          dash.posed?text("Mi abuela dice que te debemos dos desayunos.","Grandma says we owe you two breakfasts."):
            text("¿Ves? Hasta te puse los tenis.","See? I even got your sneakers right.");
        ui.draw({stage:"db-print",tag:title,text:line,
          caption:!failure && dash.posed && score ? score+(best?text(" · Récord"," · Personal best"):""):undefined,
          note:temporary?text("Guarda la foto antes de salir.","Save your photo before leaving."):undefined,
          buttons:[...print?[go(text("Guardar desplegable","Save foldout"))]:[],
            {action:"back",key:"R",label:text("Otra toma","Retake"),strong:!print},leave()]});
        break;
      }
    }
  }
  function indicators() {
    const state=(dash.collected?"pose":"grab")+(dash.ready?"-now":"")+(dash.waiting?"-wait":"")+(dash.caught?"-caught":"");
    if (call!==state) {
      call=state;
      const grab=!dash.collected;
      ui.line(grab?dash.caught?text("¡Eso!","Got it!"):dash.ready?text("¡Aquí!","Right here!"):
        text("Te paso la cámara.","I’ll pass you the camera."):
        dash.ready || dash.lifted ? text("¡Sonríe!","Smile!"):text("¡A la otra cruz!","To the other X!"));
      ui.primary(grab?text("Tomar cámara","Grab camera"):text("Posar","Pose"),dash.ready);
      ui.root.dataset.cue=dash.ready?"now":"run";
      if (dash.ready) sound.message();
    }
    progress.style.transform="scaleX("+dash.progress.toFixed(3)+")";
    const reading=dash.guided?(dash.collected?"2 / 2":"1 / 2"):(sweepTime*(1-dash.progress)).toFixed(1)+" s";
    if (clock.textContent!==reading) clock.textContent=reading;
  }
  function releaseFilm() {
    negative?.dispose();negative=undefined;
    print?.remove();
    if (print) print.width=print.height=0;
    print=undefined;meta=undefined;
    mat.replaceChildren();
  }
  function failedPrint() {
    failure=true;
    releaseFilm();
    show("print");
  }
  function develop() {
    const result:Exposure={ponytail:avatar==="estudiante",orange:orangeJacket,
      seconds:Math.min(600,dash.elapsed),guided:dash.guided,second:dash.posed};
    meta=result;
    const image=print=annotated(negative!.canvas,{...result,lang:g.lang});
    image.setAttribute("role","img");
    image.setAttribute("aria-label",text("Dos retratos tuyos con Luz, Lola, Tere, Nico, Vera y Beto",
      "You twice, with Luz, Lola, Tere, Nico, Vera and Beto"));
    mat.replaceChildren(image);
    const jpeg=pocketPrint(image);
    const saved=keep(result,jpeg);
    best=saved && dash.posed && !dash.guided && (record===undefined || dash.elapsed<record);
    if (best) record=dash.elapsed;
    temporary=flushAlbums() || !jpeg;
    sound.prop("aplausos");
    negative!.dispose();negative=undefined;
    show("print");
  }
  function finish() {
    g.markRun=undefined;last.time=.59;g.selfPortrait=dash.posed?last:undefined;
    show("finish");
  }
  function act(key:Parameters<Scene["act"]>[0]) {
    if (g.paused || dead) return;
    if (key==="nudge" && (beat==="pose" || beat==="dash" && !dash.guided)) {
      dash.guided=!dash.guided;
      draw();
    } else if (key==="back" && beat==="print") pose();
    else if (key==="go") {
      if (beat==="hello") return pose();
      if (beat==="pose" && part===2) {
        host.clear();
        g.selfPortrait=undefined;
        runner.heading=face+Math.PI;
        g.markRun=runner;lane=-7;
        sound.click();
        show("dash");
      } else if (beat==="dash") {
        if (dash.press()) {
          if (!dash.collected) sound.prop("llave",1.22);
          indicators();
        }
      } else if (beat==="print" && meta && print) {
        const b=ui.root.querySelector<HTMLButtonElement>('button[data-mo="go"]');
        if (b && !b.disabled) void printAlbum(b,g.lang,meta,print);
      }
    }
  }
  draw();
  return {
    act,
    hotkey(code) {
      if (beat==="dash" && ["KeyW","KeyD","Space"].includes(code)) {act("go");return true;}
      if (beat==="print" && print && ["KeyZ","KeyA","KeyD"].includes(code)) {
        if (code==="KeyZ") toggle(!wide);
        else {
          if (!wide) toggle(true);
          mat.scrollLeft+=(code==="KeyD"?1:-1)*mat.clientWidth*.76;
        }
        return true;
      }
      return false;
    },
    update(dt) {
      if (g.lang!==lang) draw();
      time+=dt;
      const calm=reducedMotion();
      if (beat==="dash") {
        dash.step(dt);
        const mark=stride(dash.metres);
        lane=mark.u;
        runner.x=mark.x;runner.z=mark.z;runner.speed=dash.speed;
        runner.heading=mark.heading;
        if (dash.done) finish();
        else indicators();
      } else if (g.selfPortrait) g.selfPortrait.time+=dt;
      actors.update(dt,beat,time,calm);
      sweep.update(dt,beat,dash.progress,beat==="finish" || beat==="print" ? dash.posed?3:1:dash.gate,calm);
      camera(beat,time,calm,dash,lane);
    },
    afterRender() {
      if (dead || !negative) return;
      try {
        if (beat==="pose" && time>.28 && (part===0 || part===1)) {
          if (!negative.expose(part)) return;
          if (++part===2) ui.primary(text("¡Correr!","Run!"));
        } else if (beat==="finish" && time>.63 && part===2) {
          if (!negative.expose(2)) return;
          part++;sound.click();
        } else if (part===3 && time>1.24) develop();
      } catch {failedPrint();}
    },
    dispose(){
      if (dead) return;
      dead=true;releaseFilm();
      release();
      meter.remove();mount.remove();
      delete ui.root.dataset.cue;
    },
  };
}
