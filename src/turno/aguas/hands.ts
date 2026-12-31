import { reducedMotion } from "../../core/camera/boom";
import { el } from "../../ui/dom";
import { assist, drag, go, move, trip, type Desk, type Scene } from "../azul/scene";
import type { Choice } from "../monday/panel";
import { refreshMarket } from "./after";
import { createBooks } from "./books";
import { createHelpers } from "./helpers";
import { aguasGoal, aguasNames } from "./info";
import { pull, type Ask } from "./pull";
import { downpour } from "./rain";
import { ease, type Mode } from "./reach";
import { available, personalBest, savedCrate, shelter, suspended, type Crate } from "./save";
import { lookAt, reserve } from "./scene";
import { atStreet, spots, street, tarp } from "./site";
import { createTarps } from "./tarp";

type Stage="hello"|"pull"|"lock"|"walk"|"choice"|"slide"|"bye";
export function help(ctx:Desk):Scene {
  const {g,ui,sound,host,text,begin}=ctx;
  const books=createBooks(g), fabric=createTarps(g), hands=createHelpers(g,host.prepareProp);
  const unblock=reserve(ctx,atStreet(0,spots[1]),12);
  const camera=lookAt(ctx,street), calm=reducedMotion();
  let saved=savedCrate(), rain=downpour(g);
  const name=el("","strong"), instruction=el("","span"), track=el("","i");
  const meter=el("aw-message","div",name,instruction,track);
  meter.setAttribute("aria-live","polite");
  ui.root.append(meter);
  const leave:Choice={action:"close",key:"Q",label:""};
  let stage:Stage="hello", index=0, age=0, total=0, water=false;
  let choice:Crate=saved??"blue", clean=0, slider=0, assisted=false, auto=false;
  let reel=pull(0), lang="", last="", dead=false, oldWait=false;
  let arrows:HTMLButtonElement[]=[];
  function guidance() {
    const s=reel.state;
    const id=[s.ask,s.guided,s.paused,index].join();
    track.style.transform="scaleX("+s.run.toFixed(3)+")";
    if (last===id) return;
    last=id;
    const clue:Record<Ask,string>={
      left:text("←  A la izquierda","←  Pull left"),right:text("A la derecha  →","Pull right  →"),
      up:text("↑  Levanta la lona","↑  Raise the tarp"),down:text("↓  Bájala","↓  Bring it down"),
      hold:text("Así mero","Hold it there"),hook:text("¡Al gancho!","Hook it!"),
    };
    name.textContent=clue[s.ask];
    instruction.textContent=s.paused?(s.obstacle?
      index===1?text("Libros altos","Tall stack"):text("Por debajo del toldo","Under the awning"):
      text("Alinea el ojal","Line up the eyelet")):
      s.guided?text("Memo guía","Memo’s lead"):s.obstacle?
        index===1?text("Pasa por arriba","Go over the books"):text("Por debajo","Duck under"):
        text("Empareja las esquinas","Line up the corners");
    meter.classList.toggle("aw-snag",s.paused);
    meter.dataset.ask=s.ask;
    for (const node of arrows) {
      node.disabled=s.guided;
      node.classList.toggle("aw-target",s.ask===node.dataset.mo);
    }
  }
  function draw() {
    lang=g.lang; last="";
    leave.label=text("Salir","Leave");
    const tag=aguasNames.books[g.lang];
    meter.hidden=stage!=="pull";
    if (stage==="hello") {
      ui.draw({stage,tag,caption:"Álvaro Obregón · Roma Norte",
        text:saved?text("Memo · La caja ya está seca. ¿Cuántas lonas nos salen sin atorarnos?",
          "Memo · The crate’s dry. How many tarps can we get across without a snag?"):
          text("Memo · ¡Ya se viene el agua! Agarra la otra esquina. Yo voy de este lado.",
            "Memo · It’s about to pour! Grab the other corner. I’ve got this side."),
        note:text("Arrastra la lona o usa las flechas.","Drag the tarp or use the arrows."),
        status:saved?text("Récord  ·  ","Best  ·  ")+personalBest()+"/3":"",
        buttons:[go(text("Agarrar","Grab it")),assist(text("Con ayuda","Guided")),leave]});
    } else if (stage==="pull") {
      const easy=reel.state.guided;
      ui.draw({stage,tag:text("Mesa 0","Table 0")+(index+1)+"  /  03",
        caption:index===0?text("Que no te gane el aire","Watch the wind"):
          index===1?text("Las enciclopedias","Encyclopedias"):text("El toldo bajo","Low awning"),
        choices:[move(ctx,"left"),move(ctx,"up"),move(ctx,"down"),move(ctx,"right")],
        buttons:[assist(easy?text("Yo jalo","Let me pull"):text("Ayuda","Guide me")),leave]});
      arrows=Array.from(ui.root.querySelectorAll<HTMLButtonElement>(".mo-choices button"));
      guidance();
    } else if (stage==="lock" || stage==="walk") {
      ui.draw({stage,tag:reel.state.clean?text("¡A la primera!","First try!"):text("¡Ya quedó!","Got it!"),
        caption:(index+1)+" / 3  ·  "+text("Mesas a salvo","Tables covered"),buttons:[leave]});
    } else if (stage==="choice" || stage==="slide") {
      const extra:Choice[]=[
        {action:"way",value:"blue",key:"A",selected:choice==="blue",label:text("Libros firmados","Signed books")},
        {action:"way",value:"gold",key:"D",selected:choice==="gold",label:text("Historietas","Kids’ comics")},
      ];
      ui.draw({stage,tag:text("Una caja cabe","Room for one crate"),caption:"Memo",
        text:choice==="blue"?text("Con los libros pago el techo. Pero en la otra caja están los únicos dibujos de los niños.",
          "The signed books will pay for a roof. The kids’ drawings in the other crate are one of a kind."):
          text("Son los originales de los niños para el domingo. Si salvamos éstos, toca parchar el techo.",
            "The kids drew these for Sunday’s reading. If we save them, we’ll have to patch the roof again."),
        note:saved?text("En el ensayo no cambia tu primera elección.","Practice keeps your first choice."):
          text("¿Cuál metemos al puesto?","Which one goes inside?"),
        choices:stage==="slide"?[]:extra,
        buttons:stage==="slide"?[leave]:[go(text("Poner a salvo","Roll to safety")),leave]});
    } else {
      const sunday=available("sunday");
      ui.draw({stage,tag:text("Sin atorones  ·  ","Clean pulls  ·  ")+clean+"/3",
        caption:assisted?text("En equipo con Memo","Teamwork with Memo"):tag,
        text:saved?text("Le agarramos el modo. ¿Una vuelta por el barrio?","We’ve got the hang of it now. Walk around the block?"):
          choice==="blue"?text("Memo · Ya salió para el techo. Me ayudas el domingo a volver a dibujar los cuentos, ¿va?",
            "Memo · That’ll pay for the roof. Come help us redraw the stories on Sunday?"):
          text("Memo · Esos héroes merecen otra aventura. El techo aguanta otro parche.",
            "Memo · Those heroes deserve another adventure. The roof can take another patch."),
        status:suspended()?text("Guardado en esta sesión","Saved for this session"):"",
        note:sunday?undefined:text("Hazle su foto a Vera para saber qué pasó.","Take Vera’s portrait to find out what happened."),
        buttons:sunday?[go(aguasGoal.sunday[g.lang]),trip(ctx),leave]:
          [go(text("Volver a la calle","Back to the street")),{action:"back",key:"R",label:text("Repetir","Again")}]});
    }
  }
  function show(next:Stage) {
    stage=next;age=0;draw();
  }
  function start() {
    reel=pull(index,auto); oldWait=false;
    assisted||=auto;
    rain.one("flap");
    show("pull");
  }
  const gesture=drag(ctx,(dx,dy)=>{
    if (stage==="pull") reel.shift(dx*1.85,dy*1.98);
    else if (stage==="choice" && Math.abs(dx)>.013) {
      const item=dx>0?"gold":"blue";
      if (item!==choice) {choice=item;draw();}
    }
  });
  function advance(dt:number) {
    if (stage==="pull") {
      const s=reel.state;
      reel.tick(dt);
      if (oldWait!==s.paused && s.paused) rain.one("tug");
      oldWait=s.paused;
      if (!water && index===1 && s.run>.15) { rain.start();water=true; }
      if (!s.hooked) return guidance();
      if (s.clean) clean++;
      sound.prop("llave",1.12+index*.07);
      rain.one("catch");show("lock");
    } else if (stage==="lock" && age>.73) show("walk");
    else if (stage==="walk" && age>1.18) {
      if (index===2) show("choice");
      else { index++;start(); }
    } else if (stage==="slide") {
      slider=ease(age/.89);
      if (age>1.11) {
        if (shelter(choice,clean)) refreshMarket(g);
        sound.message();show("bye");
      }
    }
  }
  function act(key:Parameters<Scene["act"]>[0],value?:string) {
    if (dead || g.paused) return;
    if (stage==="hello" && (key==="go" || key==="nudge")) {
      index=clean=slider=0; assisted=auto=key==="nudge";start();
    } else if (stage==="pull") {
      if (key==="nudge") {reel.assist();assisted||=reel.state.guided;auto=reel.state.guided;draw();}
      else if (key==="left" || key==="right") reel.shift(key==="left"?-.09:.09,0);
      else if (key==="up" || key==="down") reel.shift(0,key==="up"?.145:-.145);
    } else if (stage==="choice") {
      if (key==="go") { rain.one("slide");show("slide"); }
      else if (key==="way" && (value==="blue"||value==="gold")) {choice=value;draw();}
    } else if (stage==="bye") {
      if (key==="back") {
        saved=savedCrate();
        choice=saved??"blue";
        index=clean=slider=total=0;
        reel=pull(0);
        rain.dispose(); rain=downpour(g);
        water=false; show("hello");
      }
      else if (key==="go" || key==="extra") {
        if (available("sunday")) begin("sunday",key==="go");else ctx.end();
      }
    }
  }
  draw();
  return {
    act,
    update(dt) {
      if (dead || g.paused) return;
      if (lang!==g.lang) draw();
      age+=dt;total+=dt;
      advance(dt);rain.update();
      const s=reel.state, a=g.camera.aspect;
      const mode:Mode=stage==="choice" || stage==="slide"?"choose":stage;
      const over=mode==="walk" || mode==="choose" || mode==="bye";
      const t=mode==="walk"?ease(age/1.18):mode==="hello"?0:s.run;
      const shift=mode==="pull"?s.sway:0, y=mode==="pull"?s.level:tarp.height;
      const at=mode==="hello"?0:index;
      books.update(dt,true,choice,slider);
      hands.update(dt,at,t,shift,y,mode);
      fabric.update(dt,mode==="hello"?-1:over?index+1:index,over?0:t,shift,y,s.gust);
      const fov=(min:number,ratio:number)=>Math.max(min,360/Math.PI*Math.atan(ratio/a));
      if (mode==="hello") camera(0,1.93,3.85,0,1.10,.82,fov(42,.574));
      else if (mode==="choose" || mode==="bye") camera(0,1.63,17.95,0,.85,14.71,fov(42,.57));
      else {
        const offset=mode==="walk"?1.24*t:0;
        const z=spots[index]+tarp.reach*(mode==="walk"?1:2*t-1)+offset;
        const lean=calm?0:Math.sin(total*1.27)*.058;
        camera(lean,3.20,z-3.41,0,.75,z+1.19,fov(51,.45));
      }
    },
    dispose() {
      dead=true;gesture();meter.remove();
      hands.dispose();books.dispose();fabric.dispose();rain.dispose();unblock();
    },
  };
}
