import type { BufferGeometry, MeshStandardMaterial, MeshStandardMaterialParameters } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress } from "../../core/env.ts";
import type { V2LandmarkSpec } from "../types";

type Three = typeof import("three");
type Finish = MeshStandardMaterial;
const sides = [-1, 1];
const pi = Math.PI;

function workshop(T: Three, name: string) {
  const parts = new Map<Finish, BufferGeometry[]>();
  function finish(label: string, color: number, options: MeshStandardMaterialParameters = {}, uplight = false) {
    const material = new T.MeshStandardMaterial({ name: label, color, roughness: 0.76, ...options });
    return dress(material, uplight ? "san-agustin-stone" : "polanco-extra", shader => {
      // The stonework is batched in local metres. Project light from the church
      // steps and the belfry cornice without adding lights to the whole city.
      if (uplight) {
        shader.vertexShader = "varying vec3 vStone;\n" + shader.vertexShader.replace(
          "#include <begin_vertex>", "#include <begin_vertex>\nvStone = position;");
        shader.fragmentShader = "varying vec3 vStone;\n" + shader.fragmentShader;
      }
      shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `
        #include <emissivemap_fragment>
        totalEmissiveRadiance *= uNight;
        ${uplight ? `
          float h = max(0., vStone.y - (vStone.x < -7.5 && vStone.y > 23. ? 23. : 1.));
          float dx = abs(mod(vStone.x + 2.25, 4.5) - 2.25);
          float beam = dx / (.22 + h * .22);
          float glow = exp(-beam * beam - h * .155) * smoothstep(7., 11., vStone.z);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.54,.16) * uNight * (.12 + 1.9 * glow);
        ` : ""}
      `);
    });
  }
  function add(m: Finish, g: BufferGeometry) {
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    if (!parts.has(m)) parts.set(m, []);
    parts.get(m)!.push(g);
  }
  function box(m: Finish, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    add(m, new T.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y, z));
  }
  function post(m: Finish, x: number, y: number, z: number, r: number, h: number, n = 12, top = r) {
    add(m, new T.CylinderGeometry(top, r, h, n).translate(x, y, z));
  }
  function sign(text: string, x: number, y: number, z: number, width: number, font = "sans-serif") {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 102px " + font;
    ctx.fillStyle = "#fff4d9";
    ctx.fillText(text, 512, 68, 990);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const ink = finish(text, 0xffffff, { map, alphaTest: 0.4, emissiveMap: map, emissive: 0xffd28c, emissiveIntensity: 1.3 });
    add(ink, new T.PlaneGeometry(width, width / 8).translate(x, y, z));
  }
  function build() {
    const group = new T.Group();
    group.name = name;
    for (const [material, geometries] of parts) {
      const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries);
      if (geometries.length > 1) geometries.forEach(g => g.dispose());
      const mesh = new T.Mesh(geometry, material);
      mesh.name = material.name;
      mesh.castShadow = material.emissive.getHex() === 0;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return { group };
  }
  return { finish, add, box, post, sign, build };
}

// A solid lintel following the intrados leaves a real opening below the arch.
function lintel(T: Three, radius: number, halfWidth: number, height: number, depth: number) {
  const shape = new T.Shape();
  shape.moveTo(-halfWidth, 0);
  shape.lineTo(-radius, 0);
  shape.absarc(0, 0, radius, pi, 0, true);
  shape.lineTo(halfWidth, 0);
  shape.lineTo(halfWidth, height);
  shape.lineTo(-halfWidth, height);
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
}

