import { Vector3, type Group } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { clamp } from "../../drive/body";
import { createFurnishings } from "../monday/furnishings";
import { createLamps } from "../monday/lamps";
import { createParcel } from "./parcel";
import { blueTemporary, openCase } from "./save";
import { drag, go, later, lens, trip, type Desk, type Scene } from "./scene";

export function openParcel(ctx:Desk,root:Group):Scene {
  const {g,ui,sound,begin,text}=ctx;
  const room=createFurnishings(g),lamps=createLamps(),box=createParcel(g);
  root.add(room.root,lamps.mesh,box.root);
  root.updateMatrixWorld(true);
  const {camera}=g,target=new Vector3();
  let phase:"parcel"|"knot"|"lid"|"deposit"|"manager"="parcel";
  let locale="", amount=0,goal=0;
  function draw() {
    locale=g.lang;
    const stage=phase;
    if (stage==="parcel" || stage==="knot") ui.draw({stage,tag:text("Al día siguiente","The next day"),caption:"Foto Roma · Orizaba",
      text:stage==="parcel"?text("Mamá · Dejé el moño flojito. Fíjate bien en la tapa.",
        "Mom · I tied the bow loose. Take a good look under the lid.") :
        text("Mi letra de cuando tenía ocho años.","My handwriting from when I was eight."),
      buttons:[go(stage==="parcel"?text("Jalar el hilo","Pull the thread"):text("Levantar la tapa","Lift the lid")),later(ctx)]});
    else if (stage==="lid") ui.draw({stage,tag:text("Informes con mi mamá","Ask my mom"),
      caption:text("Fotos a domicilio","Photos at your place"),
      text:text("Debajo del letrero hay un recibo.","There’s a receipt under the sign."),
      buttons:[go(text("Leer el recibo","Read the receipt")),later(ctx)]});
    else if (stage==="deposit") ui.draw({stage,tag:text("Recibo 001","Receipt 001"),
      text:text("Para la señora de la carta. Anticipo de medio mazapán.",
        "For the lady with the letter. Half a piece of peanut candy paid up front."),
      buttons:[go(text("¿Yo cobraba en mazapanes?","I got paid in candy?")),later(ctx)]});
    else ui.draw({stage,tag:text("Mamá","Mom"),
      text:text("A veces te comías el anticipo y te daba sueño. Ve con Chelo, la que te hizo las tarjetas en Santo Domingo.",
        "Sometimes you ate the deposit and took a nap. Go see Chelo, the woman who printed your cards in Santo Domingo."),
      status:blueTemporary()?text("Guardado en esta sesión","Saved for this session"):"",
      buttons:[go(text("Ir con Chelo","Meet Chelo")),trip(ctx),later(ctx)]});
  }
  function turn() {
    if (phase==="parcel") {
      phase="knot"; goal=.315;
      sound.prop("paquete",1.47);
    } else if (phase==="knot") {
      phase="lid"; goal=1;
      sound.prop("paquete",.86);
    } else if (phase==="lid") {
      phase="deposit"; sound.prop("paquete",1.68);
    } else if (phase==="deposit") {
      phase="manager"; openCase(); sound.message();
    } else return begin("press",true);
    draw();
  }
  let pull=0;
  const off=drag(ctx,(dx,dy)=>{
    if (phase==="parcel") pull+=Math.abs(dx)+Math.abs(dy)*.2;
    else if (phase==="knot") pull+=Math.max(0,dy);
  },()=>{
    if (pull>.085 && (phase==="parcel" || phase==="knot")) turn();
    pull=0;
  });
  draw();
  return {
    update(dt) {
      if (locale!==g.lang) draw();
      const calm=reducedMotion();
      amount=calm?goal:Math.min(goal,amount+dt*(goal<1?.78:.61));
      const t=clamp((amount-.28)/.63,0,1),u=calm?1:t*t*(3-2*t);
      box.reveal(amount);
      lamps.update(0);
      camera.position.set(7.871,1.387,-1.484).applyMatrix4(root.matrixWorld);
      target.set(7.871,.877+.095*u,-.934).applyMatrix4(root.matrixWorld);
      camera.lookAt(target);
      lens(g,360/Math.PI*Math.atan(Math.max(.262+.126*u,.342/camera.aspect)));
    },
    act(key) {
      if (key==="go") turn();
      if (key==="extra" && phase==="manager") begin("press",false);
    },
    dispose() { off(); box.dispose(); room.dispose(); lamps.dispose(); },
  };
}
