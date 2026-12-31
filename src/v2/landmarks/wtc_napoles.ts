import { dress, env } from "../../core/env.ts";
import { Kit } from "../../world/furniture-models.ts";

type Three = typeof import("three");
type Point = [number, number, number];
type UV = [number, number];
const TAU = Math.PI * 2;
const { sin, cos } = Math;
const GLASS = 1, METAL = 2, LAMP = 3, OFFICE = 4, DINING = 5, BEACON = 6, PAINT = 7, STONE = 8;

// Add flat, individually coloured facets to the same indexed mesh as the turned parts.
class Model extends Kit {
  face(hex: number, surface: number, a: Point, b: Point, c: Point, d?: Point) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const scale = 127 / Math.hypot(nx, ny, nz), start = this.pos.length / 3;
    // Kit stores approximately sRGB colours (gamma 2) and the surface code in alpha.
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.pos.push(...p);
      this.nor.push(nx * scale, ny * scale, nz * scale);
      this.tone.push(hex >> 16, (hex >> 8) & 255, hex & 255, surface);
    }
    this.idx.push(start, start + 1, start + 2);
    if (d) this.idx.push(start, start + 2, start + 3);
  }
}

// Use the city's dusk blend and haze. Local coordinates keep the window grid and
// pools of light fixed to the architecture when the group is placed on the map.
function material(THREE: Three) {
  return dress(new THREE.MeshStandardMaterial(), "napoles", (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb; vSurface = floor(tone.a * 255. + .5);
        vLocal = position; vFace = normal;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vPaint, vLocal, vFace;
      flat varying float vSurface;
      float nRandom(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.113, .107, .103));
        q += dot(q, q.yzx + 31.7);
        return fract((q.x + q.y) * q.z);
      }`)
      .replace("#include <color_fragment>", `
        vec3 paint = vPaint, glow = vec3(0.);
        float glossRough = .81, glossMetal = 0.;
        float y = vLocal.y;
        if (vSurface == ${OFFICE}. && abs(vFace.y) < .5) {
          float along = abs(vFace.x) > .5 ? vLocal.z : vLocal.x;
          vec2 grid = vec2(along / 1.8, (y - 8.) / 3.2);
          vec2 fw = max(fwidth(grid), vec2(.001));
          vec2 bar = smoothstep(vec2(.025,.085), vec2(.025,.085) + fw, abs(fract(grid) - .5));
          float fade = smoothstep(.23, 1.2, max(fw.x, fw.y));
          vec2 cell = floor(grid + .5);
          float seed = nRandom(cell + vFace.xz * 91.);
          float panes = mix(bar.x * bar.y, .77, fade);
          paint = mix(vec3(.018,.045,.063), paint * mix(.74 + .4 * seed, .94, fade), panes);
          glossRough = mix(.42, .105, panes); glossMetal = .52;
          float lit = step(.69, nRandom(vec2(floor(cell.x / 3.), cell.y) + vFace.zx * 41.));
          glow = mix(vec3(1.,.63,.29), vec3(.55,.76,1.), step(.72, seed))
               * panes * mix(lit * (.2 + .62 * seed), .15, fade);
        } else if (vSurface == ${GLASS}. || vSurface == ${DINING}.) {
          glossRough = .13; glossMetal = .42;
          glow = vSurface == ${DINING}. ? vec3(2.7,1.25,.32) * (.6 + vPaint.g) : vec3(.26,.18,.095);
        } else if (vSurface == ${METAL}.) {
          glossMetal = .55; glossRough = .33;
        } else if (vSurface == ${LAMP}.) {
          glow = paint * 3.6;
        } else if (vSurface == ${BEACON}.) {
          glow = vec3(1.,.008,.002) * (1. + 12. * smoothstep(.62,.97,cos(uTime * 3.6)));
        } else if (vSurface == ${PAINT}.) {
          float angle = atan(vLocal.x, vLocal.z);
          float wash = pow(max(0., cos(12. * angle)), 3.) * exp(-.074 * max(y - 4., 0.));
          glow = paint * (.48 + 2.3 * wash) * vec3(1.,.9,.79);
        } else if (vSurface == ${STONE}.) {
          float dx = min(abs(vLocal.x), min(abs(abs(vLocal.x) - 8.), abs(abs(vLocal.x) - 13.)));
          float cone = exp(-pow(dx / (.6 + .24 * y), 2.));
          glow = paint * vec3(1.,.64,.31) * (.12 + 2.4 * cone * exp(-.13 * y));
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = glossRough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = glossMetal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow * uNight;");
  });
}

