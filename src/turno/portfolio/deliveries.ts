import { line, type Line } from "./copy";

export type Contract = "atole" | "negative";

type Errand = {
  name: Line;
  sender: string;
  brief: Line;
  moving: Line;
  goal: Line;
  bonus: Line;
  arrived: Line;
  rough: Line;
  perfect: Line;
};

export const errands: Record<Contract, Errand> = {
  atole: {
    name: line("Hasta la rayita", "To the brim"),
    sender: "Vera Solís",
    brief: line("¿Le llevas su atole a Lola al Ángel? Es de guayaba, el que le gusta.",
      "Can you get this atole to Lola at the Angel? Guava’s her favorite."),
    moving: line("Frena antes de girar", "Brake before you turn"),
    goal: line("Lola · Ángel", "Lola · The Angel"),
    bonus: line("Si llega a la rayita, hay propina.", "Keep it up to the line for a tip."),
    arrived: line("Detente junto a Lola para darle el atole.",
      "Stop by Lola to hand her the atole."),
    rough: line("Lola me pidió una servilleta. ¡Se le pegó el globo al vaso!",
      "Lola asked for a napkin. Her balloon’s stuck to the cup!"),
    perfect: line("Dice Lola que llegó a la rayita. ¡Hasta el globo pidió un traguito!",
      "Lola says it came right up to the line. Even her balloon wanted a sip!"),
  },
  negative: {
    name: line("El cuadro de al lado", "The next frame"),
    sender: "Tere Luna",
    brief: line("¿Me llevas esta foto a Foto Roma? Nico anda buscando el negativo.",
      "Can you take this print to Foto Roma? Nico’s looking for the negative."),
    moving: line("Ya van a imprimir", "Catch the next print run"),
    goal: line("Foto Roma · Orizaba", "Foto Roma · Orizaba"),
    bonus: line("Extra si llegas a tiempo con el negativo.",
      "Bonus for getting the negative there in time."),
    arrived: line("Detente en Foto Roma para entregar el sobre.",
      "Stop at Foto Roma to drop off the envelope."),
    rough: line("Ya escanearon mi foto. Esas dos manchitas somos nosotros. Me gusta así.",
      "They scanned my print. Those two little blurs are us. I like it that way."),
    perfect: line("¡A tiempo! En la de al lado salimos claritos. Y en el espejo del taxi, mi mamá.",
      "Just in time! We’re in focus in the next shot. That’s my mother in the cab mirror."),
  },
};

// The strip adds a discovery even if the player misses the print run.
// Keep the wedding a surprise for anyone who hasn’t driven Tere’s cab.
export const taxi = {
  incoming: line("¡Nico encontró el negativo! Te espera más adelante en un taxi rosa.",
    "Nico found the film! He’s waiting up ahead in a pink taxi."),
  collection: line("Frena junto al taxi rosa. Aquí tengo la tira de negativos.",
    "Stop by the pink taxi. I’ve got the film right here."),
  collected: line("¡Hay otra foto en la tira! Llévala a Foto Roma.",
    "There’s another frame on the strip! Get it to Foto Roma."),
  missed: line("Puedes volver por la tira o seguir. En Foto Roma también escanean fotos.",
    "Go back for the film or keep going. Foto Roma can scan my print, too."),
  late: line("Salió en la siguiente tanda. Mira, en el espejo del taxi se ve mi mamá.",
    "It made the next batch. Look, that’s my mother in the cab mirror."),
};

export const keys = {
  offer: line("Te cambio la moto por una copia firmada y lo que debo en el taller. ¿Trato?",
    "Cover the repair bill and sign a print for me. The scooter’s yours. Deal?"),
  owned: line("La moto ya es tuya", "The scooter’s yours"),
  thanks: line("Guarda el duplicado. ¡Un día esta foto con tu firma va a valer un dineral!",
    "Keep the spare key. One day this signed print’s going to be worth a fortune!"),
};

export const dedications = {
  vera: [
    line("Se la voy a colgar al taller. A ver si así se acuerdan de desayunar.",
      "This one’s going up in the shop. Maybe they’ll remember to eat breakfast."),
    line("¡Don Beto! Me enseñó a cambiar una llanta cuando yo apenas alcanzaba los pedales.",
      "Beto! He taught me to change a tire when I could barely reach the pedals."),
  ],
  lola: [
    line("Pétalo va a viajar en el Vocho. Le guardé un lugar en la visera.",
      "Petal’s riding in the Beetle. I saved him a spot on the sun visor."),
    line("¡Lola y Pétalo! Le llevo una copia. A ver si ahora sí se deja poner en su puesto.",
      "Lola and Petal! I’ll make her a copy. Maybe she’ll finally put one of herself on the stand."),
  ],
  tere: [
    line("¿Viste cómo estacionó Tere? Ni medio palmo entre la llanta y la banqueta.",
      "See how Tere parked? There’s barely an inch between the tire and the curb."),
    line("¡Hasta acá se oye la risa de Tere! Esta va en el tablero del Vocho.",
      "I can hear Tere laughing from here! This is going on the Beetle’s dashboard."),
  ],
};

// These short texts are tied to the streets on the trip. They explain why
// these particular neighbours would go out of their way for one another.
export const onTheWay = {
  cups: line("A Lola le aparto el de guayaba. Fue mi primera clienta cuando vendía en bici.",
    "The guava one’s for Lola. She was my first customer back when I sold atole off my bike."),
  swap: line("¡Vera no me acepta ni un peso! Dile que el sábado le llevo globos para el puesto.",
    "Vera won’t take my money! Tell her I’ll bring balloons for the stand on Saturday."),
  bow: line("Ese taxi me duró veinte años. En la foto sale hasta el moñito del espejo.",
    "I drove that cab for twenty years. Even the little bow on the mirror is in focus."),
  taxi: line("Tuve ese taxi veinte años. Un sábado le puse moño y me fui a casar.",
    "I drove that taxi for twenty years. One Saturday I tied a bow on it and went to get married."),
  camera: line("Mi mamá me prestó su cámara ese día. Aún trae su nombre abajo, en barniz rojo.",
    "Mom lent me her camera that day. Her name’s still on the bottom in red nail polish."),
  scanned: line("Si no alcanza a salir hoy, me espero. Ya llevo medio siglo esperando ver bien esa foto.",
    "Tomorrow’s fine, too. I’ve waited half a century for a good look at that photo."),
};
