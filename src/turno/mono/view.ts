import type { Desk } from "../azul/scene";
import type { Choice } from "../monday/panel";
import type { Beat } from "./set";
import type { Knot } from "./save";
import { knotTemporary } from "./save";
import type { Threading } from "./thread";
import "./view.css";

export function drawRibbon(ctx:Desk,beat:Beat,selected:number,dots:boolean,wrong:boolean,choice:Knot,fold:Threading,paid:number) {
  const {ui,text:t}=ctx,stage="rm-"+beat;
  const go=(label:string):Choice=>({action:"go",key:"E",label,strong:true});
  const later:Choice={action:"close",key:"Q",label:t("Después","Later")};
  delete ui.root.dataset.pull;
  switch (beat) {
    case "lola":
      ui.draw({stage,tag:"Lola",caption:t("El Ángel","The Angel"),
        text:t("Le amarré al taxi de doña Tere un moño igualito al de Pétalo. ¿Lo ves?",
          "I tied a bow on Tere’s cab. See the one on Petal? They match."),
        buttons:[go(t("Ver los taxis","Check the cabs")),later]});
      break;
    case "cabs":
      ui.draw({stage,tag: t("Taxi ","Cab ")+(selected+1)+"/2",
        caption:dots?t("Lunares blancos","White dots"):t("Rayas blancas","White stripes"),
        text:wrong?t("Ése es de don Chava. Mira bien los lunares de Pétalo.","That one’s Chava’s. Look for Petal’s polka dots."):
          t("¿Cuál trae el moño de Pétalo?","Which one matches Petal’s bow?"),
        buttons:[{action:"left",key:"A",label:"←",aria:t("Taxi de atrás","Rear cab")},
          go(t("Es éste","This one")),{action:"right",key:"D",label:"→",aria:t("Taxi de adelante","Front cab")}]});
      break;
    case "tere":
      ui.draw({stage,tag:"Tere",caption:"Bellas Artes",
        text:t("De niña, Lola lloraba si se le iba un globo. Ahora me amarra uno al taxi cada cumpleaños.",
          "Lola used to cry when a balloon got away. Now she ties one to my cab on my birthday."),
        buttons:[go(t("Darle el listón","Give her the ribbon")),later]});
      break;
    case "choice": {
      const cab=choice==="mirror";
      ui.draw({stage,tag:t("¿Dónde lo amarramos?","Where shall we tie it?"),
        text:cab?t("En el espejo, uno corredizo. Significa «vuelvo al ratito».",
          "A slip knot on the mirror means “I’ll be right back.”"):
          t("En la foto, uno doble. Ése dice «me quedo».",
            "A double knot on the photo means “I’m staying.”"),
        choices:[{action:"wall",value:"mirror",label:t("Espejo","Mirror"),key:"A",selected:cab},
          {action:"wall",value:"print",label:t("Foto","Photo"),key:"D",selected:!cab}],
        buttons:[go(t("Hacer el moño","Tie the bow"))]});
      break;
    }
    case "tie": {
      const step=fold.ask,down=step==="down",left=step==="left",ready=fold.ready;
      ui.root.dataset.pull=ready?"done":step;
      const direction=left?t("A la izquierda","Pull left"):down?t("Hacia abajo","Pull down"):t("A la derecha","Pull right");
      const action:Choice={action:step,key:left?"A":down?"S":"D",label:(left?"← ":down?"↓ ":"→ ")+direction,strong:true,aria:direction};
      ui.draw({stage,tag:t("El moñito","The little bow"),
        text:ready?t("¡Eso! Ya no se deshace.","There. That’ll hold."):
          fold.phase===3?t("Una vez más, para el doble.","One more tug for a double knot."):
          down?t("Jala las dos puntas hacia abajo.","Pull both ends down."):
          left?t("Jala el listón a la izquierda para hacer la primera oreja.","Drag the ribbon left to make the first loop."):
            t("Ahora la otra, hacia la derecha.","Now pull right for the other loop."),
        buttons:ready?[go(t("Listo","Done"))]:[action,{action:"nudge",key:"R",label:t("Ayuda","Help")}]});
      break;
    }
    case "done":
      ui.draw({stage,tag:"Tere",caption:paid?"+$"+paid:undefined,
        text:choice==="mirror"?t("Vuelvo al ratito, ¿eh? Acabo el turno y paso por Lola.",
          "I’ll be right back, huh? I’ll pick Lola up after my shift."):
          t("Ahí está Lola, en el espejo de la foto. Ya decía yo que faltaba alguien.",
            "There’s Lola, in the mirror! I knew somebody was missing."),
        note:knotTemporary()?t("El moño se queda en esta sesión.","This bow will last for this session."):"",
        buttons:[go(t("Retratar a Tere","Photograph Tere")),{...later,label:t("Paseo libre","Free roam")}]});
  }
}