function telcel(T: Three) {
  const { finish, add, box, post, sign, build } = workshop(T, "Teatro Telcel y Plaza Carso");
  const shell = finish("White porcelain", 0xf2f1ed, { roughness: 0.4 });
  const stone = finish("Plaza paving", 0xb7b4ad);
  const frame = finish("Anodized frames", 0x26333d, { metalness: 0.5, roughness: 0.3 });
  const glass = finish("Foyer glass", 0x386276, { metalness: 0.52, roughness: 0.13, emissive: 0xffbf78, emissiveIntensity: 0.34 });
  const sky = finish("Canopy glazing", 0x9fc3cf, { metalness: 0.4, roughness: 0.16 });
  const lamp = finish("Marquee bulbs", 0xffeed1, { emissive: 0xffbb60, emissiveIntensity: 3.2 });
  const wine = finish("Auditorium red", 0x952e35, { emissive: 0xff4522, emissiveIntensity: 0.24 });
  box(stone, 0, 0.13, 0, 58, 0.26, 41);
  box(shell, 0, 9.13, -8, 46, 17.74, 20);
  box(frame, 0, 18.17, -8, 45.6, 0.34, 19.6);
  box(shell, -4, 19.7, -10, 26, 3, 11);
  box(glass, 0, 6.63, 5, 44, 12.74, 8);
  for (const s of sides) {
    box(shell, s * 22.5, 6.63, 5.6, 1, 12.74, 8);
    for (let i = 0; i < 10; i++) {
      box(stone, s * 23.07, 9.4, -16.6 + i * 1.86, 0.18, 16.7, 0.24);
    }
  }
  for (let i = -10; i <= 10; i++) box(frame, i * 2.1, 6.63, 9.04, 0.09, 12.74, 0.15);
  for (const y of [3.6, 6.3, 9.6]) box(frame, 0, y, 9.09, 44, 0.12, 0.13);

  // The sun screen folds away from the glass above the cantilevered blade.
  box(shell, 0, 13.3, 5.8, 46, 0.6, 8.4);
  for (let i = -18; i <= 18; i++) {
    const a = Math.sin(i * 0.24);
    box(shell, i * 1.22, 10.1, 9.75, 0.16, 6.2, 1.6 + 0.64 * a, a * 0.55);
  }
  box(frame, 0, 5.88, 12.2, 35, 1.92, 7);
  box(shell, 0, 6.99, 12.2, 35.8, 0.3, 7.7);
  box(shell, 0, 4.82, 12.2, 35.8, 0.2, 7.7);
  sign("TEATRO TELCEL", 0, 5.88, 15.74, 14);
  for (const s of sides) {
    for (let row = -1; row <= 1; row++) {
      box(lamp, s * 12.4, 5.9 + row * 0.26, 15.73, 8.5 - Math.abs(row), 0.055, 0.08);
    }
    box(lamp, s * 17.54, 5.86, 12.2, 0.1, 0.14, 6.94);
  }
  for (let i = -24; i <= 24; i++) {
    post(lamp, i * 0.71, 4.68, 15.78, 0.13, 0.1, 8);
  }
  for (let i = -3; i <= 3; i++) {
    box(lamp, i * 4.8, 4.69, 12.05, 0.13, 0.08, 5.2);
    box(frame, i * 2.1, 1.8, 9.28, 0.08, 3.1, 0.2);
    box(shell, i * 2.1 + 0.25, 1.55, 9.36, 0.055, 0.9, 0.09);
  }

  // Glass wings on paired V-shaped supports, with inset ticket windows.
  for (const s of sides) {
    const x = 22.6 * s;
    box(sky, x, 5.1, 12.7, 9.4, 0.18, 8.3);
    for (let j = -3; j <= 3; j++) box(shell, x + j * 1.55, 5.02, 12.7, 0.15, 0.36, 8.6);
    box(shell, x, 5.05, 16.94, 9.6, 0.4, 0.2);
    for (const k of sides) {
      add(shell, new T.CylinderGeometry(0.17, 0.11, 5.34, 10).rotateZ(k * 0.47).translate(x - k * 1.21, 2.63, 15.4));
      const booth = s * 12 + k * 1.55;
      box(wine, booth, 1.96, 9.32, 3, 3.4, 0.55);
      box(glass, booth, 2.06, 9.63, 2.55, 1.56, 0.12);
      box(lamp, booth, 3.22, 9.63, 2.58, 0.1, 0.12);
      box(shell, booth, 1.27, 9.78, 2.86, 0.14, 0.56);
    }
    box(frame, s * 19, 2.14, 9.26, 2.5, 3.76, 0.32);
    box(wine, s * 19, 2.16, 9.44, 2.2, 3.4, 0.07);
    add(lamp, new T.RingGeometry(0.57, 0.67, 24).translate(s * 19, 2.5, 9.5));
    box(lamp, s * 19, 1.26, 9.5, 1.5, 0.09, 0.04);
  }
  return build();
}