function assemble(THREE: Three, name: string, body: Model, yaw: number, rotating?: Model) {
  const group = new THREE.Group(), finish = material(THREE);
  group.name = name;
  const mesh = new THREE.Mesh(body.geometry(), finish);
  mesh.rotation.y = yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  if (rotating) {
    const ring = new THREE.Mesh(rotating.geometry(), finish);
    ring.name = "Bellini";
    ring.onBeforeRender = () => {
      ring.rotation.y = yaw + env.uTime.value * TAU / 3600;
      ring.updateMatrixWorld();
    };
    group.add(ring);
  }
  return { group };
}

function wtc(THREE: Three) {
  const tower = new Model(), bellini = new Model();
  const silver = 0xb2cad0, ink = 0x182d3c, steel = 0x537586;
  // Podium canopy with a recessed glass entrance and paired columns.
  tower.box(0, .2, 0, 82, .4, 46, 0x999e9d);
  tower.box(0, 4.1, 0, 68, 7.4, 30, 0x27556b, GLASS);
  for (const side of [-1, 1]) {
    for (let x = -32; x <= 32; x += 4) {
      tower.box(x, 4, 15.25 * side, .28, 7.2, .5, silver, METAL);
      if (x % 8 === 0) tower.box(x, 3.8, 18.5 * side, 1, 7, 1, steel, METAL);
    }
    tower.box(0, 5.1, 18.4 * side, 27, .55, 7.2, silver, METAL);
    tower.box(0, 4.94, 22 * side, 26.8, .14, .1, 0xffd89a, LAMP);
  }
  tower.box(0, 7.6, 0, 77, .8, 40, ink, METAL);

  // Lobby, 48 office floors and the restaurant. The successive side bays
  // step back in plan as well as in height, leaving long silver arrises.
  function bay(x: number, width: number, depth: number, floors: number) {
    const top = 8 + floors * 3.2;
    tower.box(x, (top + 8) / 2, 0, width, top - 8, depth, 0x24617e, OFFICE);
    tower.box(x, top + .4, 0, width + .2, .8, depth + .5, steel, METAL);
    for (const side of [-1, 1]) {
      const z = side * (depth / 2 + .15);
      for (const end of [-1, 1]) {
        const edge = x + end * (width / 2 - .34);
        tower.box(edge, (8 + top) / 2, z, .68, top - 8, .72, silver, METAL);
      }
      for (let i = 1; i < width / 3.6; i++) {
        tower.box(x - width / 2 + i * 3.6, (8 + top) / 2, z, .13, top - 8, .27, steel, METAL);
      }
      for (let i = 8; i < floors; i += 8) {
        tower.box(x, 8 + i * 3.2, z, width, .55, .43, ink, METAL);
      }
    }
  }
  bay(0, 43.2, 35, 48);
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) bay(s * (24.3 + j * 5.4), 5.4, 32 - j * 4, 47 - j * 2);
  tower.box(0, 163.5, 0, 38, 2.2, 29, ink, METAL);

  // White channel letters on both broad faces of the crown.
  const letters: UV[][] = [
    [[-9,3],[-7.45,-3],[-5.7,1.6],[-3.95,-3],[-2.4,3]],
    [[-1.6,3],[3.4,3]], [[.9,3],[.9,-3]],
    [[9,2.2],[8.2,3],[5.8,3],[4.8,1.8],[4.8,-1.8],[5.8,-3],[8.2,-3],[9,-2.2]],
  ];
  for (const s of [-1,1]) {
    tower.box(0,156.8,s*17.94,21,8.4,.34,ink,METAL);
    for (const stroke of letters) for (let i = 1; i < stroke.length; i++) {
      const [x,y] = stroke[i-1], [u,v] = stroke[i];
      const a = Math.atan2(v-y,u-x), length = Math.hypot(u-x,v-y);
      const corner = (t: number, offset: number): Point => [
        s * (x + t*cos(a) - offset*sin(a)), 156.8 + y + t*sin(a) + offset*cos(a), s*18.18,
      ];
      tower.face(0xe7f5fa,LAMP,corner(-.23,-.46),corner(length+.23,-.46),corner(length+.23,.46),corner(-.23,.46));
    }
  }

  // Bellini's saucer, with a fixed spindle and rotating panoramic glazing.
  tower.lathe(0, 0, [[12,164.6],[12,166],[21.8,168.6],[22.2,169.4],[0,169.4]], 64, silver, METAL);
  tower.lathe(0, 0, [[22.2,169.4],[22.2,169.8],[0,169.8]], 64, 0xffc475, LAMP);
  const pane = (i: number, y: number): Point => [21.4 * sin(i * TAU / 56), y, 21.4 * cos(i * TAU / 56)];
  for (let i = 0; i < 56; i++) {
    const angle = i * TAU / 56;
    bellini.face([0x406070, 0x9b8060, 0x37546c, 0x507385, 0x6a645b][i % 5], DINING,
      pane(i,169.8), pane(i+1,169.8), pane(i+1,174.4), pane(i,174.4));
    bellini.box(21.4 * sin(angle), 172.1, 21.4 * cos(angle), i % 7 ? .19 : .52, 4.6, .36, ink, METAL, angle);
  }
  tower.lathe(0, 0, [[0,174.4],[22.7,174.4],[22.7,175.3],[18.9,176.8],[10,177.6],[0,177.6]], 64, silver, METAL);
  tower.lathe(0, 0, [[22.75,174.5],[22.75,174.8]], 64, 0xffd691, LAMP);
  tower.lathe(0, 0, [[7,177.6],[7,179.4],[0,179.4]], 32, steel, METAL);

  // Triangular lattice transmitter, tapering to a striped aerial and red light.
  const leg = (i: number, level: number): Point => {
    const r = 3.2 - level * .41;
    return [r * sin(i * TAU / 3), 179.4 + level * 3, r * cos(i * TAU / 3)];
  };
  for (let i = 0; i < 3; i++) {
    tower.pipe([leg(i,0), leg(i,6)], .25, .16, 6, silver, METAL);
    for (let j = 0; j < 6; j++) {
      tower.pipe([leg(i,j), leg(i+1,j)], .12, .12, 5, steel, METAL);
      tower.pipe([leg(i,j), leg(i+1,j+1)], .12, .1, 5, silver, METAL);
    }
  }
  for (let j = 0; j < 9; j++) {
    tower.lathe(0, 0, [[.85 - .06*j,197.4+j],[.79 - .06*j,198.4+j]], 10, j % 2 ? 0xe4e4d8 : 0xc03428);
  }
  tower.ball(0, 206.35, 0, .65, 12, 8, 0xff1812, BEACON);
  return assemble(THREE, "World Trade Center Ciudad de México", tower, 1.24, bellini);
}

