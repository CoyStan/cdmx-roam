// Street trees in measured gaps between existing crowns. Each position is
// on a raised pavement, clear of bays, pedestrian entrances and road paint.
import { PROP, type Chunk } from "../core/types";

const { FRESNO, LAUREL, JACARANDA, LAMP } = PROP;
// Match the original kind and 2 cm coordinates within each tile. The
// street, foliage and pedestrian paths all read the same revised positions.
type Move = readonly [kind: number, fromX: number, fromZ: number, x: number, z: number];
const moved = new Map<number, readonly Move[]>([
  // Córdoba workshop and the roof tyre on Chiapas.
  [2*1024+2, [
    [LAUREL,1027.36,1288.26,1031.42,1277.4],
    [LAUREL,1044.4,1276.72,1041.86,1266.8],
    [FRESNO,1339.52,1458.3,1339.18,1466.08],
  ]],
  // Keep the turn at Nieves La Curva visible from Orizaba.
  [1*1024+3, [
    [FRESNO,978.88,1626.72,975.82,1615.54],
    [LAMP,980.58,1631.9,977.08,1621.2],
  ]],
]);
type Tree = readonly [x: number, z: number, form: number, size: number];
const trees: readonly Tree[] = [
  // Keep the fonda, the colibrí and the first turn in view.
  [923.68,1310.27,FRESNO,92], [916.63,1282.09,LAUREL,108],
  [910.99,1214.22,FRESNO,104],
  // Zacatecas. Leave room for the two narrow shop entrances.
  [941.12,1221.07,FRESNO,102], [959.74,1217.33,JACARANDA,106],
  [981.85,1200.4,LAUREL,93], [997.53,1197.25,FRESNO,112],
  [1043.45,1187.38,FRESNO,94], [1058.25,1184.84,LAUREL,116],
  [1073.87,1181.36,FRESNO,110], [1092.53,1177.77,JACARANDA,112],
  [1106.75,1187.34,FRESNO,99], [1123.76,1170.82,FRESNO,95],
  // Mérida. A break before the avenue reveals the moving Vocho.
  [1136.43,1161.39,FRESNO,90], [1132.3,1144.9,LAUREL,97],
  [1128.17,1128.41,FRESNO,109], [1123.31,1110.04,JACARANDA,102],
  [1119.91,1095.43,FRESNO,114], [1127.9,1074.87,LAUREL,100],
  [1119.85,1038.85,LAUREL,115], [1100.46,1010.59,JACARANDA,101],
  [1108.88,992.12,FRESNO,96], [1091.83,974.62,FRESNO,92],
  [1088.32,960.03,LAUREL,118], [1084.82,945.44,FRESNO,96],
  [1095.12,933.72,FRESNO,101],
  // Álvaro Obregón. The gap at Casa Lamm is a sightline for the portrait.
  [1042.63,904.22,FRESNO,111], [1019.16,909.25,LAUREL,95],
  [989.83,915.55,JACARANDA,98], [975.16,918.7,FRESNO,117],
  [948.79,924.28,LAUREL,119], [933.12,927.48,JACARANDA,109],
  [902.74,933.67,FRESNO,111], [867.47,940.86,FRESNO,100],
  [846.89,945.06,LAUREL,114], [818.49,951.42,JACARANDA,116],
  [792.06,956.96,FRESNO,115], [776.41,960.29,LAUREL,113],
];

const groups = new Map<number,Tree[]>();
for (const t of trees) {
  const id = Math.floor(t[0]/512)*1024 + Math.floor(t[1]/512);
  const patch = groups.get(id) ?? [];
  patch.push(t);
  groups.set(id, patch);
}

// Only the wood blocks a tyre or a foot. Walkers already give the roots
// a wider berth in their independent path finder.
export function romaTrunks(c: Chunk, x: number, z: number, add: (x: number, z: number, r: number) => void) {
  const patch = groups.get(c.cx*1024 + c.cz);
  if (!patch) return;
  for (const [tx,tz,kind,size] of patch) {
    if ((tx-x)**2 + (tz-z)**2 > 22**2) continue;
    add(tx, tz, (kind === JACARANDA ? .18 : .26) * size / 100);
  }
}

/** Run once on tile arrival. Extend only the four affected prop sections,
 * before landmark filtering, crowd paths, the shade map and both tree LODs. */
export function romaCanopy(c: Chunk) {
  const id = c.cx*1024 + c.cz, patch = groups.get(id), moves = moved.get(id);
  if (!patch && !moves) return;
  const d = c.data, first = d.pk.length, n = first+(patch?.length ?? 0);
  const buffer = new ArrayBuffer(n*7);
  const pp = new Int16Array(buffer,0,n*2), pk = new Uint8Array(buffer,n*4,n);
  const pr = new Uint8Array(buffer,n*5,n), ps = new Uint8Array(buffer,n*6,n);
  pp.set(d.pp); pk.set(d.pk); pr.set(d.pr); ps.set(d.ps);
  if (moves) for (const [kind,ax,az,x,z] of moves) {
    const u = Math.round((ax-c.x)*50), v = Math.round((az-c.z)*50);
    for (let i=0; i<first; i++) if (pk[i] === kind && pp[2*i] === u && pp[2*i+1] === v) {
      pp[2*i] = Math.round((x-c.x)*50);
      pp[2*i+1] = Math.round((z-c.z)*50);
      break;
    }
  }
  if (patch) for (let i=0; i<patch.length; i++) {
    const [x,z,kind,size] = patch[i], j = first+i;
    pp[2*j] = Math.round((x-c.x)*50);
    pp[2*j+1] = Math.round((z-c.z)*50);
    pk[j] = kind;
    pr[j] = (j*97 + c.cz*47) & 255;
    ps[j] = size;
  }
  Object.assign(d, { pp, pk, pr, ps });
}