function sanAgustin(T: Three) {
  const { finish, add, box, post, build } = workshop(T, "Parroquia de San Agustín Polanco");
  const stone = finish("Pink cantera", 0xc6a58c, {}, true);
  const trim = finish("Carved limestone", 0xe3c8a7, {}, true);
  const roof = finish("Oxide roof", 0x924c39);
  const door = finish("Walnut", 0x4c2e24);
  const bronze = finish("Bell bronze", 0xb78a43, { metalness: 0.58, roughness: 0.36, emissive: 0xffa442, emissiveIntensity: 0.32 });
  const blue = finish("Stained glass", 0x1b394e, { emissive: 0x5087a4, emissiveIntensity: 0.65 });
  const lamp = finish("Golden uplights", 0xffecbc, { emissive: 0xffa542, emissiveIntensity: 2.6 });
  function cross(x: number, y: number, z: number) {
    box(bronze, x, y, z, 0.2, 2.9, 0.2);
    box(bronze, x, y + 0.49, z, 1.78, 0.2, 0.2);
  }
  box(stone, 0, 0.12, 0, 36, 0.24, 48);
  for (let j = 0; j < 5; j++) box(trim, 0, 0.33 + j * 0.18, 14.6 - j * 0.42, 19 - j * 0.45, 0.18, 5.6);
  box(stone, 0, 7.8, -3, 15, 15.2, 32);
  add(roof, new T.CylinderGeometry(7.52, 7.52, 31.8, 32).rotateX(pi / 2).translate(0, 14.6, -3));
  for (const s of sides) {
    box(stone, s * 10, 5.36, -4, 5, 10.28, 30);
    box(trim, s * 10, 10.6, -4, 5.7, 0.5, 30.6);
    for (let j = 0; j < 6; j++) {
      const z = -18 + j * 5.6;
      box(stone, s * 12.7, 5.26, z, 1.18, 10.08, 1.14);
      box(trim, s * 12.7, 9.93, z, 1.52, 0.4, 1.46);
      if (j === 5) continue;
      box(blue, s * 12.52, 5.46, z + 2.8, 0.09, 4.28, 2.1);
      add(blue, new T.CircleGeometry(1.05, 12, 0, pi).rotateY(s * pi / 2).translate(s * 12.57, 7.6, z + 2.8));
      box(trim, s * 12.61, 5.62, z + 2.8, 0.18, 4.62, 0.12);
      box(trim, s * 12.61, 3.26, z + 2.8, 0.28, 0.19, 2.52);
    }
  }
  // Octagonal drum and lantern above the crossing.
  post(stone, 0, 21.6, -10, 7.25, 5, 8);
  post(trim, 0, 24.1, -10, 7.58, 0.52, 8);
  add(roof, new T.SphereGeometry(7.15, 24, 8, 0, 2 * pi, 0, pi / 2).scale(1, 0.86, 1).translate(0, 24.33, -10));
  post(trim, 0, 30.85, -10, 1.12, 1.7, 8);
  post(roof, 0, 32, -10, 1.3, 0.9, 8, 0.16);
  cross(0, 33.8, -10);

  // The portal's stepped archivolts frame a recessed pair of timber leaves.
  box(stone, 0, 9.24, 13.12, 16.8, 18, 0.84);
  const gable = new T.Shape();
  gable.absarc(0, 0, 6.1, 0, pi, false);
  gable.closePath();
  add(stone, new T.ExtrudeGeometry(gable, { depth: 0.94, bevelEnabled: false, curveSegments: 12 })
    .translate(0, 18.2, 12.61));
  add(trim, new T.TorusGeometry(6.1, 0.39, 6, 24, pi).translate(0, 18.2, 13.56));
  cross(0, 25.92, 13.55);
  box(door, 0, 3.82, 13.61, 5.6, 5.36, 0.18);
  add(door, new T.CircleGeometry(2.8, 24, 0, pi).translate(0, 6.5, 13.7));
  box(bronze, 0, 3.8, 13.75, 0.07, 5.3, 0.08);
  for (const r of [2.98, 3.5]) {
    add(trim, new T.TorusGeometry(r, 0.23, 6, 24, pi).translate(0, 6.5, 13.78));
  }
  for (const s of sides) {
    for (const y of [2.54, 5.09]) {
      box(door, s * 1.4, y, 13.76, 2.16, 2.09, 0.12);
      for (const k of sides) box(bronze, s * 2.03, y + k * 0.79, 13.85, 1.38, 0.09, 0.08);
    }
    add(bronze, new T.TorusGeometry(0.15, 0.04, 5, 12).translate(s * 0.48, 3.29, 13.9));
    for (const x of [3.12, 4.5, 7.46]) {
      const h = x === 3.12 ? 5.36 : 16.8;
      post(trim, s * x, 1.14 + h / 2, 13.84, 0.45, h, 12, 0.36);
      for (const y of [1.47, h + 0.72, h + 1.1]) box(trim, x * s, y, 13.88, 1.16, 0.31, 1.16);
    }
    for (const y of [5.8, 12.8]) {
      box(blue, s * 6, y, 13.59, 1.36, 3.2, 0.14);
      add(blue, new T.CircleGeometry(0.68, 12, 0, pi).translate(s * 6, y + 1.6, 13.66));
      add(trim, new T.TorusGeometry(0.78, 0.13, 5, 12, pi).translate(s * 6, y + 1.6, 13.68));
      box(trim, s * 6, y - 1.67, 13.77, 1.76, 0.2, 0.55);
    }
    box(lamp, s * 4.5, 1.22, 14.64, 0.62, 0.14, 0.28);
  }
  box(trim, 0, 10.43, 13.88, 9.94, 0.43, 1.02);
  box(trim, 0, 9.9, 13.78, 0.78, 1.29, 0.92);
  add(blue, new T.CircleGeometry(2.67, 36).translate(0, 14.58, 13.62));
  add(trim, new T.TorusGeometry(2.7, 0.29, 6, 36).translate(0, 14.58, 13.76));
  for (let i = 0; i < 10; i++) {
    add(trim, new T.RingGeometry(0.84, 1, 16).scale(0.48, 1.11, 1)
      .translate(0, 1.46, 0).rotateZ(i * pi / 5).translate(0, 14.58, 13.75));
  }
  add(bronze, new T.CircleGeometry(0.46, 16).translate(0, 14.58, 13.77));

  // A deep, open belfry sits on the banded square shaft.
  const tx = -11.25, tz = 10.8;
  box(stone, tx, 11.6, tz, 7.2, 22.8, 7.2);
  for (const y of [1.25, 10.56, 18.16, 22.44, 23.02, 31.3, 31.89]) {
    const span = y > 22 ? 8.26 : 7.77;
    box(trim, tx, y, tz, span, 0.46, span);
  }
  for (const s of sides) {
    box(lamp, tx + s * 2.25, 0.35, 14.86, 0.65, 0.18, 0.3);
    box(lamp, tx + s * 2.25, 23.31, 14.54, 0.55, 0.13, 0.26);
    for (const k of sides) {
      box(trim, tx + 3.42 * s, 11.31, tz + 3.42 * k, 0.72, 22.1, 0.72);
      box(stone, tx + 2.63 * s, 25.68, tz + 2.63 * k, 1.74, 4.86, 1.74);
      box(trim, tx + 2.63 * s, 27.94, tz + 2.63 * k, 2.01, 0.42, 2.01);
      post(trim, tx + 3.26 * s, 32.94, tz + 3.26 * k, 0.47, 1.7, 8, 0.1);
    }
  }
  for (let j = 0; j < 4; j++) {
    const a = j * pi / 2;
    add(stone, lintel(T, 1.76, 3.5, 3.28, 0.8).translate(0, 28.04, 2.7).rotateY(a).translate(tx, 0, tz));
    add(trim, new T.TorusGeometry(1.91, 0.19, 5, 16, pi).translate(0, 28.04, 3.55).rotateY(a).translate(tx, 0, tz));
    for (const y of [6.18, 14.32, 20.33]) {
      add(blue, new T.BoxGeometry(1.29, 2.84, 0.12).translate(0, y, 3.62).rotateY(a).translate(tx, 0, tz));
      add(trim, new T.BoxGeometry(1.87, 0.22, 0.4).translate(0, y - 1.49, 3.7).rotateY(a).translate(tx, 0, tz));
    }
  }
  post(door, tx, 29.59, tz, 0.16, 3.7);
  post(bronze, tx, 27.15, tz, 1.05, 1.86, 16, 0.58);
  post(bronze, tx, 25.99, tz, 1.48, 0.48, 16, 1.05);
  post(bronze, tx, 25.55, tz, 0.24, 0.45);
  post(stone, tx, 33.3, tz, 3.49, 2.55, 8);
  post(trim, tx, 34.54, tz, 3.7, 0.43, 8);
  add(roof, new T.SphereGeometry(3.46, 16, 8, 0, 2 * pi, 0, pi / 2).scale(1, 1.35, 1).translate(tx, 34.7, tz));
  post(trim, tx, 39.46, tz, 0.52, 1.02, 8, 0.26);
  cross(tx, 41.3, tz);
  return build();
}

