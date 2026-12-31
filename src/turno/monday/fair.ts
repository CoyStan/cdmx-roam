import { Vector3 } from "three";
import type { Game } from "../../core/types";
import type { PortfolioHost } from "../portfolio/bridge";
import { createGuidance } from "../guidance";
import type { createShiftSound } from "../sound";
import { metres } from "../hud";
import { clamp } from "../../drive/body";
import { hangShow, readResidency, temporaryResidency } from "./save";
import type { Action, createMondayPanel } from "./panel";
import { createGuest } from "./actors";
import { along, finish, path, walkMark } from "./path";
import { createDisplay } from "./stand";

const heading = -.665, cx = 534.22, cz = 8653.49;
const s = Math.sin(heading), c = Math.cos(heading);
const X = (x:number,z:number) => cx+c*x+s*z;
const Z = (x:number,z:number) => cz-s*x+c*z;
const left = new Vector3(), right = new Vector3();

export function createFair(g:Game,host:PortfolioHost,ui:ReturnType<typeof createMondayPanel>,
  sound:ReturnType<typeof createShiftSound>,mask:(x?:number,z?:number)=>void,next:()=>void,leave:()=>void) {
  const who = createGuest(g,"ines",host.prepareProp), paint = createGuidance(g);
  const target = {x:0,z:0,heading:0};
  const {camera} = g;
  const initial = camera.fov;
  const text = (es:string,en:string)=>g.lang === "es" ? es : en;
  const pose = {x:430.62,z:8564.47,heading:-.42};
  const crossing = Array.from({length:8},()=>({x:0,z:0,heading:0}));
  const show = readResidency();
  let display: ReturnType<typeof createDisplay> | undefined;
  let age = 0, beat = 0, at = 0, leg = 0, base = 0;
  let step:"meet"|"walk"|"pin"|"invite" = "meet", locale = "", selected = -1;
  let ready = false;
  const lens = (fov:number,h:number) => {
    const value = Math.min(96,Math.max(fov,2*Math.atan(h / camera.aspect)*180/Math.PI));
    if (camera.fov !== value) { camera.fov = value; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  };
  const frame = () => {
    if (display) return;
    base = g.collider.floor(cx,cz,.2,true);
    display = createDisplay(g,cx,base,cz,heading);
    left.set(X(-.39,.02),base+1.65,Z(-.39,.02));
    right.set(X(.39,.02),base+1.65,Z(.39,.02));
  };
  function draw() {
    locale = g.lang;
    if (step === "meet") ui.draw({stage:step,tag:text("Échame la mano","Give me a hand"),caption:"Inés · Jardín Centenario",
      text:show.cover === 1 ?
        text("¡Mira, los de la portada! Vamos al quiosco. Yo llevo las pinzas.",
          "Look, our cover stars! Let’s head to the bandstand. I’ve got the clothespins.") :
        text("¿Viste los coyotes? También los pinté. Vamos al quiosco, yo llevo las pinzas.",
          "See the coyotes? I painted those, too. I’ve got the clips. Let’s find the bandstand."),
      buttons:[{action:"go",key:"E",label:text("Vamos","Let’s go"),strong:true},
        {action:"close",key:"Q",label:text("Después","Later")}]});
    if (step === "walk") ui.draw({stage:step,tag:text("Al quiosco","To the bandstand"),caption:"Coyoacán · Plaza Hidalgo",walking:true,
      text:leg === 1 ? text("Inés · Antes cargaba todo sola. Apenas me cabían dos fotos.",
        "Inés · I used to carry it all myself. I could barely fit two prints.") :
        leg === 2 ? text("Inés · ¿Ves el quiosco de hierro? Ahí nos dieron un lugar.",
          "Inés · See the iron bandstand? They gave us a spot there.") :
        text("Camina con Inés por el jardín.","Walk with Inés through the garden."),
      buttons:ready ? [{action:"go",key:"E",strong:true,label:text("Montar la muestra","Set up the show")}] : []});
    if (step === "pin") ui.draw({stage:step,tag:text("La pinza azul","The blue clip"),caption:"Inés · Plaza Hidalgo",
      text:text("¿Ves la esquina que se levanta? Ahí va la azul.","See the loose corner? That’s where the blue clip goes."),
      buttons:[{action:"pin",value:"0",key:"A",label:text("Izquierda","Left")},
        {action:"pin",value:"1",key:"D",label:text("Derecha","Right")}]});
    if (step === "invite") ui.draw({stage:step,tag:text("Tu primera muestra","Your first show"),caption:"Foto Roma · Orizaba",
      text:text("Inés nos mandó la portada. ¿Haces las de los próximos cuatro lunes? El cuarto de arriba va incluido.",
        "Inés sent your cover. Can you shoot the next four Mondays? The room upstairs comes with the job."),
      status:temporaryResidency() ? text("Guardado en esta sesión","Saved for this session") :
        text("Inés · ¿Y tu nombre? Pásame el plumón.","Inés · Where’s your name? Pass me the marker."),
      buttons:[{action:"next",key:"E",strong:true,label:text("Ir por la llave","Get the key")},
        {action:"close",key:"Q",label:text("Quedarme aquí","Stay here")}]});
  }
  function act(key: Action,value?:string) {
    if (key === "close") return leave();
    if (step === "meet" && key === "go") {
      mask(); host.clear();
      camera.fov = initial; camera.updateProjectionMatrix();
      step = "walk"; draw();
    } else if (step === "walk" && ready && key === "go") {
      g.crossing=undefined;
      frame();
      paint.hide(); mask(cx,cz); host.clear();
      step = "pin"; draw();
    } else if (step === "pin" && key === "pin") {
      const index = Number(value);
      if (index !== 1) {
        selected = 0;
        ui.fixedClip();
        ui.status(text("Esa ya quedó. Prueba del otro lado.","That one’s fixed. Try the other side."));
        return;
      }
      hangShow();
      step = "invite";
      sound.prop("prensa",1.6);
      draw();
    } else if (step === "invite" && key === "next") next();
  }
  function updateWalk(dt:number) {
    const {focus} = g;
    const progress = along(focus), gap = Math.hypot(finish.x-focus.x,finish.z-focus.z);
    const near = gap < 7.4;
    const phase = progress < 34 ? 0 : progress < 103 ? 1 : 2;
    if (leg !== phase || ready !== near) { leg = phase; ready = near; draw(); }
    // Only advance when the player does. A sprint or a shortcut lets Inés
    // catch up at a jog. A detour never resets either person's progress.
    const ahead = clamp(progress+2.9+g.speed*.08,0,path.distanceM);
    // The player can run at 7.2 m/s. Preserve the lead on long straight
    // stretches and ease back to the walker when they double back.
    at += clamp(ahead-at,-dt*5.6,dt*Math.min(8.65,Math.max(2.25,g.speed+1.45)));
    // Let vehicles see the pair approaching the curb. Sample the next
    // second of their crossing before the lead walker steps into a lane.
    const speed = Math.max(0,Math.min(g.speed,7.2));
    walkMark(progress,0,target);
    if (Math.hypot(focus.x-target.x,focus.z-target.z)<6) {
      for (let i=0;i<crossing.length;i++) walkMark(progress+(at-progress+speed*1.05)*i/(crossing.length-1),.38,crossing[i]);
      g.crossing=crossing;
    } else g.crossing=undefined;
    walkMark(at,.88,target);
    const dx = target.x-pose.x, dz = target.z-pose.z, d = Math.hypot(dx,dz);
    const f = Math.min(1-Math.exp(-10*dt),dt*Math.min(8.8,Math.max(2.8,g.speed+2.2))/Math.max(d,1e-4));
    pose.x += dx*f; pose.z += dz*f;
    const sideX=pose.x-focus.x, sideZ=pose.z-focus.z, radius=Math.hypot(sideX,sideZ);
    if (radius<.8 && radius>.001) {
      pose.x += sideX*(.8-radius)/radius;
      pose.z += sideZ*(.8-radius)/radius;
    }
    const desired = d > .12 || g.speed>.15 ? Math.atan2(dx,dz) : Math.atan2(focus.x-pose.x,focus.z-pose.z);
    pose.heading += Math.atan2(Math.sin(desired-pose.heading),Math.cos(desired-pose.heading))*(1-Math.exp(-9*dt));
    who.update(dt,pose.x,g.collider.floor(pose.x,pose.z,.25,true),pose.z,pose.heading,"carry",d*f/Math.max(.001,dt));
    if (gap<92) frame();
    if (near) { paint.hide(); return; }
    walkMark(progress+10,0,target);
    paint.update(progress,20,true,undefined,path);
    ui.follow(target.x,g.collider.floor(target.x,target.z,.2,true)+.74,target.z,metres(Math.max(gap,path.distanceM-progress)));
    const hint = Math.hypot(target.x-focus.x,target.z-focus.z);
    if (hint>17) ui.hint(text("Regresa al camino de las flechas","Head back to the marked path"));
    else ui.hint("");
  }
  mask(pose.x,pose.z); draw();
  return {
    act, walking:()=>step === "walk",
    update(dt:number) {
      if (locale!==g.lang) draw();
      age += dt;
      if (step==="meet") {
        const y = g.collider.floor(pose.x,pose.z,.2,true);
        who.update(dt,pose.x,y,pose.z,pose.heading,age<1.9?"wave":"idle");
        camera.position.set(429.8,y+1.44,8566.84);
        camera.lookAt(430.19,y+(camera.aspect>1.1 ? 1.64:1.36),pose.z);
        lens(58,.4);
      } else if (step==="walk") updateWalk(dt);
      else {
        const x = X(-1.36,.14), z = Z(-1.36,.14);
        who.update(dt,x,g.collider.floor(x,z,.22,true),z,heading+.55,step==="pin"?"pin":"wave");
        camera.position.set(X(-.35,2.9),base+1.46,Z(-.35,2.9));
        camera.lookAt(X(-.25,0),base+1.19,Z(-.25,0));
        lens(42,.52);
        if (step === "pin") ui.pinTargets(left,right,selected);
      }
      if (display) {
        if (step === "invite") beat += dt;
        display.update(dt,beat > 0);
      }
    },
    dispose() {
      if (g.crossing===crossing) g.crossing=undefined;
      paint.dispose(); who.dispose(); display?.dispose(); mask();
      camera.fov = initial; camera.updateProjectionMatrix();
    },
  };
}
