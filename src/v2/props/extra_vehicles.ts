// Metres, Y up, noses towards local +X. Install with systems.push(createExtraVehicles(context)).
import {
  AdditiveBlending, CatmullRomCurve3, Color, CylinderGeometry, Group, MathUtils,
  Mesh, ShaderMaterial, Vector3, type MeshStandardMaterial,
} from "three";
import type { Game } from "../../core/types";
import { CAT, Kit } from "../../world/furniture-models";
import { furnitureMaterial, halos } from "../../world/furniture-material";
import type { V2BuildContext } from "../types";

const { sin, cos, PI } = Math;
const { METAL, GLASS, WARM } = CAT;
const ink = 0x182332, silver = 0xbccbd4, white = 0xfaf8ef, glass = 0x14405a, gold = 0xffca24;
const sides = [-1, 1];
type Point = [number, number, number];

// Small painted markings share the body draw, including the reverse side.
const glyphs: Record<string, number[]> = {
  T: [7,2,2,2,2], U: [5,5,5,5,7], R: [7,5,7,6,5], I: [7,2,2,2,7],
  B: [6,5,6,5,6], S: [7,4,7,1,7], C: [7,4,4,4,7], L: [4,4,4,4,7], 3: [7,1,7,1,7],
};

class VehicleKit extends Kit {
  face(color: number, a: Point, b: Point, c: Point, d: Point) {
    const i = this.pos.length / 3;
    const normal = new Vector3(...b).sub(new Vector3(...a))
      .cross(new Vector3(...c).sub(new Vector3(...a))).setLength(127);
    const rgb = new Color(color).toArray().map(v => Math.round(255 * Math.sqrt(v)));
    for (const p of [a, b, c, d]) {
      this.pos.push(...p);
      this.nor.push(normal.x, normal.y, normal.z);
      this.tone.push(...rgb, CAT.PLAIN);
    }
    this.idx.push(i, i+1, i+2, i, i+2, i+3);
  }

  label(word: string, x: number, y: number, z: number, size: number) {
    const dx = Math.sign(z) * size;
    [...word].forEach((letter, i) => glyphs[letter].forEach((row, j) => {
      for (let col = 0; col < 3; col++) {
        if (!(row & (4 >> col))) continue;
        const left = x + (4*i + col - (word.length*4-1)/2)*dx, top = y + (2.5-j)*size;
        const start = col;
        while (col < 2 && (row & (2 >> col))) col++;
        const right = left + (col-start+1)*dx;
        this.face(white, [left, top-size, z], [right, top-size, z], [right, top, z], [left, top, z]);
      }
    }));
  }
}

export function createTuribus() {
  const k = new VehicleKit(), red = 0xf01628;
  k.box(0, .48, 0, 11.45, .32, 2.26, ink)
    .box(0, 1.56, 0, 11.8, 2.12, 2.48, red)
    .box(0, 2.67, 0, 11.82, .18, 2.5, gold)
    .box(0, 2.8, 0, 11.8, .13, 2.48, red)
    .box(0, 2.88, 0, 11.6, .05, 2.3, ink)
    .box(5.91, 1.79, 0, .045, 1.35, 2.32, glass, GLASS)
    .box(5.95, 1.79, 0, .04, 1.36, .065, ink)
    .box(5.92, .45, 0, .16, .19, 2.44, ink)
    .box(-5.91, 1.96, 0, .04, .96, 2.14, glass, GLASS)
    .box(5.74, 3.4, 0, .065, 1.15, 2.42, 0x5594a8, GLASS, 0, .16)
    .box(-5.82, 3.26, 0, .14, .87, 2.45, red);
  for (const s of sides) {
    k.box(0, 3.14, s*1.19, 11.8, .64, .12, red)
      .box(0, 3.84, s*1.19, 11.78, .07, .07, gold, METAL)
      .box(5.92, .81, s*.88, .08, .21, .46, 0xfff1c1, WARM)
      .box(-5.92, .91, s*1.02, .08, .51, .21, 0xff0817, WARM);
    k.label("TURIBUS", 0, 3.15, s*1.26, .1);
    for (let i = 0; i < 9; i++) {
      const x = (i-4)*1.28;
      k.box(x, 1.95, s*1.245, 1.18, 1.06, .03, glass, GLASS);
      if (i%2 === 0) k.box(x, 3.64, s*1.19, .045, .39, .045, silver, METAL);
      k.box(x, 3.03, s*.625, .15, .27, .66, silver, METAL);
      for (const z of [.38, .87]) {
        k.box(x, 3.21, z*s, .47, .12, .43, 0x932032)
          .box(x-.23, 3.46, z*s, .105, .69, .44, i%3 ? gold : 0xff8630);
      }
    }
    for (const x of [-4.3, -3.02, 3.77]) {
      k.pipe([[x, .51, s*.94], [x, .51, s*1.29]], .51, .51, 14, ink)
        .disc(x, .51, s*1.29, .51, 14, ink, 0, s)
        .disc(x, .51, s*1.3, .31, 12, silver, METAL, s)
        .disc(x, .51, s*1.31, .13, 8, ink, METAL, s);
    }
  }
  for (const x of [4.72, -1.96]) {
    k.box(x, 1.52, 1.27, 1.15, 2.11, .04, ink);
    for (const s of sides) k.box(x+s*.268, 1.67, 1.3, .47, 1.62, .035, glass, GLASS);
  }
  return k.geometry();
}

