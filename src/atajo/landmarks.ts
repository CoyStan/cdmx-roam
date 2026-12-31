// Permanent shops in Roma. The event owns the markings on the road.
import { Color, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Texture } from "three";
import { asset } from "../core/asset";
import { env } from "../core/env";
import type { Game } from "../core/types";
import { furnitureMaterial } from "../world/furniture-material";
import { CAT, Kit } from "../world/furniture-models";

declare module "../core/types" {
  interface Game {
    tireShopBlocked?(x: number, z: number, radius: number): boolean;
  }
}

// Tile 2,2. The two faces of building 59401 meet here. Its first cornice
// is at 5.25 m and the raised pavement is at 0.15 m on both streets.
const fork = { x: 1048.68, z: 1280.14, angle: Math.atan2(-10.22, 2.44) };
const turn = Math.atan2(1.08, 5.02) - fork.angle;
const shop = { x: 1350, z: 1461.15, angle: -2.54 };
const pine = 0x08483f, jade = 0x137261, yolk = 0xffb91c, clay = 0xc94828;
const ochre = 0xe2851a, cream = 0xffeac1, stone = 0xb6a993, shadow = 0x171c21;
const rubber = 0x292b30, steel = 0x737670, iron = 0x303c3e;
const { TRIM, METAL, WARM } = CAT;
const signWidth = 8.86, signX = -4.79;

// Turn just the new vertices. Both street fronts, and each complete
// wheel with its tread and sidewalls, stay in a single furniture draw.
function place(p: Kit, first: number, x: number, y: number, z: number, yaw: number, pitch = 0) {
  const s = Math.sin(yaw), c = Math.cos(yaw), a = Math.sin(pitch), b = Math.cos(pitch);
  for (const v of [p.pos, p.nor]) {
    const points = v === p.pos;
    for (let i = first; i < v.length; i += 3) {
      const u = v[i], h = v[i+1]*b-v[i+2]*a, d = v[i+1]*a+v[i+2]*b;
      v[i] = u*c+d*s + (points ? x : 0);
      v[i+1] = h + (points ? y : 0);
      v[i+2] = d*c-u*s + (points ? z : 0);
    }
  }
}

function pennant(p: Kit, x: number, y: number, z: number, width: number, height: number, hex: number) {
  const c = new Color(hex);
  for (const side of [-1,1]) {
    const n = p.pos.length/3;
    p.pos.push(x-width/2,y,z, x+width/2,y,z, x+.045,y-height,z+.055);
    for (let i=0; i<3; i++) {
      p.nor.push(0, 0, 127*side);
      p.tone.push(Math.sqrt(c.r)*255, Math.sqrt(c.g)*255, Math.sqrt(c.b)*255, TRIM);
    }
    p.idx.push(n,n+1,n+2);
  }
}

// Querétaro face, around the corner from the hand-painted wall.
function garage(p: Kit) {
  const i = p.pos.length;
  p.box(2.56,2.49,.033,5.12,4.99,.09,stone)
    .box(2.56,1.96,.096,4.42,3.92,.08,shadow)
    .box(2.56,4.36,.12,4.92,.88,.25,pine)
    .box(2.56,4.02,.26,4.94,.07,.04,yolk)
    .box(2.56,4.885,.22,5.18,.19,.47,cream,TRIM)
    .box(2.56,3.82,.235,4.51,.21,.32,iron,METAL)
    .box(2.56,3.67,.26,2.9,.074,.09,cream,WARM)
    .box(2.56,3.07,.167,4.31,1.12,.045,iron,METAL)
    .box(2.56,2.49,.195,4.37,.082,.093,steel,METAL);
  for (const x of [.165,4.955]) {
    p.box(x,1.95,.125,.32,3.9,.269,pine,TRIM)
      .box(x,.47,.14,.34,.94,.289,jade)
      .box(x,1,.14,.34,.09,.289,yolk);
  }
  // A hanging enamel medallion repeats the yellow flash beyond the corner.
  p.box(.56,4.64,1.24,.085,.083,2.17,iron,METAL)
    .pipe([[.56,4.07,.24],[.56,4.62,1.14]],.041,.041,6,iron,METAL);
  for (const z of [1.36,1.86]) p.box(.56,4.46,z,.045,.35,.045,steel,METAL);
  const blade = p.pos.length;
  p.pipe([[0,0,-.076],[0,0,.076]],.776,.776,28,pine,METAL);
  for (const f of [-1,1]) {
    p.disc(0,0,f*.077,.78,28,cream,TRIM,f)
      .disc(0,0,f*.083,.707,28,pine,TRIM,f)
      .pipe([[.265,.51,f*.105],[-.179,-.027,f*.105],[.174,.021,f*.105],[-.254,-.518,f*.105]],
        .111,.053,6,yolk,WARM);
  }
  place(p,blade,.56,3.595,1.61,-Math.PI/2);
  place(p,i,0,0,0,turn);
}