const black = 0x1c1824, red = 0xce1831, vermilion = 0xfa492e, blue = 0x174ca8;
const ochre = 0xe49822, gold = 0xffcd45, chalk = 0xffe3bc, indigo = 0x222660;

// Each mural has its own flared coordinate plane, with u in [-1,1] and v in
// [0,1]. Fold raised polygons into triangular planes around a projecting spine.
function mural(k: Model, index: number) {
  const angle = index * TAU / 12, half = TAU / 24;
  const mirror = index % 2 ? -1 : 1;
  const at = ([u, v]: UV, relief: number): Point => {
    const r = 21.6 + 4.6 * v;
    const x = u * r * sin(half) * mirror, z = r * cos(half) + relief;
    return [x * cos(angle) + z * sin(angle), 4.3 + v * 15.7, z * cos(angle) - x * sin(angle)];
  };
  function shard(color: number, depth: number, a: UV, b: UV, c: UV, lift = 0) {
    const flip = mirror * ((b[0]-a[0]) * (c[1]-a[1]) - (b[1]-a[1]) * (c[0]-a[0])) < 0;
    k.face(color, PAINT, at(a, depth + lift), at(flip ? c : b, depth), at(flip ? b : c, depth));
  }
  function fold(colors: number[], depth: number, lift: number, center: UV, ...edge: UV[]) {
    edge.forEach((p, i) => shard(colors[i % colors.length], depth, center, p, edge[(i + 1) % edge.length], lift));
  }
  const hub: UV = [-.2 + .12 * (index % 3), .52 + .06 * sin(index * 4)];
  const palette = [[indigo, blue, red, black], [red, vermilion, indigo, blue], [ochre, red, black, indigo]][index % 3];
  fold(palette, 0, 0, hub, [-1,0],[0,0],[1,0],[1,.5],[1,1],[0,1],[-1,1],[-1,.5]);
  fold([black, blue, indigo, black], .05, .26, hub, [0,0],[.98,.5],[0,1],[-.98,.5]);
  // Sweeping rays run behind the relief. Their tips fan out across the frieze.
  for (let i = 0; i < 9; i++) {
    const a = i * TAU / 9 + index * .41;
    const tip = (t: number): UV => [.96 * sin(t), .5 + .49 * cos(t)];
    shard([gold, black, vermilion, chalk, red][(i + index) % 5], .09, hub, tip(a), tip(a + .07 + .02 * (i % 4)), .25);
  }
  if (index % 3 === 0) {
    // A monumental eye and angular cheek in profile.
    fold([red, ochre, vermilion, gold, red], .36, .48, [.1,.52],
      [-.74,.67],[-.41,.86],[.24,.82],[.54,.48],[.25,.21],[-.43,.38]);
    shard(black,.58,[-.56,.72],[.37,.61],[-.32,.5],.35);
    shard(chalk,.87,[-.27,.65],[.24,.61],[-.19,.56],.1);
    shard(black,.99,[-.14,.66],[.02,.62],[-.07,.55]);
    shard(chalk,.71,[.65,.43],[.16,.7],[.13,.4],.52);
    shard(black,.81,[.38,.37],[-.34,.4],[.18,.31],.19);
    shard(red,.87,[.22,.19],[-.51,.36],[.36,.29],.15);
  } else if (index % 3 === 1) {
    // Foreshortened forearm, palm and four folded fingers.
    fold([red,vermilion,ochre,black], .35,.51, [-.16,.36],[-.84,.04],[-.12,.06],[.51,.58],[-.2,.64]);
    fold([gold,ochre,red,vermilion], .65,.44, [.11,.59],[-.42,.56],[.02,.39],[.6,.55],[.48,.77],[-.27,.76]);
    for (let i = 0; i < 4; i++) {
      const x = -.44 + i * .23, y = .71 - .035 * Math.abs(i - 1);
      fold([ochre,gold,chalk,red], .95,.25,[x+.1,y+.055],[x,y-.06],[x+.19,y-.04],[x+.23,y+.14],[x+.04,y+.16]);
    }
    shard(chalk,1.13,[-.55,.56],[-.32,.72],[.22,.57],.25);
  } else {
    // A gold sun breaking over two opposed wings.
    const disc: UV[] = [];
    for (let i = 0; i < 14; i++) disc.push([.36 * sin(i * TAU / 14), .67 + .155 * cos(i * TAU / 14)]);
    fold([gold,ochre,vermilion,gold], .36,.46,[.06,.69], ...disc);
    for (const side of [-1,1]) for (let j = 0; j < 5; j++) {
      const y = .26 + .055 * j;
      shard([blue,red,vermilion,black,chalk][j], .38 + .06 * j,
        [side*.05,y-.13],[side*.93,y+.05*j],[side*.54,y-.09],.42);
    }
    fold([chalk,gold,red,ochre], .75,.53, [0,.36],[0,.06],[.18,.4],[0,.58],[-.18,.4]);
  }
  k.pipe([at([-mirror,0],0), at([-mirror,1],0)], .18, .24, 6, black);
  for (const side of [-1, 1]) {
    k.pipe([at([0,0],.07), at([side,.5],.07), at([0,1],.07)], .11, .11, 5, 0x302023);
  }
}

