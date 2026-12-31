import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { el } from "../../ui/dom";
import { go, later, trip, type Desk, type Scene } from "../azul/scene";
import { createGuest } from "../monday/actors";
import { balance } from "../portfolio/wallet";
import { createMom } from "../visita/mom";
import { refreshDisplay } from "./display";
import { composeIssue, type Lead } from "./edition";
import { credit, dancePhoto, issuePay, pieTemporary, sign, signature } from "./save";
import { matinee, shot } from "./scene";
import { islasFrame, islasSpeaker } from "./unam";
import "./proof.css";

type Stage="islas"|"maru-name"|"layout"|"signed";
export function proof(ctx:Desk):Scene {
  const {g,host,ui,text,sound,begin}=ctx;
  const camera=shot(ctx,islasFrame), restore=matinee(ctx);
  const ines=createGuest(g,"ines",host.prepareProp), mom=createMom(g,host.prepareProp);
  const previous=credit(), image=dancePhoto();
  let stage:Stage="islas", lang="", lead=previous?.lead??"then", name=previous?.name??"";
  let token=0, added=0, dead=false, handle=0, age=0;
  const canvas=el("","canvas");
  canvas.width=900; canvas.height=600;
  const ink=canvas.getContext("2d",{alpha:false})!;
  ink.fillStyle="#f7e5c2"; ink.fillRect(0,0,900,600);
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  map.anisotropy=g.quality.mobile?2:4;
  const paper=new Mesh(new PlaneGeometry(.735,.49),new MeshBasicMaterial({map,toneMapped:false}));
  paper.rotation.order="YXZ"; paper.rotation.y=islasFrame.heading;
  paper.rotation.x=-Math.PI/2;
  paper.position.set(islasFrame.x,islasFrame.y+.009,islasFrame.z);
  paper.name="Banqueta · Prueba de imprenta";
  g.scene.add(paper);

  const prompt=el("","span"), field=el("","input"), label=el("","label",prompt,field);
  const form=el("pie-proof","section",canvas,label);
  canvas.setAttribute("role","img");
  field.maxLength=36; field.type="text"; field.autocomplete="off";
  field.autocapitalize="words"; field.spellcheck=false; field.enterKeyHint="done";
  field.value=name;
  ui.root.append(form);
  const alias=()=>signature(name)||"Lente de la Roma";
  async function print(ticket:number) {
    try {
      const preview=await composeIssue({lead,name:alias(),image},g.lang,canvas.width);
      if (!dead && token===ticket) {
        ink.drawImage(preview,0,0);
        map.needsUpdate=true;
      }
      preview.width=preview.height=0;
    } catch {
      if (!dead && token===ticket) ui.status(text("No se pudo ver la prueba.","Couldn’t load the proof."));
    }
  }
  function preview(delay=false) {
    const ticket=++token;
    clearTimeout(handle);
    canvas.setAttribute("aria-label","Banqueta 13 · "+(lead==="then"?"Maru Cruz  /  "+alias():alias()+"  /  Maru Cruz"));
    if (delay) handle=window.setTimeout(()=>void print(ticket),140);
    else void print(ticket);
  }
  function apply(which:Lead) {
    lead=which;
    ui.selected(which);
    preview();
  }
  field.oninput=()=>{ name=field.value; preview(true); };
  field.onblur=()=>{ field.value=name=signature(field.value); preview(); };
  field.onkeydown=(e)=>{
    if (e.isComposing) return;
    if (e.key==="Escape" || e.key==="Enter") { e.preventDefault(); field.blur(); }
    e.stopPropagation();
  };
  let drag=NaN;
  canvas.onpointerdown=e=>{drag=e.clientX; canvas.setPointerCapture(e.pointerId);};
  canvas.onpointerup=e=>{
    if (dead || g.paused || !Number.isFinite(drag)) return;
    const delta=e.clientX-drag;
    drag=NaN;
    if (Math.abs(delta)>24) apply(delta<0?"now":"then");
  };
  function draw() {
    lang=g.lang; form.hidden=stage!=="layout";
    field.placeholder="Lente de la Roma";
    prompt.textContent=text("Tu firma · Solo aquí","Byline · This device only");
    if (stage==="islas") ui.draw({stage,tag:"Inés · Banqueta 13",caption:"Las Islas, CU",
      text:text("¿Quién tomó la del baile? Necesito su nombre completo. Le voy a pagar igual que a ti.",
        "Who shot the dancers? I need her full name. She’s getting the same fee as you."),
      buttons:[go(text("Pasarle la pluma","Pass Mom the pen")),later(ctx)]});
    else if (stage==="maru-name") ui.draw({stage,tag:text("Mamá","Mom"),caption:"Banqueta  /  13",
      text:text("Maru Cruz. Con zeta. Y no me vayas a poner chiquito, ¿eh?",
        "Maru Cruz. With a Z. And no tiny type, okay?"),
      buttons:[go(text("Armar las páginas","Lay out the pages")),later(ctx)]});
    else if (stage==="layout") {
      ui.draw({stage,tag:text("Dos firmas","Two bylines"),caption:"Banqueta  /  13",
        text:text("¿Qué foto abre la historia?","Which picture opens the story?"),
        choices:[
          {action:"design",key:"A",value:"then",selected:lead==="then",label:text("Primero Maru","Maru first")},
          {action:"design",key:"D",value:"now",selected:lead==="now",label:text("Primero yo","Me first")},
        ],
        buttons:[go(previous?text("Reimprimir","Reprint"):text("Firmar","Sign")+"  ·  +$"+issuePay),later(ctx)]});
    } else {
      ui.draw({stage,tag:added?"＋$"+added+"  ·  "+text("Honorarios","Photo fee"):text("Reimpresión","Reprint"),
        caption:"Banqueta   /   13    ·    $"+balance(),
        text:text("Luz · ¿Cuántas te guardo? Tu mamá ya hizo fila.",
          "Luz · How many should I set aside? Your mom’s already in line."),
        status:pieTemporary()?text("Guardado en esta sesión","Saved for this session"):"",
        buttons:[go(text("Volver a Foto Roma","Back to Foto Roma")),trip(ctx),later(ctx)]});
    }
    preview();
  }
  function show(next:Stage) { stage=next; age=0; draw(); }
  draw();
  return {
    act(key,value) {
      if (dead || g.paused) return;
      if (stage==="layout") {
        if (key==="design" && (value==="then" || value==="now")) return apply(value);
        if (key!=="go") return;
        const paid=sign(lead,alias());
        if (!paid) {
          ui.status(text("Incluye una letra o un número en tu firma.","Use a letter or number in your byline."));
          field.focus(); return;
        }
        added=paid.added;
        refreshDisplay(g);
        sound.prop("prensa",.95);
        show("signed");
      } else if (stage==="signed") {
        if (key==="go" || key==="extra") begin("window",key==="go");
      } else if (key==="go") show(stage==="islas"?"maru-name":"layout");
    },
    update(dt) {
      if (lang!==g.lang) draw();
      age+=dt;
      const wide=stage==="islas", portrait=g.camera.aspect<1;
      const {x,y,z,heading}=islasSpeaker;
      ines.update(dt,x,y,z,heading,wide && age<1.8?"wave":"idle");
      mom.update(dt,-2058.457,.15,10429.202,-.17,stage==="maru-name"?"laugh":stage==="signed"?"pose":"listen");
      if (wide) camera(.21,.46,5.4,0,1.42,-.35,portrait?65:56);
      else camera(.21,.56,portrait?2.36:1.9,.29,.43,-.68,portrait?46:37);
    },
    dispose() {
      dead=true; clearTimeout(handle);
      form.remove(); ines.dispose(); mom.dispose(); restore();
      paper.removeFromParent(); map.dispose();
      paper.geometry.dispose(); paper.material.dispose();
      canvas.width=canvas.height=0;
    },
  };
}
