import { BICI } from "./index";

// A single, one-way lap of Avenida México from the west exit of Plaza
// Popocatépetl to the south entrance. Metres along the baked centreline.
const points = [
  [BICI.start.x, BICI.start.z], [-100,1374], [-126,1386], [-137,1394], [-168,1428],
  [-193,1462], [-254,1594], [-274,1644], [-300,1713], [-308,1733], [-327,1780],
  [-322,1796], [-316,1810], [-308,1821], [-298,1831], [-287,1839], [-278,1842],
  [-265,1844], [-248,1843], [-238,1842], [-227,1839], [-211,1834], [-195,1827],
  [-180,1817], [-158,1797], [-142,1782], [-126,1764], [-105,1731], [-68,1656],
  [-33,1535], [-28,1522], [-20,1494], [-16,1438], [-24,1382],
];
let length = 0;
const segments = points.slice(1).map(([endX, endZ], i) => {
  const [x, z] = points[i], s = length;
  const size = Math.hypot(endX - x, endZ - z);
  length += size;
  return { x, z, s, size, dx: (endX - x) / size, dz: (endZ - z) / size };
});

export function at(s: number) {
  const a = segments.find(a => s <= a.s + a.size) ?? segments[segments.length - 1];
  return { x: a.x + a.dx * (s - a.s), z: a.z + a.dz * (s - a.s), heading: Math.atan2(a.dx, a.dz) };
}

export function project({ x, z }: { x: number; z: number }) {
  let best = Infinity, s = 0;
  for (const a of segments) {
    const u = x - a.x, v = z - a.z;
    const along = Math.max(0, Math.min(a.size, a.dx * u + a.dz * v));
    const distance = (u - a.dx * along) ** 2 + (v - a.dz * along) ** 2;
    if (distance < best) { best = distance; s = a.s + along; }
  }
  return { s, offset: Math.sqrt(best) };
}

export const gates = [
  { s: 132, name: "Parras" }, { s: 278, name: "Laredo" },
  { s: 444, name: "Michoacán" }, { s: 602, name: "Chilpancingo" },
  { s: 860, name: "Teotihuacán" }, { s: 1080, name: "Popocatépetl" },
];
export const zone = 12, glide = 3, required = 4, seconds = 180;