function polyforum(THREE: Three) {
  const k = new Model(), basalt = 0x585354, bone = 0xdec9aa;
  for (let i = 0; i < 4; i++) {
    const r = 32 - i * .7, y = i * .18;
    k.lathe(0, 0, [[r,y],[r,y+.18],[0,y+.18]], 8, i % 2 ? bone : 0xb5a18b, 0, TAU / 16);
  }
  k.lathe(0, 0, [[19,.72],[19,4.1]], 24, 0x274153, GLASS);
  k.lathe(0, 0, [[18.8,3.7],[21.6,4],[21.6,4.3]], 12, basalt, 0, TAU / 24);
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    mural(k, i);
    const pier = a + TAU / 24;
    k.pipe([[18.6*sin(pier),.72,18.6*cos(pier)], [21.2*sin(pier),4.16,21.2*cos(pier)]], .38,.78,6,bone);
    for (let j = -2; j <= 2; j++) {
      const t = a + j * TAU / 60;
      k.box(19*sin(t),2.25,19*cos(t),.14,3.1,.2,basalt,METAL,t);
    }
    k.box(22.8*sin(a),.83,22.8*cos(a),1.8,.22,.6,basalt,METAL,a);
    k.box(22.8*sin(a),.98,22.8*cos(a),1.56,.09,.43,0xffc785,LAMP,a);
  }
  k.lathe(0, 0, [[26.2,20],[26.35,20.45],[25.8,20.9],[0,20.9]], 12, basalt, 0, TAU / 24);
  k.lathe(0, 0, [[19.2,20.9],[17.4,22],[0,22]], 8, bone, 0, TAU / 16);
  k.lathe(0, 0, [[14.2,22],[14.2,23.3]], 8, 0x3e6879, GLASS, TAU / 16);
  k.lathe(0, 0, [[14.8,23.3],[14.8,23.65],[5,25.2],[0,25.2]], 8, 0xb7b9ac, METAL, TAU / 16);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * TAU / 8;
    k.pipe([[5*sin(a),25.2,5*cos(a)], [14.8*sin(a),23.65,14.8*cos(a)]],.13,.17,5,basalt);
  }
  return assemble(THREE, "Polyforum Cultural Siqueiros", k, .22);
}

