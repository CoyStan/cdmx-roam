import { Vector3, type Group } from "three";
import type { Navigator } from "../../core/navigation";
import { reducedMotion } from "../../core/camera/boom";
import { sprint } from "../../v2/missions/rides";
import { el } from "../../ui/dom";
import { go, lens, type Desk, type Scene } from "../azul/scene";
import { createFurnishings } from "../monday/furnishings";
import { createLamps } from "../monday/lamps";
import type { Choice } from "../monday/panel";
import { prints, readBook, readPrint } from "../portfolio/book";
import { thumbnail } from "../portfolio/journal";
import { line } from "../portfolio/copy";
import { createIcebox } from "./icebox";
import { familyNames, stops } from "./info";
import { sent } from "../meta/save";
import { firstCopy, nextPie } from "../pie/save";
import { reel } from "../cine/save";
import { familyImage, finishAvailable, visit, visitTemporary, windowImage, type PrintId } from "./save";
import "./fridge.css";

const gifts={
  vera:[
    {from:"Vera",body:line("Ya hice sus conchas. Don Beto se comió dos. Le aparté una para el camino.",
      "I tried your concha recipe. Beto ate two. I saved you one for the bus.")},
    {body:line("No me vayas a usar de maceta el jarrito de la flor. Ahí quiero mi café cuando vuelva.",
      "Don’t go planting anything in the mug with the flower. I want my coffee in it next time.")},
  ],
  lola:[
    {from:"Lola",body:line("Le hice doble nudo al moño. Aunque se acaben los limones, no me vaya a tirar la bolsa.",
      "I tied that bow with a double knot. When you’re out of lemons, promise you’ll keep the bag.")},
    {body:line("Pétalo ya cuida mis llaves. Hasta le cosí una bolsita para que no se me vaya a perder.",
      "Petal’s looking after my keys. I even sewed him a little pocket so I won’t lose him.")},
  ],
  tere:[
    {body:line("Tere sí puso la fecha atrás. En tus fotos de bebé yo nada más puse «martes».",
      "Tere wrote the date on the back. On your baby pictures all I wrote was “Tuesday.”")},
    {from:"Tere",body:line("Te guardé el otro boleto de la fila siete. Tú y yo con uno entramos, ¿verdad?",
      "I saved you the other ticket for row seven. You and I can get in on one, right?")},
  ],
};
const keys=["A","S","D"] as const;
const notes={
  vera:line("Si no me contestas, le pregunto a Vera si ya desayunaste.",
    "If you don’t pick up, I’ll ask Vera if you’ve had breakfast."),
  lola:line("Lola me pidió las doce fotos del cielo. Dice que las cuelga todas con un solo globo.",
    "Lola asked for all twelve pictures of the sky. Says she can hang them from one balloon."),
  tere:line("Tere y yo salimos igualitas en las fotos. Cada quien con la sonrisa de su mamá.",
    "Tere and I have something in common. We both smile just like our moms."),
};
function keepsake(id:PrintId,copy:ReturnType<typeof firstCopy>,film:boolean) {
  if (film && copy) return copy==="grandma" ?
    line("Le puse el programa del Ópera de separador a la Banqueta de tu abuela.",
      "I tucked the Ópera program into Grandma’s copy of Banqueta as a bookmark.") :
    line("Te dejé el programa del Ópera en tu Banqueta, donde salimos bailando.",
      "I tucked the Ópera program into your Banqueta, right where we’re dancing.");
  if (film) return line("Tere y yo le devolvimos el guiño a mi tío Memo en la pantalla.",
    "When my uncle Memo winked up on the screen, Tere and I winked back.");
  if (copy==="grandma") return line("En la revista de tu abuela ya viene mi nombre. Esta vez no hizo falta su pluma.",
    "My name’s there in Grandma’s magazine. She didn’t need her pen this time.");
  if (copy) return line("En tu Banqueta te dejé una de las doce fotos del cielo. La del puntito rojo.",
    "I tucked one of your twelve sky pictures into Banqueta. The one with the little red dot.");
  return notes[id];
}
type Stage="fridge"|"magnet"|"inside";
export function createFridge(ctx:Desk,guest:PrintId,root:Group,
  choose:(id:PrintId,stage?:"cab"|"friend"|"family")=>void,nav:Navigator):Scene {
  const {g,text,host,ui,sound}=ctx, {camera}=g;
  const book=visit(), ice=createIcebox(g), room=createFurnishings(g), lamps=createLamps();
  root.add(room.root,lamps.mesh,ice.root);
  root.updateMatrixWorld(true);
  const screen=el("vm-page","div");
  ui.root.append(screen);
  const calm=reducedMotion(), target=new Vector3(), cursor=new Vector3(), canvas=g.renderer.domElement;
  const taken=finishAvailable(host.completed(),book), all=book.count===3;
  const first=book.trips[guest].pose?guest:prints.find(v=>book.trips[v].pose)??guest;
  let id=first;
  let stage:Stage="fridge", locale="", dead=false, opening=0;
  const name=(v:PrintId)=>v==="vera"?"Vera":v==="lola"?"Lola":"Tere";
  function draw() {
    locale=g.lang; screen.hidden=true;
    screen.replaceChildren();
    const title=familyNames.fridge[g.lang]+"  ·  "+book.count+"/3";
    const tag=text("Mamá","Mom"), back:Choice={action:"back",key:"R",label:text("Volver","Back")};
    const home:Choice={action:"room",key:"Z",label:text("Mi cuarto","My room")};
    const leave:Choice={action:"close",key:"Q",label:text("Bajar","Go out")};
    const warning=visitTemporary()?text("Guardado en esta sesión","Saved for this session"):"";
    const names=prints.map((v,i):Choice=>({action:"wall",value:v,key:keys[i],
      label:name(v)+(book.trips[v].pose?" ✓":" +"),selected:id===v}));
    if (stage==="fridge") {
      ui.draw({stage,tag:title,caption:tag,
        text:all ? text("Ya sé a quién pedirle atole, globos y hasta un taxi. Me voy tranquila. Te dejé un recado adentro.",
          "Now I know who to call for atole, balloons and even a cab. I can stop worrying. I left you a note inside.") :
          text("¿Ves cómo sí me cupo un refri en la bolsa? Toca un imán.",
            "See? I did fit a fridge in my bag. Pick a magnet."),
        status:warning,choices:names,buttons:[go(text("Abrir","Open")),home,leave]});
    } else if (stage==="inside") {
      const copy=firstCopy(), film=!!book.trips.tere.pose && !!reel(), delivered=taken && sent();
      const memory=book.count ? keepsake(book.trips[id].pose?id:first,copy,film)[g.lang] :
        text("Dejé espacio para nuestra primera foto. ¿Con quién empezamos?",
          "I saved a spot for our first picture. Who should we visit first?");
      const invite=delivered ? text("Nico sí me vio en el espejo. ¿Otra foto?","Nico spotted me in the mirror. Another photo?") :
        taken ? text("¿Vamos al Ángel por la foto de Nico?","Meet me at the Angel for Nico’s picture?") :
        text("Si corres contra Luz, Beba y yo te echamos porras.","Race Luz? Beba and I will cheer you on.");
      ui.draw({stage,tag:text("Mi vida,","Sweetheart,"),caption:tag,
        text:memory+"\n"+invite,
        choices:[{action:"next",key:"B",label:delivered ? text("Foto de meta","Finish photo") :
          taken ? text("Para Nico","For Nico") : text("GPS · Carrera","GPS · Race")},
          ...book.count ? [{action:"blue" as const,key:"Z" as const,label:copy?"Banqueta":text("Pie de foto","Byline")}] : [],
          ...book.trips.tere.pose?[{action:"seat" as const,key:"A" as const,label:film ? text("Otra función","Show again") : text("Al cine","Movie night")}]:[]],
        buttons:[go(text("Otra visita","Another visit")),back,leave]});
    } else {
      const trip=book.trips[id];
      const photo=familyImage(id,trip.pose), window=windowImage(id);
      if (trip.pose && trip.gift!==undefined) {
        const other=window??readPrint(id,readBook());
        if (other) screen.append(el("vm-passenger","figure",thumbnail(other,window?text("Foto de mamá","Mom’s picture"):name(id)),
          el("","figcaption",window?text("Mamá · Ventanilla","Mom · Passenger window"):"Foto Roma")));
        if (photo) screen.append(el("vm-pair","figure",thumbnail(photo,text("Con mamá","With Mom")),
          el("","figcaption",stops[id][g.lang])));
        screen.hidden=!photo && !other;
        const gift=gifts[id][trip.gift];
        const from="from" in gift?gift.from:undefined;
        ui.draw({stage,tag:from ? from==="Tere"?"Maru,":"Doña Maru," : text("Mi vida,","Sweetheart,"),
          caption:from??tag,text:gift.body[g.lang],status:warning,
          choices:names,buttons:[go(text("Guardar página","Save page")),back,leave]});
      } else {
        ui.draw({stage,tag:stops[id][g.lang],caption:name(id),
          text:text("¿Vamos? Hay un lugar para esta foto.","Let’s go. There’s a spot waiting for this picture."),
          choices:names,buttons:[go(trip.arrived?text("Continuar","Continue"):text("Ir en taxi","Go by taxi")),back,leave]});
      }
    }
  }
  function select(print:PrintId) {
    id=print; stage="magnet";
    sound.prop("llave",1.41);
    draw();
  }
  function hit(e:PointerEvent) {
    if (dead || g.paused || stage!=="fridge" || !e.isPrimary || e.button!==0) return;
    const box=canvas.getBoundingClientRect();
    for (const item of prints) {
      cursor.copy(ice.centres[item]).applyMatrix4(root.matrixWorld).project(camera);
      const x=box.x+box.width*(cursor.x+1)/2, y=box.y+box.height*(1-cursor.y)/2;
      const r=Math.max(23,box.height*.087);
      if (Math.abs(e.clientX-x)<r && Math.abs(e.clientY-y)<r) {
        e.stopImmediatePropagation();
        select(item);
        return;
      }
    }
  }
  async function save() {
    const button=ui.root.querySelector<HTMLButtonElement>("button[data-mo=go]");
    if (!button || button.disabled) return;
    button.disabled=true;
    const current=id;
    try {
      const {printVisit}=await import("./postcard");
      if (!dead && button.isConnected) await printVisit(button,g.lang,current);
    } catch {
      button.disabled=false; ui.primary(text("Reintentar","Retry"));
    }
  }
  canvas.addEventListener("pointerup",hit,true);
  draw();
  return {
    act(key,value) {
      if (dead || g.paused) return;
      if (key==="room") return ctx.begin("home",true);
      if (stage==="inside" && key==="seat" && book.trips.tere.pose) return ctx.begin("cine",true);
      if (stage==="inside" && key==="blue" && book.count>0) return ctx.begin(nextPie(),true);
      if (stage==="inside" && key==="next") {
        if (taken) return ctx.begin("finish",true);
        ctx.end();
        return nav.setDestination({...sprint.start,id:"story-"+sprint.id,name:"Luz · "+sprint.area});
      }
      if (key==="wall" && (value==="vera" || value==="lola" || value==="tere")) return select(value);
      if (key==="back") {
        stage="fridge"; sound.prop("refri",.88); draw();
      } else if (key==="go") {
        if (stage==="magnet") {
          const trip=book.trips[id];
          if (!trip.pose) return choose(id,!trip.arrived?"cab":trip.gift===undefined?"friend":"family");
          void save();
        } else if (stage==="inside") {
          return ctx.begin("bus",true);
        } else {
          stage="inside"; sound.prop("refri",1.18); draw();
        }
      }
    },
    update(dt) {
      if (locale!==g.lang) draw();
      const open=stage==="inside";
      ice.update(dt,open); lamps.update(0);
      opening+=(Number(open)-opening)*(calm?1:1-Math.exp(-dt*6));
      const x=8.50-.09*opening;
      camera.position.set(x-.066,1.071,-1.95-.12*opening).applyMatrix4(root.matrixWorld);
      target.set(x,1.015,-1.187-.03*opening).applyMatrix4(root.matrixWorld);
      camera.lookAt(target);
      lens(g,Math.min(82,Math.max(51,360/Math.PI*Math.atan((.298+.081*opening)/camera.aspect))));
    },
    dispose() {
      dead=true; canvas.removeEventListener("pointerup",hit,true);
      screen.remove(); ice.dispose(); lamps.dispose(); room.dispose();
    },
  };
}