function* workshop() {
  const p = new Kit();
  p.box(-5.25,2.47,.039,10.49,4.97,.101,stone)
    .box(-5.25,.127,.091,10.51,.254,.205,pine)
    .box(signX,2.495,.106,9.01,4.57,.058,pine)
    .box(-5.25,4.87,.155,10.53,.097,.341,iron,TRIM)
    .box(-5.25,4.96,.224,10.55,.117,.459,cream,TRIM);
  for (const x of [-10.345,-.115])
    p.box(x,2.43,.092,.247,4.87,.219,cream,TRIM)
      .box(x,.38,.115,.268,.763,.265,jade,TRIM);
  yield;
  garage(p);
  const street = p.idx.length;
  yield;
  // Bent conduit, fuse box and porcelain lights above the lettering.
  p.pipe([[-10.055,.08,.173],[-10.055,1.82,.173],[-9.78,2.02,.17],[-9.78,4.83,.17]],.038,.038,6,iron,METAL)
    .box(-9.78,1.48,.158,.44,.609,.161,steel,METAL)
    .disc(-9.78,1.59,.25,.133,12,shadow,TRIM)
    .disc(-9.78,1.59,.261,.095,12,cream,TRIM);
  for (const x of [-8.24,-4.79,-1.34])
    p.box(x,4.807,.368,1.55,.064,.224,iron,METAL)
      .box(x,4.764,.369,1.41,.046,.116,cream,WARM);
  const i = p.pos.length;
  for (let k = 0; k < 10; k++) p.box(2.56,2.6+k*.107,.195,4.31,.024,.03,steel,METAL);
  yield;
  // Tools and spare rims inside the half-open steel shutter.
  p.box(1.429,.589,.18,1.81,1.18,.147,clay,TRIM)
    .box(1.429,1.203,.19,1.92,.078,.188,steel,METAL);
  for (let j = 0; j < 4; j++) {
    p.box(1.43,.19+.246*j,.258,1.645,.21,.02,0x9a2b22)
      .box(1.43,.265+.246*j,.281,.946,.035,.031,steel,METAL);
    p.box(.88+j*.363,1.871,.18,.06,.432,.052,steel,METAL)
      .disc(.88+j*.363,2.083,.212,.087,8,steel,METAL);
    const x = 2.97+j%2*.903, y = .451+Math.floor(j/2)*.884;
    p.disc(x,y,.204,.426,18,rubber,TRIM)
      .disc(x,y,.217,.265,16,steel,METAL)
      .disc(x,y,.226,.194,12,iron,METAL)
      .disc(x,y,.237,.066,8,cream,METAL);
  }
  place(p,i,0,0,0,turn);
  yield;
  return { geometry: p.geometry(), street };
}