// Sampled from the local Reforma carriageways, including the two sides of the
// Ángel and the turns around Glorieta de la Palma and La Diana.
function reformaLoop() {
  const points = [
    [-92,52], [-57,35], [-45,30], [-33,39], [-15,48], [8,50], [27,43], [42,28], [50,6],
    [50,-11], [63,-24], [96,-40], [272,-128], [355,-169], [377,-179], [391,-173],
    [413,-167], [432,-171], [446,-184], [453,-202], [449,-221], [438,-236], [419,-244],
    [398,-241], [381,-226], [375,-205], [373,-193], [353,-183], [275,-144], [95,-55],
    [61,-38], [44,-32], [29,-41], [5,-49], [-17,-47], [-34,-36], [-47,-16], [-50,6],
    [-53,18], [-67,25], [-102,43], [-281,132], [-362,172], [-387,185], [-404,178],
    [-419,176], [-438,184], [-448,207], [-441,227], [-423,238], [-402,236], [-387,220],
    [-382,201], [-365,190], [-275,144],
  ];
  // Keep knot spacing comparable on the long straights and round each
  // junction before building the distance lookup for constant speed.
  const knots: Vector3[] = [];
  points.forEach(([x, z], i) => {
    const [nx, nz] = points[(i+1)%points.length];
    const steps = Math.ceil(Math.hypot(nx-x, nz-z)/20);
    for (let j = 0; j < steps; j++)
      knots.push(new Vector3(x+(nx-x)*j/steps, 0, z+(nz-z)*j/steps));
  });
  const turns = knots.flatMap((p, i) => {
    const next = knots[(i+1)%knots.length];
    return [p.clone().lerp(next, .25), p.clone().lerp(next, .75)];
  });
  const loop = new CatmullRomCurve3(turns, true, "catmullrom");
  loop.arcLengthDivisions = turns.length*24;
  return loop;
}

export function createSSCHelicopter() {
  const k = new VehicleKit(), navy = 0x122e56;
  k.pipe([[-1.8, .15, 0], [-7.65, .93, 0]], .63, .14, 9, navy)
    .ball(-1.1, .03, 0, 1.28, 12, 7, navy, METAL, .92)
    .box(.15, -.15, 0, 3.06, 1.82, 2.22, navy)
    .ball(1.53, -.03, 0, 1.22, 14, 8, glass, GLASS, .91)
    .box(-.29, 1, 0, 2.93, .65, 1.6, white)
    .pipe([[0, 1.27, 0], [0, 1.97, 0]], .16, .11, 8, silver, METAL)
    .box(-7.25, 1.32, 0, .82, 2.14, .14, navy)
    .box(-7.25, 2.25, 0, .84, .29, .16, gold)
    .box(-5.84, .72, 0, .71, .095, 3.08, white)
    .ball(1.38, -1.08, 0, .29, 8, 4, ink, METAL);
  for (const s of sides) {
    k.box(.52, .28, 1.119*s, 2.15, .87, .045, glass, GLASS)
      .box(.69, .28, 1.15*s, .095, .92, .04, white)
      .box(.17, -.25, 1.12*s, 3.1, .12, .06, gold)
      .pipe([[-2.1, -1.55, s*1.22], [1.96, -1.55, s*1.22], [2.35, -1.3, s*1.22]], .087, .087, 6, silver, METAL);
    k.label("SSC", .23, -.66, s*1.13, .115);
    for (const x of [-1.12, 1.21])
      k.pipe([[x, -.83, s*.77], [x, -1.55, s*1.22]], .085, .085, 5, ink);
  }
  return k.geometry();
}

