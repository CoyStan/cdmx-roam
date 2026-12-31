import { Plane, Raycaster, Vector2, Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { assist, go, later, move, trip, type Desk, type Scene } from "../azul/scene";
import { createMom } from "../visita/mom";
import { mercadoFrame } from "./comonfort";
import { createLoupe } from "./loupe";
import { archive, centre, centred, which } from "./roll";
import { markRoll, pieTemporary } from "./save";
import { matinee, shot } from "./scene";

export { loadRoll } from "./roll";
type Stage="stall"|"sky"|"pair"|"maru"|"forito";
export function search(ctx:Desk,sheet:HTMLCanvasElement):Scene {
  const {g,host,ui,sound,text,begin}=ctx;
  const camera=shot(ctx,mercadoFrame), restore=matinee(ctx), mom=createMom(g,host.prepareProp);
  const light=createLoupe(g,mercadoFrame,sheet);
  const calm=reducedMotion(), canvas=g.renderer.domElement;
  let stage:Stage="stall", lang="", age=0, last="", lift=0, dead=false;
  let {u,v}=centre(0);
  const table=()=>stage==="sky" || stage==="pair", target=()=>stage==="sky"?2:3;
  const correct=()=>centred(u,v,target());
  function status() {
    if (!table()) return;
    const index=which(u,v), hit=correct();
    const id=index+"-"+hit;
    if (last===id) return;
    if (last && hit) sound.prop("llave",1.31);
    last=id;
    const feedback=[text("Una nube","A cloud"),text("La azotea","The roof"),text("Un globo","A balloon"),
      text("En la pista","On the dance floor"),text("Una falda","A skirt"),text("Las manos","Two hands")];
    ui.status((10+index)+"   ·   "+(hit?"✓  ":"")+(hit && stage==="sky"?text("¡Un corazón!","A heart!"):feedback[index]));
    ui.primary(stage==="sky"?text("Marcar","Mark it"):text("Revelar","Develop"),hit);
  }
  function draw() {
    lang=g.lang; last="";
    const tag=text("Mamá","Mom"), leave=later(ctx);
    if (stage==="stall") ui.draw({stage,tag:"Chelo · Segunda Toma",caption:"La Lagunilla",
      text:text("Vendieron las cajas de la revista. A ver, Maru, ¿no es tuya la foto que salió sin firma?",
        "The magazine sold off its archives. Maru, isn’t that your picture? The one they ran without a credit?"),
      buttons:[go(text("Encender la mesa","Switch on light table")),leave]});
    else if (table()) {
      ui.draw({stage,tag,caption:stage==="sky"?text("01  /  El globo","01  /  The balloon"):text("02  /  La siguiente","02  /  Next frame"),
        text:stage==="sky"?text("Tomaste doce del cielo. En la última se te fue un globo de corazón. Búscalo con la lupa.",
          "You took twelve of the sky. A heart balloon got away in the last one. Move the lens to find it."):
          text("Ahí me prestaste tu camarita. ¿Ves a la pareja bailando justo en la que sigue?",
            "That’s when you lent me your little camera. See the couple dancing in the very next frame?"),
        choices:[move(ctx,"left"),move(ctx,"up"),move(ctx,"down"),move(ctx,"right")],
        buttons:[go(""),assist(text("Pista","Hint")),leave]});
      status();
    } else if (stage==="maru") ui.draw({stage,tag:"Maru Cruz",caption:"13  /  Parque México",picture:archive,
      text:text("La revista puso «Foto de archivo». Tu abuela lo tachó con pluma y escribió mi nombre.",
        "The magazine said “File photo.” Your grandma crossed it out in pen and wrote my name."),
      status:pieTemporary()?text("Guardado en esta sesión","Saved for this session"):"",
      buttons:[go(text("Mandársela a Inés","Send it to Inés")),leave]});
    else ui.draw({stage,tag:"Inés",caption:"Banqueta   /   13",
      text:text("La quiero publicar con su firma. Y otra de ustedes dos en ese mismo lugar. ¿Se animan?",
        "Let’s print it with her name. And one of you two in the same spot. Are you in?"),
      buttons:[go(text("Ir al Foro Lindbergh","Go to Foro Lindbergh")),trip(ctx),leave]});
  }
  function show(next:Stage) { stage=next; age=0; draw(); }
  function select(n:number) {
    if (n<0 || n>5) return;
    ({u,v}=centre(n)); status();
  }
  // Intersect the lamp in world space so a fingertip finds the correct
  // negative even after rotating a phone or using a letterboxed canvas.
  const ray=new Raycaster(), mouse=new Vector2(), point=new Vector3();
  const plane=new Plane(new Vector3(0,1,0),-mercadoFrame.y-.024);
  let pointer=-1;
  function pick(e:PointerEvent) {
    if (!table() || g.paused || dead) {pointer=-1;return;}
    e.stopImmediatePropagation();
    if (e.type==="pointerdown" && pointer<0) {
      pointer=e.pointerId; canvas.setPointerCapture(pointer);
    }
    if (e.pointerId!==pointer) return;
    if (e.type==="pointercancel" || e.type==="lostpointercapture") { pointer=-1; return; }
    const box=canvas.getBoundingClientRect();
    mouse.set((e.clientX-box.left)*2/box.width-1,1-(e.clientY-box.top)*2/box.height);
    ray.setFromCamera(mouse,g.camera);
    if (ray.ray.intersectPlane(plane,point)) {
      light.root.worldToLocal(point);
      u=Math.min(.865,Math.max(.135,.5+point.x/.48));
      v=Math.min(.795,Math.max(.205,.5+point.z/.32));
      status();
    }
    if (e.type==="pointerup") pointer=-1;
  }
  const events=["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"] as const;
  for (const name of events) canvas.addEventListener(name,pick,true);
  draw();
  return {
    act(key) {
      if (dead || g.paused) return;
      if (table()) {
        const i=which(u,v);
        if (key==="left") return select(i-1);
        if (key==="right") return select(i+1);
        if (key==="up") return select(i%3);
        if (key==="down") return select(i%3+3);
        if (key==="nudge") return select(target());
        if (key!=="go" || !correct()) return;
        if (stage==="sky") { sound.prop("llave"); return show("pair"); }
        if (markRoll()) { sound.click(); show("maru"); }
      } else if (stage==="forito" && (key==="go" || key==="extra")) begin("baile",key==="go");
      else if (key==="go") {
        if (stage==="stall") { sound.prop("llave"); show("sky"); }
        else { sound.message(); show("forito"); }
      }
    },
    update(dt) {
      age+=dt;
      if (lang!==g.lang) draw();
      const a=g.camera.aspect;
      mom.update(dt,3399.79354,.39,-1879.09582,2.95,stage==="stall" && age<1.3?"wave":table()?"listen":stage==="maru"?"pose":"laugh");
      const raised=table() && correct();
      lift+=(Number(raised)-lift)*(calm?1:1-Math.exp(-dt*12));
      light.update(dt,u,v,lift);
      if (table()) {
        const side=a>1.28?-.063:0;
        camera(side,.92,.16,side,.024,0,Math.max(31,Math.atan(.308/a)*360/Math.PI));
      } else if (stage==="stall") {
        const portrait=a<1, push=calm?0:Math.min(1,age/3.2);
        camera(.18,.74,(portrait?4.15:2.98)-.18*push,0,.58,-.2,portrait?63:47);
      } else camera(.32,.86,a<1?2.85:2.28,0,.33,-.03,a<1?58:42);
    },
    dispose() {
      dead=true; restore();
      for (const name of events) canvas.removeEventListener(name,pick,true);
      if (pointer>=0 && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
      light.dispose(); mom.dispose(); sheet.width=sheet.height=0;
    },
  };
}