// A truck tyre, painted on both sides, braced to the roof. The opening
// through the middle lets it read against either sky or buildings.
function whitewall(p: Kit, small: boolean) {
  const first = p.pos.length, n = small ? 24 : 36;
  p.lathe(0,0,[[.75,-.285],[.854,-.421],[1.239,-.421],[1.417,-.313],
    [1.48,-.205],[1.48,.205],[1.417,.313],[1.239,.421],[.854,.421],[.75,.285],[.75,-.285]],n,rubber);
  p.lathe(0,0,[[1.177,.428],[.907,.428]],n,cream,TRIM)
    .lathe(0,0,[[1.227,.428],[1.185,.428]],n,clay,TRIM)
    .lathe(0,0,[[.907,-.428],[1.177,-.428]],n,cream,TRIM)
    .lathe(0,0,[[1.185,-.428],[1.227,-.428]],n,clay,TRIM);
  for (let i = 0; i < n; i++) {
    const t = Math.PI*2*i/n;
    p.box(1.484*Math.sin(t),0,1.484*Math.cos(t),5.6/n,.433,.072,shadow,TRIM,t,.094);
  }
  place(p,first,0,4.075,0,0,Math.PI/2);
}

function* vulcanizadora(small: boolean) {
  const p = new Kit();
  p.box(0,.081,0,3.65,.162,1.71,shadow)
    .box(0,1.25,-.23,3.57,2.35,1.21,ochre)
    .box(0,1.22,.382,3.41,2.07,.058,shadow)
    .box(0,.327,-.172,3.61,.43,1.374,clay)
    .box(0,.603,-.172,3.62,.08,1.38,cream)
    .box(0,2.386,.03,3.88,.31,1.93,yolk,TRIM)
    .box(0,2.559,.03,3.97,.066,2.02,clay,TRIM)
    .box(0,2.206,.015,3.82,.084,1.91,iron,METAL)
    .box(0,2.134,.85,2.47,.066,.112,cream,WARM);
  for (const side of [-1,1]) {
    const x = side*1.732;
    p.box(x,1.13,.617,.161,2.26,.449,ochre,TRIM)
      .box(x,1.18,.847,.102,2.36,.027,yolk,TRIM)
      .box(x,2.88,.867,.048,1.53,.048,iron,METAL)
      .pipe([[side*1.27,2.51,-.6],[side*.837,3.07,-.05]],.058,.058,6,iron,METAL)
      .pipe([[side*1.12,2.52,.588],[side*.82,3.034,.11]],.058,.058,6,iron,METAL);
  }
  yield;
  whitewall(p,small);
  yield;
  const line: [number, number, number][] = [];
  for (let i=0; i<=11; i++) {
    const x = 1.73*(i/5.5-1), y = 2.645+.29*x*x;
    line.push([x,y,1.036]);
    if (i<11) pennant(p,x+.157,2.645+.29*(x+.157)**2,1.036,.295,.403,[clay,cream,jade,yolk,0xe73173][i%5]);
  }
  p.pipe(line,.013,.013,4,cream);
  for (const side of [-1,1]) p.box(side*1.73,3.52,.939,.044,.044,.235,iron,METAL);

  const street = p.idx.length;
  yield;
  // A stack of narrow casings, an air tank with gauges and a coiled hose.
  for (let i = 0; i < 5; i++) {
    const y = .166+i*.195;
    p.lathe(-1.25+.026*(i%2),.618,[[.33,y],[.365,y+.033],[.365,y+.166],
      [.335,y+.19],[.209,y+.19],[.183,y+.156]],12,i%2 ? rubber : iron);
  }
  p.lathe(1.243,.654,[[.195,.15],[.219,.19],[.219,1.109],[.139,1.214],[0,1.225]],12,clay,TRIM)
    .box(1.243,1.272,.654,.062,.241,.065,steel,METAL)
    .box(1.243,1.387,.67,.473,.07,.076,steel,METAL)
    .box(0,.46,.615,1.474,.71,.386,jade,TRIM)
    .box(0,.86,.628,1.521,.099,.477,yolk,TRIM)
    .box(0,1.66,.525,1.522,.072,.235,steel,METAL);
  for (const x of [1.107,1.379]) {
    p.disc(x,1.491,.716,.132,14,iron,METAL)
      .disc(x,1.491,.734,.1,14,cream,TRIM)
      .pipe([[x,1.491,.751],[x+.046,1.538,.751]],.014,.008,4,shadow);
  }
  for (let i=0; i<5; i++) p.box(-.576+i*.284,1.208,.564,.144,.462,.172,[steel,clay,yolk][i%3],TRIM);
  const hose: [number, number, number][] = [[1.26,1.34,.789],[.903,1.355,.818]];
  for (let i=0; i<=35; i++) {
    const t = i*Math.PI/8;
    hose.push([.523+.266*Math.cos(t),1.324+.391*Math.sin(t),.793+.003*i]);
  }
  p.pipe(hose,.034,.034,5,0x174775);
  yield;
  return { geometry: p.geometry(), street };
}

