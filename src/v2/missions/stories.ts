import { fare, sprint } from "./rides";
import type { Lang } from "../../core/types";
import type { Point } from "../../core/navigation";
import { CAFE_STOP } from "../../turno/cafe/site";

export type Line = Record<Lang, string>;
export interface Stop extends Point {
  name: string;
  line: Line;
  seconds?: number;
  sight?: Point & { y: number };
}
export interface Story {
  id: "reforma" | "centro" | "roma" | "taxi" | "night";
  area: string;
  title: Line;
  character: string;
  invitation: Line;
  start: Point;
  // Crane start, crane end and fixed subject, in world space.
  shot: [[number, number, number], [number, number, number], [number, number, number]];
  opening: Line;
  stops: Stop[];
  ending: Line;
}

const say = (es: string, en: string): Line => ({ es, en });

// Pins sit on the approach lane. In particular, the westbound side of
// Álvaro Obregón is north of the median and 5 de Mayo runs east.
export const stories: Story[] = [
  {
    id: "reforma", area: "Reforma", character: "Lola Ríos",
    title: say("¡Se va Pétalo!", "Petal on the loose"),
    invitation: say("Atrapa el globo", "Catch the balloon"),
    start: { x: -42, z: 26 },
    shot: [[-85, 33, 30], [-62, 15, 49], [0, 19, 0]],
    opening: say("¡Mi ajolote! Se me soltó el globo más grandote del puesto.", "My axolotl! The biggest balloon on my cart just took off."),
    stops: [
      { name: "Ángel", x: 47, z: -15, seconds: 44,
        line: say("¡Por la derecha del Ángel! Alcanza el listón antes de que suba.", "Around the right of the Angel! Catch the ribbon before it rises.") },
      { name: "Ahuehuete", x: 394, z: -174, seconds: 92,
        line: say("¡Uy, se zafó! Va por Reforma, derechito al árbol de la glorieta.", "Oof, it slipped free! Straight up Reforma to the tree on the roundabout.") },
      { name: "Torres de Reforma", x: 618, z: -297, seconds: 67,
        line: say("¿Cómo que hay dos? ¡Pétalo se llevó al chiquito de la mano!", "There are two? Petal took the little one along for the ride!") },
      { name: "Cuauhtémoc", x: 874, z: -423, seconds: 72,
        line: say("Ya tengo al chico. ¡El grande va a saludar a Cuauhtémoc!", "Got the little one. The big one’s off to say hi to Cuauhtémoc!") },
      { name: "Reforma y París", x: 1100, z: -540, seconds: 69,
        line: say("¡Última vuelta! Agarra el moño, que el listón ya no aguanta.", "Last chance! Grab the bow. That ribbon’s about to give.") },
    ],
    ending: say("¡Los dos a salvo! Toma el chiquito. Ya se encariñó contigo.", "Both safe! Take the little one. It’s grown quite attached to you."),
  },
  {
    id: "centro", area: "Centro", character: "Nico Luna",
    title: say("¿Dónde está Miga?", "Where’s Crumb?"),
    invitation: say("Busca a una gata con tu cámara", "Find a cat through your lens"),
    start: { x: 2722, z: -847 },
    shot: [[2698, 52, -803], [2750, 22, -826], [2773, 24, -941]],
    opening: say("Mi abuela dibuja a su gata en cada postal. Me faltan cuatro para el álbum.", "Grandma draws her cat on every postcard. I’m four short of a full album."),
    stops: [
      { name: "Bellas Artes", x: 2771, z: -808, sight: { x: 2773, y: 30, z: -901 },
        line: say("Mira arriba, junto a la cúpula. Si la encuadras, la cámara dispara sola.", "Look up by the dome. Frame her and the camera takes the shot.") },
      { name: "Casa de los Azulejos", x: 2883, z: -857, sight: { x: 2890, y: 12, z: -839 },
        line: say("Ahora en la casa azul y blanca. A Miga le gustan las ventanas con vista.", "Now the blue and white house. Crumb likes a window with a view.") },
      { name: "La Profesa", x: 3272, z: -806, sight: { x: 3270, y: 21, z: -776 },
        line: say("¡Esa cola rayada es de otro gato! A ver quién anda por La Profesa.", "Those tail stripes belong to another cat! Check La Profesa.") },
      { name: "Catedral", x: 3573, z: -559, sight: { x: 3621, y: 46, z: -747 },
        line: say("Mi abuela por fin confesó. Adoptó otro. ¿Salen juntos en Catedral?", "Grandma finally confessed. She adopted a second cat. Both at the cathedral?") },
    ],
    ending: say("Miga y Bolillo. Con razón mi abuela compra el doble de atún.", "Crumb and Bun. So that’s why Grandma’s buying twice the tuna."),
  },
  {
    id: "roma", area: "Roma Norte", character: "Vera Solís",
    title: say("Un atole más", "One more cup"),
    invitation: say("Sirve atole por Álvaro Obregón", "Pour atole along Álvaro Obregón"),
    start: { x: 1238, z: 872 },
    shot: [[1305, 38, 868], [1268, 18, 887], [1184, 8, 892]],
    opening: say("Hoy cierro el puesto. ¿Me ayudas con la última ronda de atole?", "I’m closing the stand today. Help me serve one last round of atole?"),
    stops: [
      { name: "Frontera", x: 1222, z: 871,
        line: say("Primero uno de prueba. Hasta la rayita, que va bien caliente.", "A practice cup first. Right up to the line. It’s piping hot.") },
      { name: "Casa Lamm", x: 849, z: 950,
        line: say("Por la casona blanca, uno de guayaba para el del puesto de libros.", "Guava for the bookseller by the big white house.") },
      { name: "Tonalá", x: 553, z: 1009,
        line: say("En Tonalá, uno de chocolate. Me dejaron una llave en vez de propina.", "Chocolate on Tonalá. Someone left me a key instead of a tip.") },
      { name: "Insurgentes", x: 312, z: 1058,
        line: say("¡Es de un local! Todo el barrio cooperó. Uno de vainilla en Insurgentes.", "It’s a shop key! The whole block chipped in. Vanilla on Insurgentes.") },
      { name: "Valladolid", x: CAFE_STOP.x, z: CAFE_STOP.z,
        line: say("¡El del toldo de rayas, casi esquina con Valladolid! ¿Estrenamos con uno de canela?", "The striped awning just off Valladolid! How about cinnamon for our first cup?") },
    ],
    ending: say("Ya tengo café. Y tú, un gancho para tu taza. ¿La pintamos?", "I’ve got a café. You’ve got a hook for your mug. Want to paint it?"),
  },
  fare, sprint,
];
