import { CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { clamp } from "../../drive/body";
import { createGuest } from "../monday/actors";
import { makeCardCanvas } from "./press-card";
import { createPress } from "./press";
import { booking, printEye, type Eye } from "./save";
import { assist, drag, go, later, lens, move, type Desk, type Scene } from "./scene";

// A tiny print between Chelo's fingers. The angular offset keeps its
// lower edge in her thumb as she raises the proof.
function proof(eye:Eye) {
  const paper=makeCardCanvas(eye==="wink"), texture=new CanvasTexture(paper);
  texture.colorSpace=SRGBColorSpace;
  texture.anisotropy=2;
  const card=new Mesh(new PlaneGeometry(.174,.096).translate(.041,.04,0),
    new MeshBasicMaterial({map:texture,side:DoubleSide,toneMapped:false}));
  card.name="Chelo · Cortesía de la casa";
  return {
    card,
    dispose() {
      card.removeFromParent(); card.material.dispose(); card.geometry.dispose();
      texture.dispose(); paper.width=paper.height=0;
    },
  };
}

export function twoInks(ctx:Desk):Scene {
  const {g,ui,text,sound,begin}=ctx, {camera}=g;
  const owned=booking().eye;
  let press:ReturnType<typeof createPress>|undefined;
  let print:ReturnType<typeof proof>|undefined;
  let chelo:ReturnType<typeof createGuest>|undefined=createGuest(g,"chelo",ctx.host.prepareProp);
  let phase:"chelo"|"ink"|"pull"|"inked"|"promise"="chelo";
  let registration=-.36,pull=0,age=0,locale="";
  const mark=():Eye=>Math.abs(registration)<.075?"open":"wink";
  function slide(n:number) {
    registration=clamp(n,-.4,.4);
    const current=mark()==="open";
    ui.status(current ? text("Las dos marcas coinciden.","Both marks line up.") :
      registration<0 ? text("Tinta a la izquierda del ojo","Ink left of the eye") : text("Tinta a la derecha del ojo","Ink right of the eye"));
  }
  function draw() {
    const stage=phase;
    locale=g.lang;
    const tag=text("El ojo chueco","The crooked eye");
    if (stage==="chelo") ui.draw({stage,tag,caption:"Chelo · Portal de los Evangelistas",
      text:text("¡El ojito chueco! Te imprimí cien. Me repartiste como cuarenta.",
        "The crooked little eye! I printed a hundred. You handed me about forty."),
      buttons:[go(text("Hacer otra tirada","Print a new batch")),later(ctx)]});
    if (stage==="ink") {
      ui.draw({stage,tag:text("Dos tintas","Two inks"),caption:"Chelo",
        text:text("Mueve el naranja con las flechas o arrastra. Puedes dejar el ojo chueco.",
          "Drag the orange ink or use the arrows. You can keep the wink."),
        buttons:[move(ctx,"left"),go(text("Bajar la palanca","Pull the lever")),move(ctx,"right")],
        choices:[assist(text("Centrar el ojo","Center the eye")),later(ctx)]});
      slide(registration);
    }
    if (stage==="pull") ui.draw({stage,tag:text("La segunda tinta","The second color"),buttons:[]});
    if (stage==="inked") {
      ui.draw({stage,tag,caption:"Chelo",
        text:mark()==="open" ? text("¡Ya abrió el ojo!","That woke it up!") : text("Ésa me está echando el ojo.","That one’s checking me out."),
        status:owned && mark()!==owned ? text("El original sigue en tu portafolio.","Your original stays in the portfolio.") : "",
        buttons:[go(owned && mark()!==owned ? text("Conservar original","Keep original") : text("Queda así","Keep this one")),
          {action:"back",key:"R",label:text("Otra prueba","Try again")},later(ctx)]});
    }
    if (stage==="promise") ui.draw({stage,tag:text("¿Y el mazapán?","And the candy?"),caption:"Chelo",
      text:text("Yo te lo di. Dijiste que a la señora de la fuente ya le pesaba la carta. Se la ibas a quitar sin mojarte.",
        "I paid you. You said the lady at the fountain was tired of holding the letter. You’d take it from her without getting wet."),
      buttons:[go(text("Rodear la fuente","Walk around the fountain")),
        {action:"extra",key:"B",label:text("Ir directo","Go straight there")},later(ctx)]});
  }
  function show(stage:typeof phase) { phase=stage; age=0; draw(); }
  const off=drag(ctx,dx=>{
    if (phase==="ink") slide(registration+dx*2.6);
  });
  draw();
  return {
    act(key) {
      if (phase==="chelo" && key==="go") {
        chelo?.dispose(); chelo=undefined;
        press=createPress(g);
        show("ink");
      } else if (phase==="ink") {
        if (key==="left" || key==="right") slide(registration+(key==="left"?-.09:.09));
        if (key==="nudge") slide(0);
        if (key==="go") show("pull");
      } else if (phase==="inked") {
        if (key==="back") { pull=0; show("ink"); }
        if (key==="go") {
          printEye(mark());
          sound.prop("paquete",1.7);
          press?.dispose(); press=undefined;
          chelo=createGuest(g,"chelo",ctx.host.prepareProp);
          print=proof(booking().eye??mark());
          g.scene.add(print.card);
          show("promise");
        }
      } else if (phase==="promise" && (key==="go" || key==="extra")) {
        begin("last",key==="extra");
      }
    },
    update(dt) {
      age+=dt;
      if (locale!==g.lang) draw();
      if (phase==="pull") {
        const next=reducedMotion()?1:Math.min(1,age/1.37);
        if (pull<.43 && next>=.43) sound.prop("prensa",.88);
        pull=next;
        if (next===1) show("inked");
      }
      press?.update(dt,registration,pull);
      if (chelo) {
        const x=3529.58,z=-1142.11,y=g.collider.floor(x,z,.2,true);
        const close=!!print,portrait=camera.aspect<1;
        const distance=close ? 1.34 : portrait?2.42:2.9;
        camera.position.set(x+.939*distance,y+1.47,z-.344*distance);
        camera.lookAt(x,y+(close?1.22:portrait?1.37:1.72),z+(close?-.08:portrait?.05:.42));
        lens(g,Math.min(86,Math.max(close?48:46,360/Math.PI*Math.atan((close?.35:.33)/camera.aspect))));
        chelo.update(dt,x,y,z,1.84,close?"offer":age<1.8?"wave":"idle");
        if (print) {
          print.card.visible=chelo.ready();
          print.card.position.copy(chelo.hand);
          print.card.rotation.set(-.41,1.82,.13,"YXZ");
        }
      }
    },
    dispose() { off(); press?.dispose(); print?.dispose(); chelo?.dispose(); },
  };
}