function presidente(T: Three) {
  const { finish, add, box, post, sign, build } = workshop(T, "Presidente InterContinental · Campos Elíseos");
  const cream = finish("Cream precast concrete", 0xe7d9bb);
  const stone = finish("Portico travertine", 0xb5a58e);
  const dark = finish("Recessed spandrels", 0x293539);
  const brass = finish("Brass trim", 0xc09a54, { metalness: 0.6, roughness: 0.32 });
  const lamp = finish("Portico lighting", 0xffe6b5, { emissive: 0xffbf63, emissiveIntensity: 1.9 });
  const lobby = finish("Amber lobby glazing", 0x4d676d, { metalness: 0.46, roughness: 0.14, emissive: 0xffc684, emissiveIntensity: 0.68 });
  const panes = [0x344a57, 0x59747d, 0x506970, 0x69848c].map((color, i) =>
    finish(["Smoked glass", "Sky reflection", "Reading lamps", "Suite lighting"][i], color, {
      roughness: 0.15, metalness: 0.51, emissive: i === 3 ? 0xffe6be : 0xffb669,
      emissiveIntensity: [0, 0.08, 0.62, 1.07][i],
    }));

  // Two public levels, including the porte-cochère facing Campos Elíseos.
  box(stone, 0, 0.15, 0, 66, 0.3, 46);
  box(lobby, 0, 5.15, -2, 54, 9.7, 27);
  for (const y of [5.4, 9.8]) {
    box(cream, 0, y, -2, 58, 0.62, 31);
    box(lamp, 0, y - 0.36, -2, 57.6, 0.12, 30.6);
  }
  for (const s of sides) {
    for (let j = -5; j <= 5; j++) {
      box(stone, j * 5.4, 5.1, -2 + 14.45 * s, 0.71, 9.6, 0.78);
      if (j > -5) box(brass, j * 5.4 - 1.35, 5.1, -2 + 13.51 * s, 0.08, 9.6, 0.14);
      if (j < 5) box(brass, j * 5.4 + 1.35, 5.1, -2 + 13.51 * s, 0.08, 9.6, 0.14);
    }
    for (let j = -2; j <= 2; j++) box(stone, s * 27.8, 5.1, -2 + 5.4 * j, 0.78, 9.6, 0.71);
    post(brass, 10.9 * s, 2.56, 19.5, 0.26, 4.52);
    box(lamp, 10.9 * s, 4.74, 16.5, 0.18, 0.08, 7.9);
  }
  box(cream, 0, 5.26, 16.55, 26, 0.94, 9);
  box(dark, 0, 5.26, 21.09, 25.9, 0.78, 0.12);
  sign("PRESIDENTE  INTERCONTINENTAL", 0, 5.26, 21.17, 9, "serif");

  const base = 10.11, levels = 40, rise = 3.05, height = levels * rise, roof = base + height;
  box(dark, 0, base + height / 2, -2, 44.94, height, 19.94);
  // Pack each room into four vertices. Full-height piers cast real shadows
  // across the recessed glazing, which varies by suite and floor at dusk.
  const windows = panes.map(() => ({ positions: [] as number[], indices: [] as number[] }));
  for (let face = 0; face < 4; face++) {
    const angle = face * pi / 2, c = Math.cos(angle), s = Math.sin(angle);
    const bays = face % 2 ? 8 : 18, depth = face % 2 ? 22.5 : 10;
    for (let i = 0; i <= bays; i++) {
      const x = (i - bays / 2) * 2.5;
      const width = i === 0 || i === bays ? 1.24 : i % 3 === 0 ? 0.76 : 0.43;
      add(cream, new T.BoxGeometry(width, height, 1.28).translate(x, base + height / 2, depth + 0.13)
        .rotateY(angle).translate(0, 0, -2));
      if (i === bays) continue;
      for (let floor = 0; floor < levels; floor++) {
        const key = 811 * face + 31 * floor + i;
        const seed = Math.sin(key * 17.71 + 3.41) * 7919;
        const light = seed - Math.floor(seed);
        const lit = light > (i % 3 === 1 ? 0.29 : 0.68);
        const batch = windows[lit ? (light > 0.83 ? 3 : 2) : key % 2];
        const y = base + floor * rise + 0.42, n = batch.positions.length / 3;
        for (const u of [x, x + 2.5]) {
          const px = c * u + s * depth, pz = c * depth - s * u - 2;
          batch.positions.push(px, y, pz, px, y + 2.19, pz);
        }
        batch.indices.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
      }
    }
  }
  windows.forEach(({ positions, indices }, i) => {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    add(panes[i], g);
  });
  box(cream, 0, roof + 1.42, -2, 46.8, 2.84, 21.8);
  box(brass, 0, roof + 2.91, -2, 46.94, 0.15, 21.94);
  box(dark, 0, roof + 4.55, -2, 32, 3.15, 14);
  for (let i = 0; i < 6; i++) box(stone, 0, roof + 3.21 + i * 0.51, -2, 32.5, 0.14, 14.5);
  for (const s of sides) {
    box(lamp, 0, roof + 0.14, -2 + s * 10.96, 46.6, 0.14, 0.14);
    add(brass, new T.RingGeometry(0.92, 1.07, 32).scale(1.42, 1, 1).rotateY(s > 0 ? 0 : pi)
      .translate(0, roof + 1.58, -2 + s * 10.97));
    box(lamp, 0, roof + 1.58, -2 + s * 10.97, 0.24, 1.3, 0.1);
    for (const k of sides) box(lamp, 0, roof + 1.58 + k * 0.64, -2 + s * 10.97, 0.88, 0.13, 0.1);
  }
  return build();
}

