import { Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { clamp } from "../../drive/body";
import { el } from "../../ui/dom";
import { createGuest } from "../monday/actors";
import { coverImage, readResidency } from "../monday/save";
import { readBook, readPrint } from "../portfolio/book";
import { readPhoto } from "../save";
import { correct, stops, heights } from "./cues";
import { invitation } from "./info";
import { booking, blueTemporary, lastImage, playShow, reserveSeat, type Way } from "./save";
import { assist, drag, go, later, lens, move, ways, type Desk, type Scene } from "./scene";
import { createTheatre } from "./theatre";

type Phase="theatre"|"play"|"curtain"|"agent"|"cut"|"half"|"reserved";
const X=3178.2,Z=-1056.9;
function wallPhoto() {
  const {cover,wall}=readResidency();
  return wall==="luz"?readPhoto():wall==="cover"||!wall?coverImage(cover):readPrint(wall,readBook());
}

export function play(ctx:Desk):Scene {
  const {g,ui,text,begin,sound}=ctx,{camera}=g;
  const saved=booking();
  const stage=createTheatre(g,wallPhoto(),lastImage(saved.shot),saved.eye==="wink");
  const host=createGuest(g,"beba",ctx.host.prepareProp);
  const ground=g.collider.floor(X,Z,.26,true);
  stage.root.position.set(X,ground,Z);
  stage.root.rotation.y=-Math.PI/2;
  stage.root.updateMatrixWorld(true);
  g.scene.add(stage.root);
  const target=el("az-cue","i"),point=new Vector3();
  target.setAttribute("aria-hidden","true");
  ui.root.append(target);
  let branch:Way=saved.shot??"air";
  let phase:Phase=saved.paid&&!saved.reserved?"agent":"theatre";
  let beat=phase==="agent"?4:0;
  let x=stops[0],lift=0,tx=x,ty=0,age=0,fee=0;
  let lang="",tip="",finale=phase==="agent"?1:0,warm=0,repeat=saved.reserved;
  function status() {
    if (phase!=="play") return;
    const help=correct(branch,beat,tx,ty);
    const label=help??"ok";
    if (label===tip) return;
    tip=label;
    const how=help==="above"?text("Sube el pico ↑","Lift the beak ↑"):
      help==="below"?text("Baja el pico ↓","Lower the beak ↓"):
      help==="right"?text("A la derecha →","Move right →"):
      help==="left"?text("← A la izquierda","← Move left"):"";
    ui.status(how);
    target.classList.toggle("aligned",!help);
    const air=[text("Picar","Pick up"),text("Volar","Fly"),text("Pasar","Slip past"),text("Soltar","Drop")];
    const hand=[text("Cubrir","Cover"),text("Jalar","Pull"),text("Voltear","Invert"),text("Revelar","Reveal")];
    ui.primary((branch==="air"?air:hand)[beat],!help);
  }
  function draw() {
    lang=g.lang;
    const stage=phase,bird=branch==="air",title=bird?text("El tendedero","The clothesline"):text("Bajo la manga","Up the sleeve");
    target.hidden=stage!=="play";
    if (stage==="theatre") {
      ui.draw({stage,tag:text("Tercera llamada","Places, please"),caption:"Beba · Donceles",
        text:invitation("theatre",saved)[g.lang],
        choices:saved.reserved?ways(ctx,branch):[],
        buttons:[go(title),later(ctx)]});
    } else if (stage==="play") {
      const air=[
        text("Abre el pico sobre la carta.","Open the beak over the letter."),
        text("Vuela por arriba de la sábana.","Fly over the sheet."),
        text("¡Abajo de los calcetines!","Duck below the socks!"),
        text("Deja la carta en la ventana.","Drop the letter at the window.")];
      const hand=[
        text("Tapa la carta con la manga.","Cover the letter with the sleeve."),
        text("Cubre las dos manos y jala la pestaña.","Cover both hands and pull the tab."),
        text("Sigue la mano verde y voltea la manga.","Follow the green glove and turn the sleeve inside out."),
        text("Descubre la carta en la ventana.","Reveal the letter at the window.")];
      ui.draw({stage,tag:title+"   ·   "+(beat+1)+"/4",
        text:(bird?air:hand)[beat],
        caption:beat===0?text("Arrastra o usa las flechas","Drag or use the arrows"):"",
        choices:[assist(text("Colocar","Line up")),later(ctx)],
        buttons:[move(ctx,"left"),...bird?[move(ctx,"up")]:[],go(""),...bird?[move(ctx,"down")]:[],move(ctx,"right")]});
      tip=""; status();
    } else if (stage==="curtain") {
      ui.draw({stage,tag:title,text:text("Esa foto en la ventana… es la mía.","That print in the window… it’s mine."),buttons:[]});
    } else if (stage==="agent") {
      ui.draw({stage,tag:fee ? text("Función   +$","Show   +$")+fee:title,caption:"Beba",
        text:text("Tu primera función. ¿A quién le guardo lugar?","Your first show. Who gets a seat on the house?"),
        status:blueTemporary()?text("Guardado en esta sesión","Saved for this session"):"",
        buttons:[go(text("A mi representante","My agent")),later(ctx)]});
    } else if (stage==="cut" || stage==="half") {
      const cut=stage==="cut";
      ui.draw({stage,tag:text("Mamá","Mom"),
        text:cut?text("Ya vi tu tarjeta. ¿Y de cuánto es mi comisión?","I saw your card. So what’s my cut?"):
          text("Entonces sí guardaste mi mitad.","You saved my half after all."),
        buttons:[go(cut?text("Medio mazapán","Half a mazapán"):text("Apartarle una butaca","Save her a seat")),later(ctx)]});
    } else ui.draw({stage,tag:repeat ? text("¡Otra, otra!","Encore!") : text("Primera fila","Front row"),caption:"Beba · Donceles",
      text:repeat ? booking().encore ? text("Ya te sabes las dos. Tu mamá dice que le guardes el programa.",
        "You know both tricks now. Your mom wants you to save her a program.") :
        text("A tu mamá le encantó. ¿Le mandamos el otro truco?","Your mom loved it. Should we send her the other trick?") :
        text("Le hice una a escala. Te la dejé en el escritorio.","I made her one to scale. It’s on your desk."),
      status:blueTemporary()?text("Guardado en esta sesión","Saved for this session"):"",
      buttons:[go(text("Ver mi cuarto","See my room")),
        {action:"extra",key:"R",label:text("Otra función","Encore")},
        {action:"close",key:"Q",label:text("Paseo libre","Free roam")}]});
  }
  function set(next:Phase) { phase=next; age=0; draw(); }
  function actReady() {
    if (correct(branch,beat,tx,ty)) return;
    // Pin the mechanism as the baton changes. Idle or wandering never
    // advances the show. The audience can wait as long as the player needs.
    x=tx=stops[beat]; lift=ty=branch==="air" ? heights[beat]:0;
    beat++; age=0;
    sound.prop("tablas",beat%2?1.36:.91);
    if (beat===4) set("curtain"); else draw();
  }
  function steer(dx:number,dy:number) {
    if (phase!=="play") return;
    tx=clamp(tx+dx,-.94,stops[beat]+.09);
    if (branch==="air") ty=clamp(ty+dy,-.95,.91);
    status();
  }
  const off=drag(ctx,(dx,dy)=>steer(3.3*dx,7*dy));
  draw();
  return {
    act(key,value) {
      if (phase==="theatre") {
        if (key==="way" && saved.reserved && (value==="air" || value==="hand")) {
          branch=value; draw();
        } else if (key==="go") set("play");
      } else if (phase==="play") {
        if (key==="go") actReady();
        else if (key==="nudge") {
          tx=stops[beat]; ty=branch==="air"?heights[beat]:0; status();
        } else if (key==="left" || key==="right") steer(key==="left"?-.2:.2,0);
        else if (key==="up" || key==="down") steer(0,key==="up"?.28:-.28);
      } else if (phase==="agent" && key==="go") { sound.message(); set("cut"); }
      else if (phase==="cut" && key==="go") set("half");
      else if (phase==="half" && key==="go") {
        reserveSeat();
        set("reserved");
      } else if (phase==="reserved") {
        if (key==="go") begin("home",true);
        if (key==="extra") {
          repeat=true;
          branch=branch==="air"?"hand":"air";
          beat=finale=fee=lift=ty=0; x=tx=stops[0];
          set("play");
        }
      }
    },
    update(dt) {
      age+=dt;
      if (lang!==g.lang) draw();
      const calm=reducedMotion(),speed=calm?1:1-Math.exp(-15*dt);
      x+=(tx-x)*speed; lift+=(ty-lift)*speed;
      if (phase==="curtain") {
        finale=calm?1:clamp((age-.46)/1.42,0,1);
        if (age>(calm?.58:2.4)) {
          fee=playShow(branch);
          sound.prop("aplausos");
          set(booking().reserved?"reserved":"agent");
        }
      }
      stage.update(dt,branch,x,lift,beat,finale);
      const intro=phase==="theatre";
      const eye=intro?1:0;
      warm=calm||intro?eye:warm+(eye-warm)*(1-Math.exp(-6.7*dt));
      if (!intro && warm<.002) warm=0;
      const left=warm*.37,offset=2.75+warm*.62;
      camera.position.set(X-offset,ground+1.39,Z-left);
      camera.lookAt(X-.09,ground+1.33-.065*warm,Z-left);
      const half=innerHeight<540?1.16:1.01;
      const view=(1.094+.47*warm)/camera.aspect;
      lens(g,360/Math.PI*Math.atan(Math.max(half,view)/(offset-.245)));
      host.update(dt,X-.28,g.collider.floor(X-.28,Z-1.265,.25,true),Z-1.265,-1.27,intro?"wave":"idle");
      if (phase==="play") {
        point.set(stops[beat]*.69,1.33+(branch==="air"?heights[beat]*.31:0),.12)
          .applyMatrix4(stage.root.matrixWorld).project(camera);
        target.style.left=((1+point.x)*50).toFixed(2)+"%";
        target.style.top=((1-point.y)*50).toFixed(2)+"%";
      }
    },
    dispose() { off(); host.dispose(); stage.dispose(); target.remove(); },
  };
}
