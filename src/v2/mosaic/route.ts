import { localBest } from "../local-best";

export type Point = { x: number; z: number };

// Paved turns guide the compass, but only the three overlooks count. The kiosk
// sits off the parish pivot. The fountain is best seen from its south rim.
export const stops = [
  {
    via: [{ x: 458, z: 8654 }],
    at: { x: 530, z: 8655 }, look: { x: 552.5, z: 8660.7, y: 12 },
    es: ["San Juan Bautista", "Busca un sol de vidrio sobre el arco.", "Ocho círculos rodean el centro de la ventana.", "El rosetón"],
    en: ["San Juan Bautista", "Find a glass sun above the arch.", "Eight circles ring the center of the window.", "The rose window"],
  },
  {
    via: [{ x: 434, z: 8618 }],
    at: { x: 429.8, z: 8566.8 }, look: { x: 427.06, z: 8557.88, y: 3 },
    es: ["Fuente de los Coyotes", "Busca dos siluetas sobre el agua.", "Los coyotes miran a lados opuestos. Abajo hay flores.", "Los dos coyotes"],
    en: ["Fuente de los Coyotes", "Look for two shapes above the water.", "The coyotes face opposite ways. Flowers line the rim.", "The two coyotes"],
  },
  {
    via: [{ x: 444, z: 8575 }, { x: 479, z: 8584 }, { x: 521, z: 8645 }],
    at: { x: 531.95, z: 8656.48 }, look: { x: 539.49, z: 8646.57, y: 4.6 },
    es: ["Quiosco de Hidalgo", "Fíjate en la base del quiosco.", "Rombos de hierro sobre azulejos de cuatro pétalos.", "El quiosco"],
    en: ["Hidalgo bandstand", "Look at the foot of the bandstand.", "Iron diamonds above four-petal tiles.", "The bandstand"],
  },
] as const;

// Two, then three, then all four pieces start out of place. The cost of a
// perfect solution varies with the shuffle, so compare against its own minimum.
export function puzzle(index: number) {
  const initial = [0, 0, 0, 0];
  const bag = [0, 1, 2, 3];
  for (let n = 0; n < index + 2; n++) {
    const [piece] = bag.splice(Math.floor(Math.random() * bag.length), 1);
    initial[piece] = 1 + Math.floor(Math.random() * 3);
  }
  const turns = initial.slice();
  let clean = true, guided = false;
  return {
    turns,
    get guided() { return guided; },
    get solved() { return turns.every(n => n % 4 === 0); },
    get points() { return clean && !guided ? 150 : 100; },
    turn(i: number) {
      if (turns[i] % 4 === 0) clean = false;
      turns[i]++;
    },
    hint() { guided = true; },
    reset() {
      if (turns.some((v, i) => v !== initial[i])) clean = false;
      turns.splice(0, 4, ...initial);
    },
  };
}

export const { best, save } = localBest("cdmx-mosaic-v1",
  raw => /^(300|350|400|450)$/.test(raw) ? +raw : 0);