const cantera = 0xc7b197, ivory = 0xe6d3b4, shadow = 0x947d6a, basalt = 0x544c48;

// Horizontal elliptical sections of a carving, from foot to crown. Separate
// normals on each facet retain the chisel planes of the figures.
type Section = [x: number, y: number, z: number, widthRadius: number, depthRadius: number];
function carve(k: Model, color: number, sections: Section[], sides = 8) {
  const ring = ([x,y,z,rx,rz]: Section, i: number): Point => {
    const a = TAU * (i + .5) / sides;
    return [x + rx * sin(a), y, z + rz * cos(a)];
  };
  const first = sections[0], last = sections[sections.length - 1];
  for (let i = 0; i < sides; i++) {
    k.face(color, STONE, [first[0],first[1],first[2]], ring(first,i+1), ring(first,i));
    k.face(color, STONE, [last[0],last[1],last[2]], ring(last,i), ring(last,i+1));
    for (let j = 1; j < sections.length; j++) {
      const a = sections[j-1], b = sections[j];
      k.face(color, STONE, ring(a,i), ring(a,i+1), ring(b,i+1));
      k.face(color, STONE, ring(a,i), ring(b,i+1), ring(b,i));
    }
  }
}

function motherAndChild(k: Model) {
  // Mantle, folded skirt, bowed head and the long braid at the back.
  carve(k, cantera, [[0,2.25,1,2.04,1.41],[.12,3.4,1,1.92,1.25],[.08,6.1,1,1.38,1],
    [0,7.75,1,1.71,1.16],[-.25,8.24,1,1.38,.94],[-.48,8.73,1,.68,.72]]);
  for (let i = -2; i <= 2; i++) {
    carve(k, i % 2 ? 0xd8c3a8 : 0xbca48a, [[i*.62,2.3,2.25-.13*i*i,.43,.31],
      [i*.46+.18,4.24,2.12-.1*i*i,.33,.23],[i*.33,6.1,1.92-.08*i*i,.17,.13]], 5);
  }
  carve(k,shadow,[[-.15,4.1,-.08,.25,.25],[-.72,7.7,.06,.73,.53],
    [-.61,9.22,.98,1.09,1.18],[-.55,10.08,1.12,.91,.95],[-.48,10.45,1.16,.46,.49]]);
  carve(k,ivory,[[-.18,8.35,1.97,.35,.38],[-.34,8.9,1.76,.75,.84],
    [-.48,9.55,1.61,.86,.92],[-.56,9.99,1.51,.64,.56]]);
  carve(k,cantera,[[-.1,8.91,2.44,.21,.23],[-.28,9.45,2.39,.13,.16]], 5);
  for (const side of [-1,1]) {
    k.pipe([[-.27+side*.12,9.23,2.51],[-.27+side*.52,9.31,2.37]],.06,.085,5,shadow,STONE);
  }
  // Infant seated across the mother's forearms, looking up to her left.
  carve(k,ivory,[[.05,5.85,2.36,.66,.58],[.49,6.72,2.47,.83,.62],[.76,7.52,2.45,.44,.46]]);
  carve(k,0xf3dfbd,[[.56,7.29,2.6,.31,.32],[.74,7.78,2.52,.68,.68],[.83,8.3,2.46,.57,.61],[.81,8.48,2.42,.28,.25]]);
  k.pipe([[.48,7.14,2.7],[-.13,7.37,2.86],[-.48,8.09,2.27]],.27,.18,7,ivory,STONE);
  k.ball(-.48,8.11,2.25,.22,7,4,ivory,STONE);
  k.pipe([[.1,6.34,2.62],[-.71,6.28,2.88],[-.94,5.53,2.98]],.35,.23,7,ivory,STONE);
  k.ball(-1.02,5.51,2.98,.26,7,4,ivory,STONE,.68);
  k.pipe([[-1.14,7.69,1.37],[-1.58,6.28,1.96],[-.59,5.93,2.59],[.53,5.94,2.68]],.57,.36,8,cantera,STONE);
  k.pipe([[1.1,7.77,1.25],[1.68,6.6,1.85],[1.12,6.43,2.85],[.34,6.75,3.04]],.53,.34,8,cantera,STONE);
  k.ball(.31,6.78,3.04,.41,8,4,ivory,STONE,.65);
}