function tireShopContacts(g: Game) {
  const { x, z, angle } = shop, s = Math.sin(angle), c = Math.cos(angle);
  const owner = {}, points = [-1.04,-.35,.35,1.04].map(u => ({
    x: x+u*c, z: z-u*s, r: .86, owner,
  }));
  for (const u of [-1.486,1.486]) for (const d of [-.525,.525])
    points.push({ x: x+u*c+d*s, z: z-u*s+d*c, r: .338, owner });
  let live = false, solid = false;
  function blocked(px: number, pz: number, r: number) {
    if (!live || Math.abs(px-x) > 2.1+r || Math.abs(pz-z) > 2.1+r) return false;
    const dx = px-x, dz = pz-z;
    return Math.abs(dx*c-dz*s) < 1.84+r && Math.abs(dx*s+dz*c) < .89+r;
  }
  g.tireShopBlocked = blocked;
  // Traffic recycles the prefix of the live contact list. Never put back
  // a disc after traffic has reassigned it to a vehicle.
  const discs = points.map(p => ({ ...p }));
  function update(active: boolean) {
    live = active;
    const list = g.collider.dynamic;
    if (!active || (g.focus.x-x)**2+(g.focus.z-z)**2 > 18**2) {
      if (solid) for (let i = list.length-1; i>=0; i--) if (list[i].owner === owner) list.splice(i,1);
      solid = false;
      return;
    }
    solid = true;
    if (discs[0].owner === owner && list.includes(discs[0])) return;
    for (let i=0; i<discs.length; i++) {
      if (discs[i].owner !== owner) discs[i] = { ...points[i] };
      list.push(discs[i]);
    }
  }
  return {
    update,
    dispose() {
      update(false);
      if (g.tireShopBlocked === blocked) delete g.tireShopBlocked;
    },
  };
}

function rotulo(name: string, file: string, width: number, height: number) {
  const image = new Image(), map = new Texture(image);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const panel = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map }));
  panel.name = name;
  panel.visible = false;
  image.decoding = "async";
  image.onload = () => { map.needsUpdate = true; panel.visible = true; };
  image.src = asset(file);
  return {
    panel, map,
    dispose() {
      image.onload = null;
      panel.removeFromParent();
      panel.geometry.dispose();
      panel.material.dispose();
      map.dispose();
    },
  };
}

function paintWall() {
  const painting = rotulo("Taller mecánico · rótulo", "roma/taller.webp", signWidth, signWidth/2);
  painting.panel.position.set(signX,2.495,.155);
  return painting;
}

// Both are in tile 1,3. A painted party wall on the south side of
// Coahuila and a shutter below the first balcony across Monterrey.
// Leave the stone cornices and the doorway next door intact.
const corners = [
  { name: "Nieves La Curva", x: 980.25, z: 1653.71, y: 3.77, nx: -.260404, nz: -.9655, width: 4.96, height: 7.11 },
  { name: "Ciclos Ángel", x: 527.733, z: 1724.794, y: 2.18, nx: .968759, nz: -.248002, width: 3.16, height: 3.72 },
];

