import { DataTexture, InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, RedFormat } from "three";
import { scans } from "../../core/orizaba";
import { brass, iron, LAMP, Piece, PRINT, type Tile } from "./batch";

// One 80 m square at all locations. The origin moves in whole metres and
// each cell covers 7.8 cm. No per-building textures or per-frame rebuilds.
export function recesses() {
  const heights = new Uint8Array(1024 * 1024);
  const openings = new DataTexture(heights, 1024, 1024, RedFormat);
  openings.needsUpdate = true;
  scans.uOpenings.value = openings;
  const glass = new InstancedMesh(new PlaneGeometry(), new MeshStandardMaterial({
    color: 0x587483, roughness: .11, metalness: .42, transparent: true,
    opacity: .26, depthWrite: false, envMapIntensity: 1.3,
  }), 256);
  glass.frustumCulled = false;
  glass.name = "Calle · cristales";
  glass.count = 0;
  const m = new Matrix4(), scale = new Matrix4();
  return {
    glass,
    begin(x = 0, z = 0) {
      scans.uShopCenter.value.set(Math.round(x/5)*5, Math.round(z/5)*5);
      // A bay always emits at least one pane. On the scooter all fronts
      // stay flush, so the empty 1 MiB mask can be reused across blocks.
      if (!glass.count) return;
      heights.fill(0);
      glass.count = 0;
      openings.needsUpdate = true;
    },
    bay(x: number, z: number, a: number, sx: number, sy: number, side: number, shut: boolean) {
      if (!glass.count) openings.needsUpdate = true;
      const sin = Math.sin(a), cos = Math.cos(a);
      const top = Math.min(255,Math.ceil((.15+2.63*sy)*255/8));
      const origin = scans.uShopCenter.value;
      const cx = (x - origin.x)*12.8 + 512, cz = (z - origin.y)*12.8 + 512;
      // Stamp a strip through the wall. Overlapping corners retain the
      // taller opening. Glass and collision still use the actual bay pose.
      const span = 2.38*sx*12.8;
      for (let u = -span; u <= span; u += .6) {
        const col = Math.floor(cx + u*cos), row = Math.floor(cz - u*sin);
        const at = row*1024 + col;
        for (let i = at-1024; i <= at+1024; i += 1024) {
          for (let j = i-1; j <= i+1; j++) heights[j] = Math.max(heights[j], top);
        }
      }
      function pane(u: number, y: number, v: number, w: number, h: number) {
        m.makeRotationY(a).multiply(scale.makeScale(w*sx,h*sy,1));
        m.setPosition(x+u*sx*cos+v*sin,.15+y*sy,z-u*sx*sin+v*cos);
        glass.setMatrixAt(glass.count++,m);
      }
      if (!shut) pane(-.59*side,1.42,-.09,3.46,2.33);
      pane(1.79*side,1.53,-.54,.9,1.73);
      glass.instanceMatrix.needsUpdate = true;
    },
  };
}

// The room sits behind the original wall plane. Sills, door and shelves
// have separate depths so movement reveals the inside faces of the jambs.
export function room(p: Piece, id: number, side: number, jamb: number, tile: Tile) {
  const door = side*1.79, window = side*-.59, wood = 16, walnut = 0x875638;
  p.box(0, 3.1, .015, 5, 1, .11, jamb)
    .box(0, 1.38, -2.03, 4.93, 2.76, .08, 0x60534a)
    .box(0, .035, -.95, 4.92, .07, 2.13, 0x8a7a69)
    .box(0, 2.63, -.95, 4.92, .11, 2.17, iron)
    .box(window,.15,.019,3.56,.3,.38,walnut,wood)
    .box(window,.31,.04,3.61,.044,.39,brass)
    .box(0,2.69,.12,4.96,.19,.23,iron);
  for (const x of [-2.41,2.41,side*1.21]) {
    p.box(x,1.36,-.95,.16,2.72,2.08,0x7a6253)
      .box(x,1.35,.095,.2,2.7,.22,jamb)
      .box(x,1.35,.224,.071,2.7,.043,walnut,wood);
  }
  for (const x of [window-.61,window+.61]) p.box(x,1.41,-.043,.043,2.4,.11,iron);
  p.box(window,2.17,-.034,3.49,.044,.12,iron)
    .box(door,.33,-.55,1.07,.64,.12,walnut,wood)
    .box(door,2.49,-.55,1.08,.22,.12,walnut,wood)
    .box(door-side*.361,1.17,-.445,.036,.44,.075,brass)
    .box(door,2.03,-.51,.91,.041,.071,brass);
  for (const x of [door-.496,door+.496]) p.box(x,1.37,-.55,.097,2.45,.13,walnut,wood);
  p.panel(door,1.4,-1.95,1.03,1.82,tile,PRINT,0x998473);
  // Backlit menu and the shelving's dotted pool of warm tungsten light.
  p.panel(window,1.63,-1.979,3.36,1.69,tile,PRINT,0x877568)
    .box(window,2.31,-1.72,3.28,.034,.121,0xffda97,LAMP);
  if (id === 9) {
    // Keep the fruit visible along the pavement, even at a grazing angle.
    // This shallow display sits outside the recessed door, under the blind.
    p.box(door, .39, .048, 1.02, .76, .105, jamb)
      .box(door, 1.46, -.12, 1.03, 1.47, .06, 0x493527)
      .box(door, 2.21, .06, 1.04, .045, .16, 0xffcd77, LAMP);
    for (let row = 0; row < 3; row++) {
      const y = .78 + row * .435;
      p.box(door, y, .048, 1.04, .064, .29, 0xd6a469, PRINT);
      for (let j = 0; j < 5; j++) {
        const x = door + (j-2)*.193;
        const r = .091 + .004*((j+row*2)%3);
        p.ball(x, y+.033+r, .103+.019*(j%2), r, 9, 6, [0xf0822c,0xffc744,0x92b749][row], PRINT, .96);
        if (j < 4 && j !== 2-row) p.ball(x+.09, y+.273, .083, .092, 9, 6, [0xff9846,0xffdb65,0xabc555][row], PRINT, 1.);
      }
    }
  }
  const colors = [0xcc7639,0x73826c,0xdda953,0x793324,0x33554a,0xe6d3b4];
  for (let i=0; i<3; i++) {
    const y = .43+i*.5;
    p.box(window,y,-1.69,3.41,.06,.43,walnut,wood);
    for (let j=0; j<8; j++) {
      const row = (j*7+id*3+i*5)%11, h = .155+.022*row;
      p.box(window-1.42+j*.4,y+.03+h*.5,-1.61,.12+.015*row,h,.21,colors[row%6],PRINT);
    }
  }
  p.box(window,.43,-.79,3.26,.84,.37,walnut,wood)
    .box(window,.885,-.79,3.34,.06,.52,0xba9c72);
  for (const x of [window-.86,window+.86]) {
    p.box(x,2.4,-.73,.023,.37,.023,iron)
      .box(x,2.22,-.73,.31,.124,.31,iron)
      .box(x,2.14,-.73,.25,.06,.25,0xffdda1,LAMP);
  }
}
