import type { Lang } from "../core/types";
import type { ShiftView } from "./hud";

// Keep turn directions short enough to read while watching the intersection.
const copy = {
  intro: ["Ayer llegué con mi cámara. Hoy reparto chilaquiles.",
          "Came here yesterday to take pictures. Today I’m delivering chilaquiles."],
  favor: ["Oye, don Beto dice que haces fotos. ¿Traes tu cámara?",
          "Beto says you’re a photographer. Got your camera with you?"],
  lined: ["Giro listo", "Turn set"],
  order: ["Casa Lamm", "Casa Lamm"],
  fare: ["Luz · $85 + propina", "Luz · $85 + tip"],
  tip: ["Propina", "Tip"],
  follow: ["Sigue al Vocho naranja", "Follow the orange Beetle"],
  moved: ["¡Me movieron! Voy en el Vocho naranja.",
          "Lost my spot! I’m in the orange Beetle."],
  call: ["¿Eres tú? ¡Pítame dos veces!", "Is that you? Honk twice!"],
  again: ["¡Otra vez!", "One more!"],
  answer: ["¡Ya te vi! Hasta acá huele a salsa.", "I see you! I can smell the salsa from here."],
  slowing: ["Luz se va a orillar", "Luz is pulling over"],
  stop: ["Frena junto al Vocho", "Stop beside the Beetle"],
  arrive: ["Acércate al Vocho", "Pull up to the Beetle"],
  parked: ["¡Aquí estoy! Traigo las intermitentes.", "I’m here! Look for my flashing lights."],
  blocked: ["Hazte un poquito para un lado para poder bajar.", "Pull over a bit so you can get off the bike."],
  waiting: ["Luz te espera", "Luz is waiting"],
  now: ["ahora", "now"],
  deliver: ["Entregar", "Hand over order"],
  handoff: ["¡Mis chilaquiles!", "My chilaquiles!"],
  paid: ["Pedido entregado", "Order delivered"],
  alreadyPaid: ["Ya cobraste este pedido", "You’ve already been paid for this order"],
  photoOffer: ["¡Gracias! ¿Me tomas una foto con mi vochito?", "Thanks! Get a shot of me with my Beetle?"],
  photoLate: ["Ya me rugían las tripas. ¿Me sacas una con el Vocho?", "My stomach was growling. Can you get me and the Beetle in one shot?"],
  photoSmooth: ["¡Ni una gota de salsa en la bolsa! ¿Me sacas una con el Vocho?",
                "You didn’t spill a drop! Get one of me with the Beetle?"],
  frame: ["Encuadrar", "Frame a photo"],
  photo: ["Arrastra para encuadrar", "Drag to frame your shot"],
  photoKeys: ["Arrastra o usa las flechas para encuadrar", "Drag or use the arrow keys to frame your shot"],
  photoFailed: ["No salió la foto. Inténtalo otra vez.", "Couldn't get the shot. Try again."],
  snap: ["Tomar foto", "Take photo"],
  saved: ["Luz y su Vocho", "Luz & her Beetle"],
  portfolio: ["Roma Norte · Foto 00", "Roma Norte · Frame 00"],
  temporary: ["Descárgala en Pausa antes de salir", "Download in Pause before leaving"],
  next: ["Se la paso a Foto Roma. Hoy corro en el Zócalo. ¿Te jalas?",
         "I’ll send it to Foto Roma. I’m racing at the Zócalo tonight. You in?"],
  lead: ["Ruta al Zócalo", "Route to Zócalo"],
  another: ["Hoy corro en el Zócalo. ¿Me sacas una al pasar por el café de Vera?",
            "I’m racing at the Zócalo tonight. Catch me driving past Vera’s café?"],
  barrido: ["Ir al café · 760 m", "Ride to café · 760 m"],
  invite: ["Foto Roma ↗", "Foto Roma ↗"],
  roam: ["Paseo libre", "Free roam"],
  reset: ["Volver a la ruta", "Back on route"],
  mount: ["Subir a la moto", "Get on the bike"],
  gas: ["Acelerar", "Accelerate"],
  gasTouch: ["Mantén Gas", "Hold Gas"],
  brake: ["Frenar", "Brake"],
  brakeTouch: ["Mantén Freno", "Hold Brake"],
  left: ["Gira a la izquierda", "Turn left"],
  right: ["Gira a la derecha", "Turn right"],
  tapLeft: ["Toca la flecha izquierda", "Tap the left arrow"],
  tapRight: ["Toca la flecha derecha", "Tap the right arrow"],
  pressLeft: ["Pulsa para girar a la izquierda", "Tap to turn left"],
  pressRight: ["Pulsa para girar a la derecha", "Tap to turn right"],
  straight: ["Sigue de frente", "Go straight"],
  finish: ["Destino", "Destination"],
  back: ["Da la vuelta", "Turn around"],
  here: ["Aquí", "Here"],
} as const;

export type ShiftLine = keyof typeof copy;
export const line = (key: ShiftLine, lang: Lang) => copy[key][lang === "en" ? 1 : 0];

// A rider who stopped short needs the same instruction above the street
// and above the pedals, even when the car is already close.
export function stopTitle(hint: ShiftView["hint"]) {
  return hint === "deliver" ? "waiting" : hint === "brake" ? "stop" : "arrive";
}
