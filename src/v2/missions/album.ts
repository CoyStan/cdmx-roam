import type { Line, Story } from "./stories";

const say = (es: string, en: string): Line => ({ es, en });

export const intro = say(
  "Soy Nico. Estoy haciendo cinco postales para mi abuela, una por misión.",
  "I’m Nico. I’m making five postcards for Grandma, one per mission.",
);

export const missionKey = say(
  "Busca misiones en el radar y el mapa",
  "Find missions on the radar and map",
);

export const postcards: Record<Story["id"], Line> = {
  reforma: say("En la postal de Lola dibujé dos globos. Uno no cabía.", "I drew both balloons on Lola’s card. One went off the edge."),
  centro: say("Pegué las cuatro fotos en una postal. Bolillo ya mordió una esquina.", "Four photos on one card. Bun already took a bite out of a corner."),
  roma: say("La postal de Vera huele a canela. Se me cayó el atole.", "Vera’s card smells like cinnamon. I spilled my atole."),
  taxi: say("La postal de mis abuelos va al centro del álbum. ¡Qué guapos!", "My grandparents get the center page. Look at those two!"),
  night: say("¡El Ángel salió con ruedas! Ahora quiero una de ustedes dos.", "The Angel’s got wheels! Now I want one of you two."),
};

export const finale = say(
  "Mi abuela dibujó a quien nos juntó en las cinco postales. ¡Mira, eres tú!",
  "Grandma drew the one who brought us together on all five cards. It’s you!",
);

const cards = Object.keys(postcards);
export function albumReady(done: ReadonlySet<string>) {
  return cards.every(id => done.has(id));
}
