import viewpoints from "./viewpoints.json";
import type { Place, Quality, Tier } from "./types";

const query = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
export const params = query;

function readSaved(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export const avatar = (query.get("who") ?? readSaved("cdmx-who")) === "estudiante" ? "estudiante" : "chavo";
export const orangeJacket = (query.get("shirt") ?? readSaved("cdmx-shirt")) === "orange";

export function pickQuality(): Quality {
  const mobile = matchMedia("(pointer: coarse)").matches && (typeof screen === "undefined" ? true : Math.min(screen.width, screen.height) < 900);
  const cores = navigator.hardwareConcurrency || 4;
  // iOS Safari and WebKit omit navigator.deviceMemory; never assume 8 GB on phones.
  const rawMemory = (navigator as { deviceMemory?: number }).deviceMemory;
  const memory = rawMemory ?? (mobile ? 2 : 8);
  const saved = query.get("q") ?? readSaved("cdmx-q");
  const tier = (["low", "medium", "high"].includes(saved ?? "")
    ? saved
    : mobile
      ? (cores >= 6 && memory >= 6 ? "medium" : "low")
      : cores >= 6 ? "high" : "medium") as Tier;
  const dpr = (typeof devicePixelRatio !== "undefined" && devicePixelRatio) || 1;
  const t = mobile
    ? {
        low: { pixelRatio: Math.min(dpr, 1), shadowSize: 1024, shadowRadius: 65, chunkRadius: 600, propRadius: 110, facadeSize: 512, traffic: 42, pedestrians: 48, post: false, ao: false, maxChunks: 12, maxLandmarks: 48, maxV2Landmarks: 4 },
        medium: { pixelRatio: Math.min(dpr, 1.15), shadowSize: 1024, shadowRadius: 85, chunkRadius: 750, propRadius: 150, facadeSize: 512, traffic: 60, pedestrians: 68, post: false, ao: false, maxChunks: 16, maxLandmarks: 64, maxV2Landmarks: 6 },
        high: { pixelRatio: Math.min(dpr, 1.25), shadowSize: 1024, shadowRadius: 100, chunkRadius: 950, propRadius: 200, facadeSize: 512, traffic: 78, pedestrians: 88, post: true, ao: false, maxChunks: 20, maxLandmarks: 80, maxV2Landmarks: 8 },
      }[tier]
    : {
        low: { pixelRatio: Math.min(dpr, 1), shadowSize: 1024, shadowRadius: 70, chunkRadius: 850, propRadius: 130, facadeSize: 512, traffic: 58, pedestrians: 68, post: false, ao: false },
        medium: { pixelRatio: Math.min(dpr, 1.35), shadowSize: 1536, shadowRadius: 95, chunkRadius: 1450, propRadius: 190, facadeSize: 512, traffic: 84, pedestrians: 108, post: true, ao: false },
        high: { pixelRatio: Math.min(dpr, 1.5), shadowSize: 2048, shadowRadius: 120, chunkRadius: 2100, propRadius: 280, facadeSize: 1024, traffic: 112, pedestrians: 152, post: true, ao: true },
      }[tier];
  return { tier, mobile, ...t };
}

// Orizaba, Roma Norte. Keep the Ángel as the first fast-travel destination.
export const OPENING = { x: 907.031, z: 1327.183, heading: .364 };

// Retain the sightline for drivers who park in a lane beside the walking spawn.
function facing(x: number, z: number, tx: number, tz: number) {
  return { x, z, heading: Math.atan2(tx - x, tz - z), target: { x: tx, z: tz } };
}

// Keep guidance at the entrance when fast travel uses a distant viewpoint.
// A 10 m arrival radius keeps guidance active inside the 75 m stamp area.
export const LANDMARK_ENTRANCES = new Map([
  ["torre_latinoamericana", { x: 2825.43, z: -767.81, radius: 10 }],
  ["torre_mayor", { x: -813.37, z: 267.98, radius: 10 }],
  ["castillo_chapultepec", { ...viewpoints.castillo_chapultepec, radius: 10 }],
  ["alberca_gimnasio_olimpico", { x: 1440.32, z: 7437.213, radius: 10 }],
  ["auditorio_nacional", { x: -2932.133, z: 232.9, radius: 10 }],
  ["estadio_ciudad_deportes", { x: -1004.273, z: 4827.427, radius: 10 }],
  ["facultad_arquitectura_unam", { x: -2077.907, z: 10552.14, radius: 10 }],
  ["mercado_lagunilla", { x: 3400.367, z: -1883.46, radius: 10 }],
  ["multifamiliar_cupa", { x: -495.027, z: 6144.6, radius: 10 }],
  ["plaza_toros_mexico", { x: -1384.92, z: 4904.28, radius: 10 }],
  ["torre_miyana_polanco", { x: -3361.24, z: -1449.32, radius: 10 }],
]);

// Headings use the game convention: +Z rotated by heading, so 0 looks south.
export const PLACES: Place[] = [
  { id: "angel", es: "Ángel de la Independencia", en: "Angel of Independence", sub: "Paseo de la Reforma", x: -54, z: 27, heading: 2.03 },
  { id: "torres", es: "Torres de Reforma", en: "Reforma Towers", sub: "Torre Mayor, BBVA y Reforma", x: -366, z: 188, heading: 4.89 },
  { id: "chapultepec", es: "Castillo de Chapultepec", en: "Chapultepec Castle", sub: "Bosque de Chapultepec", ...facing(viewpoints.castillo_chapultepec.x, viewpoints.castillo_chapultepec.z, -1513.71, 723.71) },
  { id: "mexico", es: "Parque México", en: "Parque México", sub: "Hipódromo Condesa", x: -150, z: 1640, heading: 3.4 },
  { id: "roma", es: "Roma Norte", en: "Roma Norte", sub: "Av. Álvaro Obregón", x: 1262, z: 893, heading: 1.79 },
  { id: "revolucion", es: "Monumento a la Revolución", en: "Monument to the Revolution", sub: "Plaza de la República", x: 1405, z: -919, heading: 3.47 },
  { id: "bellasartes", es: "Palacio de Bellas Artes", en: "Palace of Fine Arts", sub: "Alameda Central", x: 2714, z: -872, heading: 2.44 },
  { id: "zocalo", es: "Zócalo", en: "Zócalo", sub: "Catedral y Palacio Nacional", x: 3626, z: -560, heading: 3.01 },
  // Baked sidewalks, plaza and campus path. Aim along +Z rotated toward the catalogue anchor.
  { id: "polanco", es: "Polanco · Soumaya", en: "Polanco · Soumaya", sub: "Plaza Carso y Av. Masaryk", ...facing(-3886, -1444, -3879.22, -1512.30) },
  { id: "wtc", es: "WTC · Nápoles", en: "WTC · Nápoles", sub: "Insurgentes Sur y Polyforum", ...facing(-500, 3598, -650.14, 3579.59) },
  { id: "coyoacan", es: "Coyoacán Centro", en: "Coyoacán Centro", sub: "Plaza Hidalgo y San Juan Bautista", ...facing(548, 8604, 553.03, 8660.84) },
  { id: "unam", es: "CU · UNAM", en: "CU · UNAM", sub: "Biblioteca Central y Las Islas", ...facing(-2061, 10405, -2064.22, 10362.46) },
];