function cornerShops(g: Game) {
  let current = -1, art: ReturnType<typeof rotulo> | undefined;
  function drop() {
    current = -1;
    art?.dispose();
    art = undefined;
  }
  function update() {
    const {x, z} = g.camera.position;
    if (g.mode === "title" || z < 1370 || z > 2010 || !g.chunks.list.has("1,3")) {
      if (art) drop();
      return;
    }
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      if ((x-c.x)**2 + (z-c.z)**2 > (current === i ? 280 : 184)**2) continue;
      if (!art || current !== i) {
        drop();
        current = i;
        art = rotulo(c.name, "roma/esquinas.webp", c.width, c.height);
        // The signs occupy opposite halves of one sheet. Inset a few texels
        // so the other shop's colour never bleeds across the edge.
        art.map.offset.set(i*.5+.004, .003);
        art.map.repeat.set(.492, .994);
        art.panel.position.set(c.x+.062*c.nx,c.y,c.z+.062*c.nz);
        art.panel.rotation.y = Math.atan2(c.nx,c.nz);
        g.scene.add(art.panel);
      }
      art.panel.material.color.setScalar(.91-.56*env.uNight.value);
      return;
    }
    if (art) drop();
  }
  return { update, dispose: drop };
}

export function createLandmarks(g: Game, prepareOpaqueSightline?: (mesh: Mesh) => void) {
  const small = g.quality.mobile || g.quality.tier === "low";
  const contacts = tireShopContacts(g), murals = cornerShops(g);
  let mural: ReturnType<typeof paintWall> | undefined, disposed = false;
  function site(p: typeof fork, name: string, model: () => ReturnType<typeof workshop>) {
    let mesh: Mesh<ReturnType<Kit["geometry"]>, ReturnType<typeof furnitureMaterial>> | undefined;
    let assembly: ReturnType<typeof workshop> | undefined;
    let street = 0;
    return {
      update(live: boolean) {
        const eye = g.camera.position, d = (eye.x-p.x)**2 + (eye.z-p.z)**2 + (eye.y-2.5)**2;
        if (!live || d > 210**2) {
          if (mesh) mesh.visible = false;
          return false;
        }
        if (!mesh) {
          // Build in slices on approach. A teleport onto the pavement
          // needs the finished model and its contacts in that same frame.
          assembly ??= model();
          let part = assembly.next();
          while (!part.done && d < 45**2) part = assembly.next();
          if (!part.done) return false;
          const shape = part.value;
          assembly = undefined;
          street = shape.street;
          mesh = new Mesh(shape.geometry, furnitureMaterial());
          mesh.name = name;
          mesh.position.set(p.x,.15,p.z);
          mesh.rotation.y = p.angle;
          mesh.updateMatrix();
          mesh.matrixAutoUpdate = false;
          mesh.receiveShadow = true;
          if (p === fork) { mural = paintWall(); mesh.add(mural.panel); }
          prepareOpaqueSightline?.(mesh);
          g.scene.add(mesh);
        }
        mesh.visible = d < (small ? 130 : 165)**2;
        mesh.castShadow = !small && d < 54**2;
        mesh.geometry.setDrawRange(0, d < (small ? 31 : 51)**2 ? mesh.geometry.index!.count : street);
        return true;
      },
      dispose() {
        assembly = undefined;
        if (!mesh) return;
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      },
    };
  }
  const garage = site(fork, "Taller · Córdoba y Querétaro", workshop);
  const tyres = site(shop, "Vulcanizadora · Chiapas y Cuauhtémoc", () => vulcanizadora(small));
  function update(_dt: number) {
    if (disposed) return;
    const live = g.mode !== "title" && g.chunks.list.has("2,2");
    if (garage.update(live) && mural) mural.panel.material.color.setScalar(.97-.46*env.uNight.value);
    contacts.update(tyres.update(live));
    murals.update();
  }
  update(0);
  return {
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      contacts.dispose();
      murals.dispose();
      mural?.dispose();
      garage.dispose();
      tyres.dispose();
    },
  };
}
