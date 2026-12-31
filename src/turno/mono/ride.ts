import type { Navigator } from "../../core/navigation";
import type { Desk, Scene } from "../azul/scene";
import { line } from "../portfolio/copy";
import { driveTaxi } from "../visita/driver";
import { monoCabs, monoDrop } from "./info";

// The first two bends are right after the stand. Leave the punch line
// for the straight out of the glorieta, or an actual wait in traffic.
const beats = [
  {left:2930,message:line("Ya le entendí. Nomás cuenta las que le tocan en rojo.",
    "I get it now. She only counts the ones where she hits a red light.")},
  {left:2290,message:line("Cuando empecé a vender globos, me enseñó a hacer nudos. En los altos.",
    "When I started selling balloons, she taught me to tie knots. At red lights.")},
  {left:1770,message:line("El corredizo quiere decir «vuelvo al ratito». Le das un jaloncito y se suelta.",
    "A slip knot means “I’ll be right back.” One little tug and it comes loose.")},
  {left:1250,message:line("El doble es «me quedo». Con ése hasta te ayudas con los dientes.",
    "A double knot means “I’m staying.” You might need your teeth for that one.")},
  {left:660,message:line("Mi primer día nomás vendí un globo. Ya iba a recoger el puesto.",
    "My first day, I sold one balloon. I was ready to pack it in.")},
  {left:325,message:line("Llegó doña Tere y me amarró un listón al carrito. Con nudo doble.",
    "Then Tere came over and tied a ribbon to my cart. Double knot.")},
];

export function createRibbonCab(ctx:Desk,nav:Navigator,open:()=>void,arrive:()=>void,cab:0|1=1):Scene {
  let next=0,quiet=0;
  return driveTaxi(ctx,nav,open,arrive,{
    id:"mono",pickup:monoCabs[cab],goal:monoDrop,
    place:line("Tere · Bellas Artes","Tere · Bellas Artes"),speaker:line("Lola","Lola"),
    ready:line("Dale al gas. Yo cuido el listón.","Hit the gas. I’ve got the ribbon."),
    restart:line("Frena tantito, que hasta el listón se atoró.","Hit the brakes. Even the ribbon’s caught."),
    arrived:line("Ahí está doña Tere. ¿Bajamos?","There’s Tere. Shall we get out?"),
    story:{
      opening:line("Doña Tere jura que de aquí a Bellas son dos cuadras.",
        "Tere swears it’s two blocks from here to Bellas Artes."),
      tick(dt,left,queuedFor,busy) {
        quiet=busy ? 0 : quiet+dt;
        const beat=beats[next];
        if (!beat || left===undefined || left<105 || quiet<6) return;
        const turn=nav.snapshot.nextTurn;
        if (turn && turn.direction!=="straight" && turn.distanceM<65 && queuedFor<3) return;
        if (left>beat.left && !(next===0 && queuedFor>=3)) return;
        next++;
        quiet=0;
        return beat;
      },
    },
  });
}
