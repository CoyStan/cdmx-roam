import { stories, type Line, type Story } from "../v2/missions/stories";

type Lead = { story: Story; message: Line };

// Reuse the actual story, including its approach lane and vehicle rules.
function invitation(id: Story["id"], es: string, en: string): Lead {
  return { story: stories.find(s => s.id === id)!, message: { es, en } };
}

const luz = invitation("night", "¿Una carrerita del Zócalo al Ángel?", "Race me from the Zócalo to the Angel?");
const vera = invitation("roma", "¿Me echas la mano con la última ronda de atole?", "Help me pour one last round of atole?");
const nico = invitation("centro", "¿Tú tomaste la del Vocho? ¿También retratas gatos?", "Did you take that Beetle photo? Do you do cats, too?");
const miga = invitation("centro", "¿Me ayudas a encontrar a Miga? Le encanta meterse en las fotos.", "Can you help me find Crumb? She’s always sneaking into photos.");
const lola = invitation("reforma", "¡Se me fue el globo de ajolote por Reforma!", "My axolotl balloon’s floating down Reforma!");
const tere = invitation("taxi", "¿Un taxi rosa para mi boda, por favor?", "A pink taxi for my wedding, please!");
const rematch = invitation("night", "¿La revancha? Ya tengo la cubeta.", "Rematch? I’ve got the bucket.");

/** These are suggestions for the journal. All five stories stay on the map. */
export function contactLeads(completed: ReadonlySet<string>, hasPhoto: boolean): readonly Lead[] {
  const leads = [luz, vera];
  if (hasPhoto) leads.push(nico);
  // The printed portrait is optional. Vera knows the family too, so
  // anyone who did her round can meet Nico and find the last two cards.
  else if (completed.has("roma")) leads.push(miga);
  if (completed.has("night")) leads.push(lola); // The race ends by her stand.
  if (completed.has("centro")) leads.push(tere); // Nico's grandmother.
  const next = leads.filter(({ story }) => !completed.has(story.id));
  return next.length ? next.slice(0, 3) : [rematch];
}

const greetings: Partial<Record<Story["id"], Line>> = {
  night: {
    es: "¡Ahora sí, sin chilaquiles! Vamos al Ángel. Quien pierda lava los dos coches.",
    en: "No chilaquiles this time! Race you to the Angel. Loser washes both cars.",
  },
  roma: {
    es: "Ya casi abro el café. ¿Me ayudas con la última vuelta de atole?",
    en: "The café’s nearly ready. Help me with one last atole run?",
  },
  centro: {
    es: "Vi tu foto del Vocho. Me faltan cuatro de Miga, la gata de mi abuela.",
    en: "I saw your Beetle photo. I need four pictures of Grandma’s cat, Crumb.",
  },
  reforma: {
    es: "¿Alcanzaste a Luz? ¡A ver si alcanzas mi globo de ajolote!",
    en: "You caught up with Luz? Try catching my axolotl balloon!",
  },
};

/** Called after a delivery. A skipped portrait must never become a story fact. */
export function callback(story: Story, hasPhoto: boolean): Line | undefined {
  if (story.id === "centro" && !hasPhoto) return;
  return greetings[story.id];
}