function masaryk(T: Three) {
  const { finish, add, box, post, sign, build } = workshop(T, "Avenida Presidente Masaryk");
  const stone = finish("Honed limestone", 0xe4d6bd);
  const trim = finish("Cut limestone", 0xf5ebd4);
  const paving = finish("Sandstone terrace", 0xbaab98);
  const black = finish("Patinated bronze", 0x222c28, { metalness: 0.44, roughness: 0.36 });
  const gold = finish("Brushed brass", 0xbf934a, { metalness: 0.58, roughness: 0.33 });
  const glass = finish("Upper glazing", 0x385457, { metalness: 0.43, roughness: 0.16, emissive: 0xffcb83, emissiveIntensity: 0.23 });
  const display = finish("Silk display panels", 0xd3a675, { emissive: 0xffbd75, emissiveIntensity: 1.05 });
  const lamp = finish("Cove lighting", 0xffefd1, { emissive: 0xffc983, emissiveIntensity: 2.3 });
  const fabric = finish("Bottle green canvas", 0x16463e);
  const wood = finish("Hardwood", 0x725039);
  const leaves = [finish("Laurel", 0x355d34), finish("New leaves", 0x69883e)];

  box(paving, 0, 0.14, 0, 54, 0.28, 36);
  box(glass, 0, 4.7, 0, 7.2, 8.84, 0.36);
  for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) box(gold, x, 4.7, 0.22, 0.09, 8.84, 0.1);
  add(stone, lintel(T, 3.4, 3.4, 5.56, 7).translate(0, 5, 0));
  for (const r of [3.53, 3.89]) {
    add(r < 3.6 ? gold : trim, new T.TorusGeometry(r, 0.15, 6, 28, pi).translate(0, 5, 7.12));
  }
  box(trim, 0, 8.81, 7.18, 0.66, 1.1, 0.48);
  box(black, 0, 10, 7.15, 7.8, 1.04, 0.34);
  sign("M A S A R Y K", 0, 10, 7.35, 6.7, "serif");
  box(stone, 0, 5.42, -6.1, 6.8, 10.28, 12.2);
  for (const s of sides) {
    box(stone, s * 13, 5.42, -2.6, 19.2, 10.28, 19.2);
    box(gold, s * 3.5, 2.64, 7.11, 0.22, 4.72, 0.23);
    box(lamp, s * 3.34, 4.87, 3.5, 0.12, 0.12, 6.96);
  }
  box(trim, 0, 10.71, -2.6, 46.6, 0.3, 20.6);
  box(black, 0, 11, -2.6, 46.1, 0.28, 20.1);
  box(stone, 0, 11.31, -2.6, 46.4, 0.34, 20.4);

  // Continue the pilasters, display cases and shades around the east corner.
  function storefront(x: number, z: number, yaw: number) {
    function place(m: Finish, g: BufferGeometry, u: number, y: number, depth: number) {
      add(m, g.translate(u, y, depth).rotateY(yaw).translate(x, 0, z));
    }
    function panel(m: Finish, u: number, y: number, d: number, w: number, h: number, t: number) {
      place(m, new T.BoxGeometry(w, h, t), u, y, d);
    }
    panel(black, 0, 2.72, 0.07, 5.66, 4.88, 0.21);
    panel(display, 0, 2.58, 0.2, 5.23, 3.95, 0.08);
    panel(lamp, 0, 4.57, 0.26, 5.2, 0.09, 0.16);
    panel(glass, 0, 7.97, 0.06, 5.48, 3.68, 0.2);
    for (const s of sides) {
      panel(gold, s * 1.68, 2.6, 0.56, 0.065, 4.06, 0.08);
      panel(black, s * 1.35, 7.97, 0.19, 0.09, 3.68, 0.09);
      // Handbags on staggered display plinths.
      const y = 1.34 + s * 0.26;
      panel(trim, s * 0.94, (y + 0.6) / 2, 0.42, 1.12, y - 0.6, 0.42);
      panel(s > 0 ? fabric : wood, s * 0.94, y + 0.31, 0.44, 0.85, 0.62, 0.29);
      place(gold, new T.TorusGeometry(0.23, 0.036, 4, 12, pi), s * 0.94, y + 0.62, 0.46);
      panel(gold, s * 0.94, y + 0.37, 0.6, 0.14, 0.1, 0.04);
    }
    place(fabric, new T.BoxGeometry(5.61, 0.1, 1.53).rotateX(0.39), 0, 5.25, 0.81);
    panel(fabric, 0, 4.83, 1.49, 5.61, 0.34, 0.12);
    panel(gold, 0, 4.72, 1.56, 5.61, 0.04, 0.04);
    panel(trim, 0, 5.79, 0.29, 6.4, 0.24, 0.65);
    panel(lamp, 0, 9.86, 0.2, 5.47, 0.09, 0.24);
  }
  function pilaster(x: number, z: number) {
    box(trim, x, 5.42, z, 0.76, 10.28, 0.76);
    for (const y of [0.68, 5.78, 10.26]) box(stone, x, y, z, 1, 0.48, 1);
  }
  for (const s of sides) {
    for (let i = 0; i < 3; i++) storefront(s * (6.6 + i * 6.4), 7, 0);
    for (let i = 0; i <= 3; i++) pilaster(s * (3.4 + i * 6.4), 7.36);
  }
  for (let i = 0; i < 3; i++) {
    storefront(22.6, 3.8 - i * 6.4, pi / 2);
    pilaster(22.96, 0.6 - i * 6.4);
  }

  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const x = s * (6.6 + i * 6.4), z = 11.26;
      post(black, x, 1.83, z, 0.059, 3.1, 8);
      post(trim, x, 1.08, z, 0.73, 0.09);
      post(i === 1 ? fabric : trim, x, 3.15, z, 2.11, 0.77, 10, 0.11);
      post(gold, x, 3.61, z, 0.085, 0.19, 8);
      for (const k of sides) {
        const seat = x + 1.06 * k;
        box(wood, seat, 0.74, z, 0.54, 0.09, 0.57);
        box(wood, seat + 0.25 * k, 1.04, z, 0.09, 0.61, 0.57);
        for (const leg of sides) box(black, seat, 0.49, z + 0.21 * leg, 0.37, 0.43, 0.055);
      }
      const tx = s * (4.5 + 8.45 * i), tz = 15.41, h = 5.1 + (i === 1 ? 1 : 0);
      box(paving, tx, 0.57, tz, 2.31, 0.58, 2.31);
      box(leaves[0], tx, 0.91, tz, 2.08, 0.24, 2.08);
      post(wood, tx, h / 2 + 0.5, tz, 0.23, h, 8, 0.14);
      for (let j = 0; j < 4; j++) {
        const a = j * pi / 2 + i + s;
        add(leaves[j % 2], new T.IcosahedronGeometry(1, 1).rotateY(a).scale(1.98, 2.06, 1.83)
          .translate(tx + 1.06 * Math.cos(a), h + j * 0.46, tz + 1.04 * Math.sin(a)));
      }
    }
  }
  return build();
}

export const landmarks = [
  { id: "teatro_telcel", replaces: "teatro_telcel_polanco", name: "Teatro Telcel y Plaza Carso", district: "Polanco", lat: 19.4401, lon: -99.2043, heading: -0.1, radius: 36, build: telcel },
  { id: "san_agustin_polanco", replaces: "parroquia_san_agustin_polanco", name: "Parroquia de San Agustín Polanco", district: "Polanco", lat: 19.4332, lon: -99.1932, radius: 30, heading: 0, build: sanAgustin },
  { id: "presidente_intercontinental", replaces: "hotel_presidente_polanco", name: "Hotel Presidente InterContinental · Campos Elíseos", district: "Polanco", lat: 19.4272, lon: -99.1928, heading: 0.13, radius: 41, build: presidente },
  { id: "masaryk_boutiques", footprint: [50, 30], name: "Avenida Presidente Masaryk · Boutiques", district: "Polanco", lat: 19.4316, lon: -99.1945, radius: 33, build: masaryk },
] satisfies V2LandmarkSpec[];

export default landmarks;