function searchlight() {
  // The interpolated view normal softens the silhouette. Fade the wide end
  // before it reaches street level, with no scene lights or shadow passes.
  const material = new ShaderMaterial({
    transparent: true, blending: AdditiveBlending, depthWrite: false,
    uniforms: { intensity: { value: 0 } },
    vertexShader: `
      varying vec3 vN, vView;
      varying float vDepth;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vView = -p.xyz;
        vN = normalMatrix * normal;
        vDepth = 1. - uv.y;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float intensity;
      varying vec3 vN, vView;
      varying float vDepth;
      void main() {
        float rim = max(0., dot(normalize(vN), normalize(vView)));
        float glow = rim * rim * (1. - smoothstep(.1, 1., vDepth)) / (1. + 6. * vDepth);
        gl_FragColor = vec4(.72, .85, 1., glow * intensity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const cone = new Mesh(new CylinderGeometry(.19, 31, 256, 24, 1, true).translate(0, -128, 0), material);
  cone.name = "SSC searchlight";
  cone.position.set(1.38, -1.26, 0);
  return cone;
}

export function createAirliner() {
  const k = new VehicleKit(), blue = 0x17458b, coral = 0xf6394d;
  // Taper the nose and lift the aft fuselage into the tail.
  k.pipe([[-20, 1.1, 0], [-12, 0, 0]], .1, 2.06, 14, white)
    .pipe([[-12.32, 0, 0], [14.18, 0, 0]], 2.06, 2.06, 14, white)
    .pipe([[14, 0, 0], [17.8, -.3, 0]], 2.06, 1.13, 14, white)
    .ball(17.73, -.3, 0, 1.14, 12, 6, white)
    .box(16.7, .57, 0, 1.96, .54, 2.45, glass, GLASS);
  k.box(-18.21, 8.52, 0, 2.51, .42, .32, coral);
  for (const s of sides) {
    k.face(blue, [-15-4*s, 1, s*.12], [-15+4*s, 1, s*.12],
      [-18.2+1.2*s, 8.6, s*.12], [-18.2-1.2*s, 8.6, s*.12]);
    k.box(1, -.36, s*2, 25, .32, .12, blue);
    for (let i = 0; i < 28; i++) k.box(-11+i*.91, .34, s*2.02, .4, .43, .085, glass, GLASS);
    for (const [x, y, span, sweep, chord, tip] of [[4, -.75, 18, 9, 8, 1.48], [-13, 1, 7, 4.2, 4, 1.25]]) {
      const a: Point = [x, y, 0], b: Point = [x-chord, y, 0];
      const c: Point = [x-sweep-tip, y+span*.078, s*span], d: Point = [x-sweep, y+span*.078, s*span];
      k.face(s > 0 ? white : silver, a, b, c, d);
      k.face(s > 0 ? silver : white, d, c, b, a);
      k.pipe([a, d], .28, .07, 5, silver, METAL);
    }
    k.box(-5.78, 1.32, s*18, 1.47, 1.5, .16, blue, 0, 0, s*.24)
      .box(.5, -1, s*6.1, 2.3, 1.63, .36, silver)
      .pipe([[-1.25, -2, s*6.1], [2.9, -2, s*6.1]], .97, 1.34, 12, blue)
      .pipe([[2.9, -2, s*6.1], [3.2, -2, s*6.1]], 1.34, 1.33, 12, silver, METAL)
      .pipe([[3.2, -2, s*6.1], [3.21, -2, s*6.1]], 1.33, .01, 12, ink)
      .pipe([[-1.25, -2, s*6.1], [-1.26, -2, s*6.1]], .97, .01, 12, ink);
  }
  return k.geometry();
}

export function createCablebusCabin() {
  // The origin is the grip. Sway rotates the hanger about the cable.
  const k = new VehicleKit(), blue = 0x4ec3e0;
  k.box(0, 0, 0, .84, .23, .27, ink, METAL)
    .pipe([[0, 0, 0], [0, -.34, -.52], [0, -1.47, -.52], [0, -1.64, 0]], .098, .098, 6, silver, METAL)
    .box(0, -1.71, 0, 1.95, .19, 1.71, white)
    .box(0, -1.9, 0, 2.52, .24, 2.13, blue)
    .box(0, -2.68, 0, 2.43, 1.4, 2.05, glass, GLASS)
    .box(0, -3.37, 0, 2.48, .084, 2.09, white)
    .box(0, -3.72, 0, 2.51, .62, 2.12, blue)
    .box(0, -4.09, 0, 2.2, .15, 1.88, ink);
  for (const s of sides) {
    k.box(0, -2.68, s*1.037, .062, 1.4, .05, ink)
      .box(s*1.21, -2.68, 0, .05, 1.4, .07, ink);
    for (const t of sides) k.box(t*1.17, -2.68, s*.99, .14, 1.42, .13, blue);
    k.label("L3", 0, -3.71, s*1.07, .084);
  }
  return k.geometry();
}

function cableSpan(context: V2BuildContext, material: MeshStandardMaterial) {
  // First stretch of Línea 3 west of Los Pinos / Constituyentes.
  const a = context.project(19.413044, -99.191456), b = context.project(19.412012, -99.193167);
  const length = Math.hypot(b.x-a.x, b.z-a.z);
  const ya = context.elevation(a.x, a.z), yb = context.elevation(b.x, b.z);
  const height = (u: number) => 32 + (yb-ya+3)*u - 16*u*(1-u);
  const k = new Kit(), wire: Point[] = [];
  for (let i = 0; i <= 24; i++) wire.push([length*i/24, height(i/24), 0]);
  k.pipe(wire, .055, .055, 5, ink, METAL);
  for (const u of [0, 1]) {
    const x = u*length, y = height(u), base = u*(yb-ya);
    k.lathe(x, 0, [[1.25, base], [1.25, base+1.3], [.8, base+1.3], [.45, y-.6]], 8, silver, METAL)
      .box(x, y-.53, 0, 3.8, .39, 1.2, ink, METAL);
    for (const dx of [-1.38, -.46, .46, 1.38])
      k.pipe([[x+dx, y-.22, -.29], [x+dx, y-.22, .29]], .23, .23, 8, silver, METAL);
  }
  const span = new Mesh(k.geometry(), material), cabin = new Mesh(createCablebusCabin(), material);
  span.name = "Cablebús Línea 3";
  cabin.name = "Cablebús cabin";
  span.position.set(a.x, ya, a.z);
  span.rotation.y = Math.atan2(a.z-b.z, b.x-a.x);
  span.add(cabin);
  function move(t: number) {
    const u = .5 + .48*sin(t*.053);
    cabin.position.set(length*u, height(u), 0);
    cabin.rotation.x = .023*sin(t*1.16);
  }
  return { span, move };
}

/** Installs all four actors. Pass seconds and a 0..1 night factor, or let
 * the game System loop supply the shared city clock. */
export function createExtraVehicles(context: V2BuildContext) {
  const group = new Group(), night = { value: context.env.uNight.value };
  group.name = "CDMX extra vehicles";
  function paint() {
    const m = furnitureMaterial(), compile = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
      compile.call(m, shader, renderer);
      shader.uniforms.uNight = night;
    };
    return m;
  }
  const material = paint(), jetPaint = paint();
  jetPaint.transparent = true;
  const bus = new Mesh(createTuribus(), material), helicopter = new Mesh(createSSCHelicopter(), material);
  const jet = new Mesh(createAirliner(), jetPaint), cable = cableSpan(context, material);
  bus.name = "Turibús CDMX";
  bus.castShadow = bus.receiveShadow = true;
  helicopter.name = "SSC patrol";
  jet.name = "AICM approach";

  const main = new Mesh(new Kit().box(0, 0, 0, 12.6, .07, .31, ink)
    .box(0, .01, 0, .31, .07, 12.6, ink).ball(0, 0, 0, .24, 6, 3, silver, METAL).geometry(), material);
  const tail = new Mesh(new Kit().box(0, 0, 0, 2.23, .15, .07, white)
    .box(0, 0, 0, .15, 2.23, .07, ink).geometry(), material);
  main.name = "Main rotor";
  tail.name = "Tail rotor";
  main.position.y = 1.95;
  tail.position.set(-7.27, 1.19, .22);
  const beam = searchlight();
  helicopter.add(main, tail, beam);

  const glow = halos(9), lamp = new Vector3();
  // Drive brightness here so aerial strobes remain visible in daylight too.
  glow.mesh.material.uniforms.uNight = { value: 1 };
  function light(body: Mesh, x: number, y: number, z: number, size: number, r: number, g: number, b: number) {
    lamp.set(x, y, z).applyMatrix4(body.matrixWorld);
    glow.push(lamp.x, lamp.y, lamp.z, size, r, g, b, 4);
  }
  group.add(bus, helicopter, jet, cable.span, glow.mesh);
  context.game.scene.add(group);
  const route = reformaLoop(), length = route.getLength();
  const ahead = new Vector3(), behind = new Vector3();
  let time = 0;

  function update(dt: number, nightFactor: number | Game = context.env.uNight.value) {
    time += dt;
    const n = typeof nightFactor === "number" ? MathUtils.clamp(nightFactor, 0, 1) : context.env.uNight.value;
    night.value = n;
    const distance = time*6.2 % length;
    route.getPointAt(distance/length, bus.position);
    route.getPointAt(((distance+3.7)%length)/length, ahead);
    route.getPointAt(((distance+length-3.7)%length)/length, behind);
    bus.rotation.y = Math.atan2(behind.z-ahead.z, ahead.x-behind.x);
    bus.position.y = context.elevation(bus.position.x, bus.position.z);

    const phase = time*2*PI/240;
    helicopter.position.set(1640-2020*cos(phase), 283+14*sin(phase*3), -470+565*sin(phase)+450*cos(phase));
    helicopter.rotation.set(.13+.055*cos(phase*2), Math.atan2(450*sin(phase)-565*cos(phase), 2020*sin(phase)), -.035, "YXZ");
    main.rotation.y = time*24;
    tail.rotation.z = time*73;
    beam.visible = n > .02;
    beam.material.uniforms.intensity.value = .47*n;
    beam.rotation.set(.21*sin(time*.34), 0, .16+.12*cos(time*.22));

    // Fade at both ends of the approach so the 45 second reset is hidden.
    const u = ((time+12)%45)/45;
    jet.position.set(-1360+4650*u, 605-287*u, 2650-2930*u);
    jet.rotation.set(0, Math.atan2(2930, 4650), -.052, "YXZ");
    jetPaint.opacity = MathUtils.smoothstep(Math.min(u, 1-u), 0, .085);
    jet.visible = jetPaint.opacity > .001;
    cable.move(time);

    group.updateMatrixWorld();
    glow.begin();
    const blink = time%1.32 < .16, flash = time%1.1;
    for (const s of sides) {
      if (n > .02) {
        light(bus, 6, .81, .88*s, .79, 2*n, 1.64*n, n);
        light(bus, -6, .91, 1.02*s, .63, 1.7*n, .04*n, .015*n);
      }
      if (blink) light(helicopter, -5.84, .72, 1.55*s, 2.1, s < 0 ? 5 : .1, s > 0 ? 5 : .04, .16);
      if (flash < .08 || (flash > .17 && flash < .25)) {
        const power = 10*jetPaint.opacity;
        light(jet, -5.78, 2, s*18.18, 7, power, power, power);
      }
    }
    if (beam.visible) light(helicopter, 1.38, -1.31, 0, 3, 3*n, 3*n, 4*n);
    glow.end();
  }

  update(0);
  return {
    name: "extraVehicles", group, update,
    dispose() {
      group.removeFromParent();
      group.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); });
      for (const m of [material, jetPaint, beam.material, glow.mesh.material]) m.dispose();
    },
  };
}
