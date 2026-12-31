import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshStandardMaterial, SRGBColorSpace } from "three";
import { dress, env } from "../core/env";
import type { Game } from "../core/types";
import { installRoof } from "./monday/roof";
import { createFonda } from "./fonda";
import { FONDA } from "./fonda-site";
import { LUCERO, luceroGeometry, paintLucero } from "./market-detail";
import { doors, film, prints, studioDisplay } from "./studio";
import { newspaper } from "./pie/display";
import { sundayStalls } from "./aguas/after";
import { VERA_CAFE } from "./cafe/site";

type Brush = CanvasRenderingContext2D;
const blue = "#163d74", ink = "#132640", cream = "#fff0be", gold = "#ffc045", coral = "#e65339";

function paint(c: Brush, color: string, path: string) {
  c.fillStyle = color;
  c.fill(new Path2D(path), "evenodd");
}
function dot(c: Brush, color: string, x: number, y: number, radius: number) {
  c.beginPath();
  c.arc(x, y, radius, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
}

// Cut the letters individually so the shop can open before fonts load.
function studio(c: Brush) {
  c.fillStyle = blue;
  c.fillRect(0, 0, 1024, 112);
  c.strokeStyle = gold;
  c.lineWidth = 3;
  c.strokeRect(9, 8, 1006, 96);
  const letters: Record<string, string> = {
    F: "M3 0H67L64 17H25V29H56L54 45H25V72H3Z",
    O: "M36 -1Q69 -1 69 28V45Q69 73 35 73Q2 73 2 45V28Q2 -1 36 -1M35 15Q24 15 24 28V45Q24 57 35 57Q47 57 47 45V28Q47 15 35 15",
    T: "M0 0H70V18H46V72H24V18H0Z",
    R: "M3 0H42Q68 0 68 22Q68 39 53 42L71 72H46L30 46H25V72H3ZM25 15V32H36Q46 32 46 23Q46 15 36 15Z",
    M: "M2 72V0H24L37 33L49 0H71V72H52V35L40 61H32L20 35V72Z",
    A: "M0 72L22 0H51L72 72H49L46 59H25L21 72ZM28 44H43L36 16Z",
  };
  for (let i = 0; i < 8; i++) {
    const shape = letters["FOTOROMA"[i]];
    c.save();
    c.translate((i < 4 ? 133 : 579) + 79 * (i % 4), 17 + Math.sin(i * 3.8));
    c.transform(1, -.021, -.115, 1, 0, 0);
    c.translate(4, 6);
    paint(c, coral, shape);
    c.translate(-4, -6);
    paint(c, cream, shape);
    c.restore();
  }
  // The lens echoes the three circles printed on the breakfast bag.
  paint(c, gold, "M458 36H484L492 24H528L536 36H560V87H458ZM464 26H479V33H464Z");
  dot(c, ink, 509, 61, 29);
  dot(c, coral, 509, 61, 24);
  dot(c, cream, 509, 61, 18);
  dot(c, ink, 509, 61, 13);
  dot(c, cream, 504, 56, 5);
  paint(c, cream, "M552 12L556 22L568 25L556 28L552 38L549 28L538 25L549 22Z");
  c.textAlign = "center";
  c.font = "bold 17px sans-serif";
  for (const x of [69, 951]) {
    c.fillStyle = cream;
    c.fillText(x < 512 ? "REVELADO" : "RETRATOS", x, 61, 94);
    for (const y of [34, 78]) {
      c.fillStyle = gold;
      c.fillRect(x - 40, y - 1, 80, 2);
      c.fillRect(x, y - 4, 1, 8);
      dot(c, gold, x, y, 4);
    }
  }
}

// Read the contact sheet from the near end of the gate towards Zacatecas.
// The bird brakes, lifts its wings and hovers at the flower in the last frame.
function colibri(c: Brush, frame: number) {
  c.save();
  c.translate(16 + frame * 336, 158);
  c.beginPath();
  c.rect(0, 0, 320, 312);
  c.clip();
  c.fillStyle = ["#299c95", "#be5270", "#e88337"][frame];
  c.fillRect(0, 0, 320, 312);
  dot(c, ["#ffae33", "#ffbd45", "#ffd066"][frame], 141, 128, 113);
  // Prickly pear pads and a bloom below the flight path.
  paint(c, "#175261", "M-5 312V168Q49 155 48 218C98 155 145 235 83 250Q147 244 133 312ZM246 312Q202 280 213 252Q244 249 261 285Q250 220 300 209L291 263Q303 245 325 242V319Z");
  paint(c, "#4eae81", "M0 312V229Q41 231 41 277Q69 218 99 258Q106 288 62 293L86 312ZM277 312Q280 268 329 265V314Z");
  paint(c, "#9f224a", "M40 201Q-2 181 4 142L26 155Q17 130 31 115L51 141Q59 112 80 106L77 143L99 138Q92 178 40 201");
  paint(c, "#fc5963", "M42 189Q4 148 16 147L42 162L34 129L56 151L75 115L67 160L92 144Q83 172 42 189");
  dot(c, cream, 63, 151, 10);

  // Far wing, the long forked tail, then the turquoise breast and ruby gorget.
  c.translate(148 - 13 * frame, 123 + frame * 8);
  c.rotate([-.13, .19, .46][frame]);
  paint(c, ink, [
    "M29 42Q-12 -18 25 -105Q49 -25 56 27Z",
    "M33 25Q55 -60 139 -96L88 -12L62 32Z",
    "M30 39Q101 0 186 29Q120 56 70 67Z",
  ][frame]);
  paint(c, ink, "M53 55L134 144L83 114L95 154L32 75Z");
  paint(c, "#067e85", "M45 62L111 127L71 103L80 128Z");
  paint(c, ink, "M-86 17L-14 -1C-6 -33 29 -27 39 0Q83 21 78 90Q-2 77 -11 11Z");
  paint(c, "#159e95", "M-9 0Q4 -34 35 0L54 23L34 55Q13 40 9 5Z");
  paint(c, cream, "M-4 11Q27 17 37 40L67 80Q12 66 -4 11");
  paint(c, "#e63350", "M-5 9L23 16L35 36L13 47Q3 34 -5 9");
  dot(c, ink, 8, -1, 7);
  dot(c, cream, 6, -3, 3);
  // Near wing changes silhouette at each exposure.
  c.translate(39, 33);
  c.rotate([-.57, .22, 1.19][frame]);
  paint(c, ink, "M-4 13Q16 -57 132 -76L91 -34L110 -39L75 -9L88 -9Q45 24 -4 13");
  paint(c, "#1cb5a0", "M4 8Q27 -46 111 -65L51 -22L80 -32L39 -4L61 -9Q28 8 4 8");
  paint(c, "#93d7a2", "M10 1Q40 -45 98 -59L54 -35Z");
  c.restore();
}

function artwork(small: boolean) {
  const sheet = document.createElement("canvas");
  sheet.width = small ? 512 : 768;
  sheet.height = sheet.width;
  const c = sheet.getContext("2d", { alpha: false })!;
  c.scale(sheet.width / 1024, sheet.height / 1024);
  c.fillStyle = ink;
  c.fillRect(0, 0, 1024, 1024);
  studio(c);
  for (let i = 0; i < 3; i++) colibri(c, i);
  c.fillStyle = "#e9c587";
  for (let x = 17; x < 1010; x += 36) {
    c.fillRect(x, 130, 18, 14);
    c.fillRect(x, 483, 18, 14);
  }
  // The rolling door's ribs continue through the paint. Dry-brush marks
  // and flecks stay in the texture, stable through camera movement and mipmaps.
  for (let x = 0; x < 1024; x += 21) {
    c.fillStyle = "rgba(15,16,38,.16)";
    c.fillRect(x, 118, 4, 394);
    c.fillStyle = "rgba(255,235,173,.12)";
    c.fillRect(x + 4, 118, 2, 394);
  }
  let seed = 11672;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  for (let i = 0; i < 1600; i++) {
    c.fillStyle = i % 2 ? cream : ink;
    c.globalAlpha = i < 300 ? .055 : .24;
    c.fillRect(random() * 1024, random() * 512, random() * (i < 300 ? 95 : 6), random() * 3 + 1);
  }
  paintLucero(c);
  const map = new CanvasTexture(sheet);
  map.colorSpace = SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = small ? 4 : 8;
  return { map, display: studioDisplay(c, map) };
}

type Point = [number, number, number];
function walls() {
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  function quad(a: Point, b: Point, c: Point, d: Point, top: number, bottom: number, x = 0, right = 1024) {
    const i = vertices.length / 3;
    vertices.push(...a, ...b, ...c, ...d);
    uv.push(x/1024, bottom/1024, right/1024, bottom/1024, right/1024, top/1024, x/1024, top/1024);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // Left and right ends of the street-facing walls in c_1_2, in metres.
  function wall(x: number, z: number, rightX: number, rightZ: number) {
    const length = Math.hypot(rightX - x, rightZ - z);
    const u = (rightX - x) / length, v = (rightZ - z) / length;
    return (s: number, y: number, out: number): Point => [x + s*u - out*v, y, z + s*v + out*u];
  }
  // The fascia wraps back over the 42 cm cornice above the studio windows.
  const p = wall(886.38, 1216.34, 898.4, 1213.56);
  const l = .53, r = 11.81, low = 2.45, high = 3.67;
  const a = p(l, low, .46), b = p(r, low, .46), c = p(r, high, .46), d = p(l, high, .46);
  const e = p(l, low, 0), f = p(r, low, 0), h = p(r, high, 0), j = p(l, high, 0);
  quad(a, b, c, d, 1, 111);
  quad(d, c, h, j, 114, 118);
  quad(e, f, b, a, 114, 118);
  quad(e, a, d, j, 114, 118);
  quad(b, f, h, c, 114, 118);
  function pane(left: number, right: number, bottom: number, top: number, region: readonly number[]) {
    const [x,y,u,v] = region;
    quad(p(left,bottom,.04), p(right,bottom,.04), p(right,top,.04), p(left,top,.04), y,v,x,u);
  }
  pane(.88,3.18,.71,1.985,prints);
  pane(4.04,6.02,.16,2.23,doors);
  pane(10.11,12.31,.71,1.985,film);
  // Only the corrugated gate on the first Narvarte bay, clear of the
  // apartment entrance and the glass-block pier at either side.
  const gate = wall(908.68, 1235.56, 912.04, 1249.5);
  quad(gate(2.85, .24, .025), gate(8.64, .24, .025), gate(8.64, 2.52, .025), gate(2.85, 2.52, .025), 119, 511);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

type Detail = {update(dt:number):void;dispose():void};
function district(g:Game,x:number,z:number,radius:number,load:()=>Promise<(g:Game)=>Detail>) {
  let resident:Detail|undefined, waiting=false, dead=false, retry=0;
  const distance=()=> (g.focus.x-x)**2+(g.focus.z-z)**2;
  const far=(radius+40)**2;
  return {
    update(dt:number) {
      if (dead) return;
      const d=distance();
      if (!resident && !waiting && d<radius**2 && (retry-=dt)<=0) {
        waiting=true;
        void load().then(create=>{
          if (!dead && distance()<far) resident=create(g);
        }).catch(()=>{retry=15;}).finally(()=>{waiting=false;});
      }
      if (resident && d>far) {resident.dispose(); resident=undefined;}
      resident?.update(dt);
    },
    dispose() { dead=true; resident?.dispose(); resident=undefined; },
  };
}

/** Each block uses one opaque mesh with the same painted sheet and haze.
 * Street art stays in place independent of the rider's active mission. */
export function createCorridor(g: Game, prepareProp?: (mesh: Mesh) => void, busy?: () => boolean) {
  const roof = installRoof(g);
  const rack=newspaper(g);
  const stalls=sundayStalls(g);
  const small = g.quality.mobile || g.quality.tier === "low";
  const { map, display } = artwork(small);
  const paint = dress(new MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0xffedc8, roughness: .84,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  const mesh = new Mesh(walls(), paint);
  mesh.receiveShadow = true;
  mesh.name = "Foto Roma · El vuelo del colibrí";
  const displayCase = new Mesh(luceroGeometry(), paint);
  displayCase.name = "Zacatecas · Piñatas El Lucero";
  displayCase.position.set(LUCERO.x, 0, LUCERO.z);
  displayCase.rotation.y = LUCERO.heading;
  displayCase.receiveShadow = displayCase.castShadow = true;
  g.scene.add(mesh, displayCase);
  // The corner stays open on foot and through a skipped or replayed ride.
  // Build it before the title's shader pass and retire it with the block.
  let stand: ReturnType<typeof createFonda> | undefined;
  const palace=district(g,2772.52,-941.15,245,async()=>(await import("./visita/palacio")).createPalacio);
  const stop=district(g,1492.08,-849.32,185,async()=>(await import("./visita/lafragua")).createLafragua);
  const market=district(g,3399.7,-1880,185,async()=>(await import("./pie/mercado")).createMercado);
  const campus=district(g,-2059,10430,185,async()=>(await import("./pie/islas")).createIslas);
  const cafe=district(g,VERA_CAFE.x,VERA_CAFE.z,150,async()=>{
    const {holdShop}=await import("./cafe/street");
    return world=>holdShop(world,prepareProp);
  });
  function update(dt = 0) {
    const { x, y, z } = g.camera.position;
    const loaded = g.chunks.list.has("1,2");
    const d2 = (g.focus.x - FONDA.x)**2 + (g.focus.z - FONDA.z)**2;
    if (!stand && loaded && d2 < 135**2) stand = createFonda(g, prepareProp, busy);
    if (stand && (!loaded || d2 > 180**2)) {
      stand.dispose();
      stand = undefined;
    }
    stand?.update(dt);
    mesh.visible = (x-901)**2 + (z-1228)**2 + y*y < 175**2 && loaded;
    roof.update(mesh.visible,dt);
    rack.update(dt,mesh.visible);
    stalls.update(dt);
    palace.update(dt);
    market.update(dt);
    campus.update(dt);
    cafe.update(dt);
    stop.update(dt);
    displayCase.visible = (x-LUCERO.x)**2 + (z-LUCERO.z)**2 + y*y < 185**2 && g.chunks.list.has("2,2");
    display.visit(mesh.visible && g.mode !== "title");
    if (mesh.visible || displayCase.visible) paint.emissiveIntensity = .026 + .19 * env.uNight.value;
  }
  update();
  return {
    name: "corridor", update,
    dispose() {
      palace.dispose();
      market.dispose();
      campus.dispose();
      cafe.dispose();
      stop.dispose();
      roof.dispose();
      rack.dispose();
      stalls.dispose();
      stand?.dispose();
      display.dispose();
      mesh.removeFromParent();
      mesh.geometry.dispose();
      displayCase.removeFromParent();
      displayCase.geometry.dispose();
      paint.dispose();
      map.dispose();
      map.image.width = map.image.height = 0;
    },
  };
}
