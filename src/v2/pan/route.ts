import { localBest } from "../local-best";

// Inside corners keep consecutive stalls in a straight walkable line.
export const stops = [
  { x: 920.5, z: 751, yaw: -1.34, street: "Colima", who: "Luz", goods: "flowers", color: 0xec3467,
    es: "Flores", en: "Flowers", thanks: ["¡Te guardé un clavel!", "I saved you a carnation!"] },
  { x: 891, z: 627, yaw: -1.34, street: "Córdoba", who: "Memo", goods: "books", color: 0x308bcc,
    es: "Libros", en: "Books", thanks: ["¡Justo a tiempo para el receso!", "Just in time for my break!"] },
  { x: 1001.5, z: 599.5, yaw: -2.89, street: "Durango", who: "Inés", goods: "juice", color: 0xf97b16,
    es: "Jugos", en: "Juice", thanks: ["¡Con juguito sabe mejor!", "Even better with fresh juice!"] },
  { x: 1052, z: 810, yaw: 1.81, street: "Mérida", who: "Rafa", goods: "plants", color: 0x119d79,
    es: "Cactus", en: "Cacti", thanks: ["¡Me llegó el olor hasta acá!", "I could smell it from here!"] },
  { x: 944, z: 835, yaw: .22, street: "Tabasco", who: "Paz", goods: "coffee", color: 0x9151bc,
    es: "Café", en: "Coffee", thanks: ["¡El café va por mi cuenta!", "Coffee’s on me!"] },
] as const;
export type Stop = typeof stops[number];

export const seconds = 240;
export const reach = 8;
export const reward = (streak: number) => 100 + 25 * streak;

// Five orders yield 500–750 even points or 525–875 odd points before
// the time bonus. At least part of the first second elapses on the way.
const base = reward(0) * stops.length;
const perfect = stops.reduce((sum, _, i) => sum + reward(i + 1), 0);
const bonus = (seconds - 1) * 2;
export const { best, save } = localBest("cdmx-pan-v1", raw => {
  if (!/^\d{3,4}$/.test(raw)) return 0;
  const n = Number(raw);
  const first = n % 2 ? base + reward(1) - reward(0) : base;
  const last = n % 2 ? perfect : perfect - reward(stops.length) + reward(0);
  return n >= first && n <= last + bonus ? n : 0;
});
