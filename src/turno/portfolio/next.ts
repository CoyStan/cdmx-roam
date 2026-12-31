import type { Lang } from "../../core/types";
import { booking, nextBlue } from "../azul/save";
import { nextAct, readResidency, replied } from "../monday/save";
import { finishAvailable, nextFamily, visit } from "../visita/save";
import { sent } from "../meta/save";
import { found, nextPie, published } from "../pie/save";
import { reel } from "../cine/save";

// Keep the active contact in both menus. Only consult the tiny progress
// receipts on demand, never the negatives or the chapter assets.
export function nextStory(lang:Lang,completed:ReadonlySet<string>) {
  const t=(es:string,en:string)=>lang==="es"?es:en;
  const blue=booking(), v=blue.reserved && visit();
  if (v) {
    const where=v.current==="lola"?t("Ángel","The Angel"):v.current==="tere"?"Bellas Artes":"Orizaba";
    const person=v.current==="lola"?"Lola":v.current==="tere"?"Tere":"Vera";
    const act=nextFamily(v);
    if (act==="fridge" && v.count>0 && found() && !published()) {
      const id=nextPie(), park=id==="baile", fair=id==="issue";
      return {
        title:park?t("Pasito de domingo","Sunday steps"):fair?t("Dos firmas","Two bylines"):t("El primer ejemplar","The first copy"),
        info:park?t("Te enseño dónde la tomé.","I’ll show you where I took it."):
          fair?t("Tengo dos páginas para ustedes.","I saved you two pages."):t("Ya llegó la revista.","The new issue is in."),
        from:park?t("Mamá","Mom"):fair?"Inés":"Luz",place:park?"Parque México":fair?"CU":"Foto Roma",
        task:"pie" as const,badge:(park?2:fair?3:4)+"/4",chapter:t("Pie de foto","Byline"),
        action:t("Seguir con Pie de foto","Continue Byline"),
      };
    }
    if (act==="fridge" && finishAvailable(completed,v) && !sent()) return {
      title:t("Para Nico","For Nico"),from:"Luz",place:t("El Ángel","The Angel"),task:"finish" as const,badge:t("Nuevo","New"),
      chapter:t("Foto de llegada","Photo finish"),action:t("Reunirnos en la meta","Meet at the finish"),
      info:t("Nico ya tiene la del Ángel. Faltamos tú y yo. ¿Nos la toma tu mamá?",
        "Nico’s got the Angel. We still need one of us. Can your mom take it?"),
    };
    if (act==="fridge" && v.trips.tere.pose && !reel()) return {
      title:t("Función corrida","Keep it rolling"),from:"Tere",place:"San Rafael",task:"cine" as const,
      badge:t("Estreno","Premiere"),chapter:t("Dos con uno","Two on one ticket"),
      info:t("No le digas a tu mamá quién sale en la película.","Don’t tell your mom who’s in the movie."),
      action:t("Ver el boleto","See the ticket"),
    };
    if (act==="fridge") {
      // The first magnet already opens Byline. Keep the family outing
      // within reach until all three portraits are on the door.
      const full=v.count===3, market=!published();
      if (full && market) return {
        title:t("Pie de foto","Byline"),from:"Chelo",place:"La Lagunilla",task:"pie" as const,
        badge:t("Nuevo","New"),chapter:t("La revista","The magazine"),
        info:t("¡Encontré una foto de tu mamá! Vente antes de que levanten el puesto.",
          "I found one of your mom’s photos! Get here before they pack up."),
        action:t("Ver los negativos","Inspect negatives"),
      };
      const race=full && !completed.has("night") && !sent();
      const info=market ? t("Chelo encontró una foto mía. Abre el refri y busca «Pie de foto».",
          "Chelo found one of my photos. Open the fridge and look for “Byline.”") :
        !full ? t("Todavía cabe otra foto. ¿A quién vamos a visitar?","There’s room for another photo. Who should we visit?") :
        race ? t("Te dejé en el refri la ruta para la carrera de Luz.","I left directions to Luz’s race in the fridge.") :
        t("Llegaste sin conocer a nadie y ya nos quedó chico el refri.",
          "You didn’t know a soul when you got here. Now we need a bigger fridge.");
      return {title:full?t("Nuestro álbum","Our album"):t("Una para el refri","One for the fridge"),
        info,from:t("Mamá","Mom"),place:t("Mi cuarto","My room"),task:"visita" as const,
        badge:full?"✓":v.count+"/3",chapter:t("La visita","Mom’s visit"),
        action:full&&!race?t("Ver las fotos","See our photos"):t("Ver el refri","See the fridge")};
    }
    const title={bus:t("Ya llegué","I’m here"),cab:t("Por la ventanilla","Out the window"),
      friend:t("Te presento a mi mamá","Meet my mom"),family:t("Una con mamá","One with Mom")}[act];
    const info={bus:t("Estoy en la parada de Lafragua.","I’m at the Lafragua stop."),
      cab:t("¿Me llevas a ","Take me to ")+where+"?",
      friend:t("¿Me presentas a "+person+"?","Can I meet "+person+"?"),family:t("Pusieron un tripié en ","There’s a tripod at ")+where+"."}[act];
    const place=act==="bus"?"Lafragua":where;
    return {title,info,from:t("Mamá","Mom"),place,task:"visita" as const,badge:v.count+"/3",
      chapter:t("La visita","Mom’s visit"),action:act==="bus"?t("Ir por mamá","Pick up Mom"):t("Continuar la visita","Continue the visit")};
  }
  const room=readResidency();
  if (replied()) {
    const act=nextBlue(blue);
    const title={parcel:t("El paquete","The parcel"),press:t("El ojo chueco","The crooked eye"),
      last:t("La última del rollo","The last frame"),theatre:t("Tercera llamada","Places, please")}[act];
    const info={parcel:t("Ya llegó tu cámara. Mira debajo de la tapa.","Your camera’s here. Look under the lid."),
      press:t("Chelo ya tiene las tarjetas.","Chelo has the cards ready."),
      last:t("Vamos a probar el último truco.","Let’s try one last trick."),
      theatre:blue.paid?t("¿A quién le aparto una butaca?","Who gets the front row?"):t("¿Me ayudas con la función?","Help me with my show?")}[act];
    const place=act==="parcel"?"Foto Roma":act==="theatre"?"Donceles":"Santo Domingo";
    return {title,info,from:act==="theatre"?"Beba":act==="last"?"Chelo":t("Mamá","Mom"),place,task:"azul" as const,
      chapter:t("La cámara azul","Blue camera"),badge:t("Seguir","Next"),action:t("Continuar","Continue")};
  }
  const act=nextAct(room);
  const title={table:t("El primer lunes","Your first Monday"),show:t("La muestra de Inés","Inés’s show"),
    keys:t("La llave de arriba","The upstairs key"),home:room.wall?t("Un mensaje para mamá","A message for Mom"):t("Mi primera pared","My first wall")}[act];
  const info={table:"",show:t("¿Me echas la mano en Coyoacán?","Can you lend me a hand in Coyoacán?"),
    keys:t("Tengo algo para ti en el estudio.","I have something for you at the studio."),
    home:room.wall?t("¿Ya me puedes dar tu dirección?","Can you give me your address now?"):
      t("Te dejé una pinza azul. ¿Qué foto vas a colgar primero?","I left you a blue clip. Which photo goes up first?")}[act];
  return {title,info,from:act==="show"?"Inés":act==="home"&&room.wall?t("Mamá","Mom"):"Luz",place:act==="show"?"Coyoacán":"Foto Roma",
    task:"monday" as const,chapter:t("Lunes","Monday"),badge:t("Seguir","Next"),
    action:act==="table"?t("Mi primera sesión","My first shoot"):act==="home"?t("Subir a mi cuarto","Go to my room"):t("Continuar","Continue")};
}
