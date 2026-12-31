import type { Desk } from "../azul/scene";
import { button, download } from "../portfolio/journal";
import type { Choice, Screen } from "../monday/panel";
import { colours, type Brush } from "./brush";
import { keepMug, stamps, type Hook } from "./save";
import type { Beat } from "./set";
import "./view.css";

export function offerShot({ui,text:t}:Desk,photo:string) {
  const file=download(photo,"La-de-Siempre",t("Guardar foto","Save photo"));
  file.className="cf-photo";
  ui.root.querySelector(".cf-reserve")?.replaceWith(file);
}

export function cupView(ctx:Desk,beat:Beat,brush:Brush,hook:Hook,previous:boolean,photo?:string) {
  const {ui,g,text:t}=ctx;
  const draw=(s:Omit<Screen,"stage">)=>ui.draw({stage:"cf-"+beat,...s});
  const go=(label:string):Choice=>({action:"go",key:"E",label,strong:true});
  const back:Choice={action:"close",key:"Q",label:t("Después","Later")};
  const art=brush.art;
  ui.root.querySelector(".cf-discard")?.remove();
  switch (beat) {
    case "hello":
      draw({tag:"Vera",caption:"La de Siempre",
        text:previous?t("Ni te pregunto. Uno de canela, ¿verdad?","I don’t even have to ask. Cinnamon, right?"):
          t("Te aparté una taza. Píntala, que luego Beto agarra la que sea.",
            "I saved you a mug. Paint it before Beto claims it."),
        buttons:previous?[go(t("El de siempre","The usual")),
          {action:"design",key:"R",label:t("Pintar","Paint")},back]:[go(t("Pintar mi taza","Paint my mug")),back]});
      break;
    case "paint": {
      const names=g.lang==="es"?["Bolillo","Colibrí","Pétalo","Sin sello"]:["Bread","Hummingbird","Petal","No stamp"];
      const colour=(g.lang==="es"?["Verde","Rojo","Azul","Ocre"]:["Green","Red","Blue","Ochre"])[brush.ink];
      const current=art.stamp==="blank"?t("Sello","Stamp"):names[stamps.indexOf(art.stamp)];
      const next=names[(stamps.indexOf(art.stamp)+1)%4];
      draw({tag:t("Tu taza","Your mug"),text:t("Dibuja en el barro o ponle un sello.","Draw on the clay or use a stamp."),
        buttons:[
          {action:"left",key:"A",label:"↶",aria:t("Girar a la izquierda","Turn left")},
          go(t("Al horno","Fire the clay")),
          {action:"right",key:"D",label:"↷",aria:t("Girar a la derecha","Turn right")}],
        choices:[
          {action:"design",key:"Z",label:current,aria:t("Cambiar sello a ","Switch stamp to ")+next},
          {action:"up",key:"W",label:colour,aria:t("Cambiar pintura · ","Change paint · ")+colour},
          {action:"back",key:"S",label:t("Deshacer","Undo")}]});
      ui.root.style.setProperty("--paint",colours[brush.ink]);
      const leave=button("cf-discard","×",()=>{if(!g.paused) ctx.end();});
      leave.dataset.mo="close";
      leave.setAttribute("aria-keyshortcuts","Q");
      leave.title=t("Salir sin cambiar la taza","Leave without changing the mug");
      leave.setAttribute("aria-label",leave.title);
      ui.root.append(leave);
      break;
    }
    case "pour":
      draw({tag:"Vera",caption:previous?"La de Siempre":t("Al día siguiente","Next morning"),
        text:previous?t("Junto al pan hay servilletas.","Napkins are by the bread."):
          t("Ya salió tu taza del horno. ¿Te sirvo atole de canela?","Your mug’s fresh out of the kiln. Cinnamon atole?"),
        buttons:[go(t("Servir atole","Pour atole")),{action:"design",key:"R",label:t("Pintar","Paint")}]});
      break;
    case "filling":
      draw({tag:"La de Siempre",buttons:[]});
      break;
    case "sip": {
      const lines={
        blank:t("Esa taza sí que es tuya. ¿Dónde te la guardo?","I’d know that mug anywhere. Where should I keep it?"),
        colibri:t("A ése lo conozco. Se asoma a la vitrina de Foto Roma.","I know that little guy. He peeks in the window at Foto Roma."),
        pan:t("Beto me dio la llave del café en una bolsa de bolillos. Casi la tiro.",
          "Beto tucked the café key in a bag of rolls. I nearly tossed it."),
        petalo:t("Si la ve Lola, me va a pedir dos. Una para ella y otra para Pétalo.",
          "If Lola sees that, she’ll want two. One for her and one for Petal."),
      };
      draw({tag:"Vera",text:lines[art.stamp],buttons:[go(t("Guardar mi taza","Put my mug away"))]});
      const space=document.createElement("a");
      space.className="cf-reserve cf-photo";
      space.style.visibility="hidden";
      space.setAttribute("aria-hidden","true");
      space.textContent=t("Guardar foto","Save photo");
      ui.root.querySelector(".mo-buttons")!.append(space);
      if (photo) offerShot(ctx,photo);
      break;
    }
    case "place":
      draw({tag:t("¿Dónde la cuelgo?","Which hook?"),
        text:hook==="window"?t("Aquí te ven pasar desde la mesa.","Your friends can spot you walking by."):
          t("Aquí se juntan los del primer turno.","The early shift meets at the counter."),
        choices:[
          {action:"wall",key:"A",value:"window",selected:hook==="window",label:t("Ventana","Window")},
          {action:"wall",key:"D",value:"counter",selected:hook==="counter",label:t("Barra","Counter")}],
        buttons:[go(t("Dejarla aquí","Leave it here")),{action:"design",key:"R",label:t("Pintar","Paint")}]});
      break;
    case "done":
      draw({tag:"Vera",caption:"La de Siempre",
        text:hook==="window"?t("Si ves tu taza desde la calle, todavía hay de canela. Pásale.",
          "If you can see your mug from the street, there’s still atole. Come on in."):
          t("Ya le avisé a Beto. Mañana nos aparta dos bolillos.","I told Beto. He’ll put two rolls aside for us tomorrow."),
        note:keepMug()?"":t("Tu taza se queda en esta pestaña.","Your mug will stay in this tab only."),
        buttons:[{action:"close",key:"Q",strong:true,label:t("A la calle","Back outside")},
          {action:"extra",key:"R",label:t("Pintar de nuevo","Repaint")}]});
      break;
  }
}

export function brushState({ui,text:t}:Desk,brush:Brush) {
  ui.primary(t("Al horno","Fire the clay"),brush.ready);
  const undo=ui.root.querySelector<HTMLButtonElement>('[data-mo="back"]');
  if (undo) undo.disabled=!brush.undoable;
  ui.status(brush.full?t("Deshaz un trazo para seguir pintando.","Undo a stroke to keep painting."):"");
  ui.root.dataset.stamp=brush.art.stamp;
  ui.root.dataset.marks=String(brush.art.marks.length);
}