function madre(THREE: Three) {
  const k = new Model();
  for (let i = 0; i < 6; i++) {
    k.box(0, .09 + i*.18, 0, 40 - i*.88, .18, 26 - i*.94, i % 2 ? 0xb4a18c : 0xc5b399);
  }
  // The lintel bows in plan. The opening rises towards the keystone and
  // the faces of adjacent stone blocks are picked out by narrow reveals.
  const arch = (x: number, front: boolean, top: boolean): Point =>
    [x, top ? 13.2 : 11.22 - 4.25 * (x/12)**2, -4.2 + .019*x*x + (front ? 1.17 : -1.17)];
  for (const s of [-1,1]) {
    for (let j = 0; j < 10; j++) {
      k.box(13*s, 1.68 + j*1.21, -1, 2.3, 1.2, 3.52, [cantera,0xbdab93,0xd0b99d][j%3],STONE);
    }
    k.box(13*s,1.43,-1,3.1,.7,4.2,shadow,STONE);
    k.box(13*s,13.33,-1,2.48,.3,3.7,ivory,STONE);
  }
  for (let i = 0; i < 24; i++) {
    const x = i - 12, b = x + 1;
    const a0 = arch(x,true,false), a1 = arch(x,true,true), b0 = arch(b,true,false), b1 = arch(b,true,true);
    const c0 = arch(x,false,false), c1 = arch(x,false,true), d0 = arch(b,false,false), d1 = arch(b,false,true);
    k.face([cantera,0xc1aa8e,0xd1bda2,0xcab599][i%4], STONE, a0,b0,b1,a1);
    k.face(cantera,STONE,d0,c0,c1,d1);
    k.face(shadow,STONE,c0,d0,b0,a0);
    k.face(ivory,STONE,a1,b1,d1,c1);
    k.pipe([a0,a1],.019,.019,4,shadow,STONE);
    k.pipe([a1,b1],.14,.14,6,ivory,STONE);
  }
  k.box(0,1.38,1,6.6,.6,5.5,shadow,STONE);
  k.box(0,1.99,1,5.9,.62,4.8,cantera,STONE);
  k.box(0,1.98,3.42,3.6,.4,.065,0x725337,METAL);
  motherAndChild(k);
  for (const s of [-1,1]) {
    const x = 8 * s;
    k.box(x,1.65,0,4.3,1.14,3.3,shadow,STONE);
    // Flanking carvings with a sheaf of maize and an open book.
    carve(k,cantera,[[x,2.2,0,1.74,1.44],[x+s*.18,3.7,.03,1.52,1.21],[x,5.5,0,1.08,.94],[x,5.91,0,.47,.52]]);
    carve(k,ivory,[[x-s*.26,5.78,.34,.42,.52],[x-s*.19,6.53,.25,.69,.67],[x,7.04,.05,.47,.42]]);
    for (const arm of [-1,1]) {
      k.pipe([[x+arm*.88,5.42,.31],[x+arm*1.17,4.48,.84],[x+arm*.54,4.56,1.36]],.36,.25,6,ivory,STONE);
      if (s < 0) k.box(x+arm*.45,4.57,1.37,.96,1.06,.2,ivory,STONE,-arm*.32,-.6);
      else k.pipe([[x,3.91,1.48],[x+arm*.35,5.05,1.54],[x+arm*.86,5.81,1.17]],.23,.04,5,ivory,STONE);
    }
    if (s > 0) k.ball(x,5.24,1.61,.25,8,6,0xd5b381,STONE,2.65);
    // Low park beds, agaves and two travertine seats.
    k.box(s*15.6,1.34,1,2.8,.52,16,shadow);
    k.box(s*15.6,1.62,1,2.48,.1,15.65,0x475432);
    for (let j = 0; j < 6; j++) for (let leaf = 0; leaf < 11; leaf++) {
      const a = TAU * leaf / 11 + j, z = j * 2.5 - 5.2, r = leaf % 2 ? .59 : .96;
      k.pipe([[s*15.6,1.65,z],[s*15.6 + r*.48*sin(a),2.05,z + r*.48*cos(a)],
        [s*15.6 + r*sin(a),3.21-r,z + r*cos(a)]],.16,.012,4,leaf % 2 ? 0x45715f : 0x699277);
    }
    for (const dx of [-1.45,1.45]) k.box(x+dx,1.29,8,.42,.42,.77,basalt);
    k.box(x,1.6,8,4.3,.22,1.03,cantera);
  }
  for (const x of [-13,-8,0,8,13]) {
    const z = x === 0 ? 4.4 : 2.65;
    k.lathe(x,z,[[.37,1.08],[.37,1.21],[0,1.21]],10,basalt,METAL);
    k.lathe(x,z,[[.29,1.22],[0,1.22]],10,0xffcf83,LAMP);
  }
  return assemble(THREE, "Monumento a la Madre", k, 1.35);
}

export const landmarks = [
  { id: "wtc_cdmx", replaces: "wtc_cdmx", name: "World Trade Center Ciudad de México", district: "Nápoles", lat: 19.3947, lon: -99.1746, radius: 48, build: wtc },
  { id: "polyforum_siqueiros", replaces: "polyforum_siqueiros", name: "Polyforum Cultural Siqueiros", district: "Nápoles", lat: 19.3941, lon: -99.1731, radius: 33, build: polyforum },
  { id: "monumento_madre", name: "Monumento a la Madre", district: "San Rafael", lat: 19.4316, lon: -99.1604, radius: 24, build: madre },
];

export default landmarks;
