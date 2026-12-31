import { line, type Line } from "../portfolio/copy";
import type { PrintId } from "./save";

type Memory = {remaining:number; message:Line};
// These are distance thresholds along each *remaining* route. The
// passenger can finish her anecdote even if the driver misses a turn.
export const memories:Record<PrintId, Memory[]>={
  vera:[
    {remaining:2640,message:line("¿Te conté que renté un cuarto aquí? También arriba de un negocio.",
      "Did I ever tell you I rented a room here? Above a shop, just like you.")},
    {remaining:2200,message:line("Era una panadería. A las cuatro de la mañana empezaba la batidora.",
      "It was a bakery. They turned on the mixer at four in the morning.")},
    {remaining:1760,message:line("Un día toqué para quejarme. Me dieron un mandil.",
      "One morning I knocked on the door to complain. They handed me an apron.")},
    {remaining:1260,message:line("Las primeras conchas me salieron durísimas. Tu abuela se comió dos.",
      "My first conchas were hard as rocks. Your grandma ate two.")},
    {remaining:830,message:line("Con lo de los domingos te compré la cámara azul. ¿A poco no sabías?",
      "My Sunday shifts paid for your little blue camera. You didn’t know?")},
    {remaining:355,message:line("A ver si Vera me cambia su receta del atole por la de las conchas. La buena.",
      "Maybe Vera will trade her atole recipe for my concha recipe. The good one.")},
  ],
  lola:[
    {remaining:1560,message:line("Una vez te compré un globo aquí. Uno rojo, de corazón.",
      "Once I bought you a balloon here. A red heart.")},
    {remaining:1180,message:line("Te lo amarré a la muñeca. A los dos minutos ya ibas sin globo.",
      "I tied it around your wrist. Two minutes later, no balloon.")},
    {remaining:830,message:line("Te enojaste cuando te quise comprar otro. «Mamá, lo estoy fotografiando».",
      "You got mad when I offered you another one. “Mom, I’m taking its picture.”")},
    {remaining:410,message:line("Revelamos doce fotos de puro cielo. En la última salió un puntito rojo.",
      "We got twelve prints of empty sky. And in the last one, a little red dot.")},
  ],
  tere:[
    {remaining:1180,message:line("A tu abuela le encantaba venir al cine por aquí. Ella me enseñó a colarme.",
      "Your grandma loved the movie theaters around here. She taught me to sneak in.")},
    {remaining:880,message:line("Entrábamos con un boleto. Me decía «camina como si trabajaras aquí».",
      "Two of us, one ticket. “Walk like you work here,” she’d say.")},
    {remaining:520,message:line("Años después me enteré. El de la entrada era mi tío Memo.",
      "I found out years later. The man at the door was my uncle Memo.")},
    {remaining:240,message:line("Si Tere conoció a tu abuela, no me vayas a quemar. Tú no sabes nada.",
      "If Tere knew your grandma, don’t give me away. You know nothing.")},
  ],
};

const traffic:Record<PrintId,Line>={
  vera:line("Ahorita avanza la fila. ¿Me convidas un traguito del atole de Vera?",
    "Traffic will move soon. Save me a sip of Vera’s atole?"),
  lola:line("Ya mero avanzamos. A ver quién ve primero al Ángel.",
    "Traffic will clear soon. Let’s see who spots the Angel first."),
  tere:line("Ahorita avanza la fila. Tu abuela diría que es día de estreno.",
    "This line will move soon. Your grandma would think it was opening night."),
};

// Each aside belongs to the memory immediately before it. On a clear
// road the next part of the story takes precedence and the aside expires.
const asides={
  vera:{after:4,message:line("La segunda concha la remojó en el café. Me hice la que no vi.",
    "She dunked the second one in her coffee. I pretended not to notice.")},
  lola:{after:3,message:line("Y yo, a media banqueta, pidiéndole al globo que no se moviera.",
    "There I was on the sidewalk, asking the balloon to hold still.")},
  tere:{after:3,message:line("Nos guiñaba un ojo. Mi mamá decía que le había entrado una basurita.",
    "He’d wink at us. Mom said he had dust in his eye.")},
};
const ask=line("Me dormí todo el camino en el camión. ¿Me avisas cuándo sacar la foto?",
  "I slept the whole bus ride here. Tell me when to take a picture?");
const title=line("«Tu ciudad por mi ventanilla». ¿Qué tal el título para la foto?",
  "“Your City Through My Window.” How’s that for a title?");

export function cabStory(id:PrintId,hasPhoto:boolean) {
  const route=memories[id],aside=asides[id];
  const opening=hasPhoto?
    line("Todavía tengo la del otro viaje. Tú dime si quieres que la cambie.",
      "I kept the shot from our last ride. Say the word if you want a new one."):
    line("Tú maneja. Cuando veas algo bonito, dime y le tomo una foto.",
      "You drive. Tell me when you see something pretty and I’ll take the picture.");
  let next=0,age=0,quiet=0,last=Infinity;
  let queueUsed=false,trafficHeard=false,asideHeard=false,photoHeard=false;
  return {
    opening,
    tookPhoto(current?:Line) {
      hasPhoto=true;
      return !current || current===opening || current===ask;
    },
    /** Keep street order even through reroutes. A long red light can bring
     * one memory forward, with the last one reserved for the actual arrival. */
    tick(dt:number,remaining:number|undefined,queuedFor:number,busy:boolean):{message:Line;seconds?:number}|undefined {
      age+=dt;
      if (!queuedFor) queueUsed=false;
      if (busy) {quiet=0;return;}
      quiet+=dt;
      const beat=route[next];
      if (!beat || remaining===undefined || remaining<=90) return;
      const gap=remaining-beat.remaining;
      const longPause=quiet>=25 && age>=75 && next>0 && remaining<=last+80;
      const early=longPause && queuedFor>=5 && !queueUsed && gap<=410 && next<route.length-1;
      if (age>9 && (gap<0 || early)) {
        if (early) queueUsed=true;
        next++;last=remaining;quiet=0;
        return beat;
      }
      if (queueUsed) return;
      if (queuedFor>=7 && !trafficHeard) {
        trafficHeard=queueUsed=true;quiet=0;
        return {message:traffic[id],seconds:6};
      }
      // Leave enough road before the next cue for an unhurried answer.
      if (!longPause || gap<195 || age<110 || quiet<30) return;
      if (!asideHeard && next===aside.after) {
        asideHeard=true;queueUsed=queuedFor>0;quiet=0;
        return aside;
      }
      if (!photoHeard && age>=135 && quiet>=38) {
        photoHeard=true;queueUsed=queuedFor>0;quiet=0;
        return {message:hasPhoto?title:ask};
      }
    },
  };
}
