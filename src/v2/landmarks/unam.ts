// Ciudad Universitaria. Local metres, east +X, south +Z.
import type { BufferGeometry, Matrix4, MeshStandardMaterial, Texture } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { V2BuildContext } from "../types";
import { dress } from "../../core/env.ts";

type Three = typeof import("three");
type Paint = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const signs = [-1, 1];
const concrete = 0xd6cfbb, basalt = 0x494448, bronze = 0x343b3b;

function random(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function painted(T: Three, width: number, height: number, draw: (p: Paint) => void) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const p = canvas.getContext("2d");
  if (!p) return null;
  draw(p);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function model(T: Three, name: string) {
  const group = new T.Group();
  group.name = name;

  // Use the city's dusk transition. Emission can come from the painted stone
  // itself (a wash of light), or from a separate lamp colour behind glass.
  function surface(map: Texture | null = null, wash = 0.12, light = 0, power = 1) {
    const mat = new T.MeshStandardMaterial({
      map, roughness: light ? 0.27 : 0.89, emissive: light, emissiveIntensity: power,
    });
    return dress(mat, "cu-" + wash, (s) => {
      s.fragmentShader = s.fragmentShader.replace("#include <emissivemap_fragment>", `
        #include <emissivemap_fragment>
        totalEmissiveRadiance = smoothstep(.08, .91, uNight) *
          (totalEmissiveRadiance + diffuseColor.rgb * vec3(1., .83, .6) * ${wash.toFixed(3)});
      `);
    });
  }

  const stone = surface();
  const glass = surface(null, 0.02, 0xffba68, 1.15);
  function add(geometry: BufferGeometry, material: MeshStandardMaterial | MeshStandardMaterial[], label: string) {
    const mesh = new T.Mesh(geometry, material);
    mesh.name = label;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Batch repeated frames, concrete strips and glazing by material.
  const boxes = new Map<MeshStandardMaterial, { matrix: Matrix4; color: number }[]>();
  const pose = new T.Object3D();
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number,
    material = stone, yaw = 0, pitch = 0, roll = 0) {
    pose.position.set(x, y, z);
    pose.rotation.set(pitch, yaw, roll, "YXZ");
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    if (!boxes.has(material)) boxes.set(material, []);
    boxes.get(material)!.push({ matrix: pose.matrix.clone(), color });
  }
  function finish() {
    const cube = new T.BoxGeometry();
    const rgb = new T.Color();
    for (const [material, parts] of boxes) {
      const batch = new T.InstancedMesh(cube, material, parts.length);
      parts.forEach(({ matrix, color }, i) => {
        batch.setMatrixAt(i, matrix);
        batch.setColorAt(i, rgb.setHex(color));
      });
      batch.castShadow = batch.receiveShadow = true;
      group.add(batch);
    }
    return { group };
  }
  return { T, surface, stone, glass, box, add, finish };
}
type Model = ReturnType<typeof model>;

// Broad faces read as paired celestial discs around an axis of stepped temples.
// The slender returns have their own compositions so the circles stay round.
function mosaic(T: Three, face: "north" | "south" | "east" | "west") {
  const narrow = face === "east" || face === "west";
  const width = narrow ? 480 : 1290;
  const ink = "#282327", clay = "#a8422b", jade = "#328b87", gold = "#e5a83e";
  const bone = "#e6d2a3", sand = "#bf844b", night = "#273b46";
  const sky = face === "south" || face === "west" ? night : "#634135";
  return painted(T, width, 810, (p) => {
    function rect(c: string, x: number, y: number, w: number, h: number) {
      p.fillStyle = c;
      p.fillRect(x, y, w, h);
    }
    function shape(c: string, ...xy: number[]) {
      p.beginPath();
      for (let i = 0; i < xy.length; i += 2) p.lineTo(xy[i], xy[i + 1]);
      p.closePath();
      p.fillStyle = c;
      p.fill();
      p.strokeStyle = ink;
      p.lineWidth = 4;
      p.stroke();
    }
    function disc(c: string, x: number, y: number, r: number) {
      p.fillStyle = c;
      p.beginPath();
      p.arc(x, y, r, 0, tau);
      p.fill();
    }
    function mirror(draw: () => void) {
      for (const sign of signs) {
        p.save();
        p.scale(sign, 1);
        draw();
        p.restore();
      }
    }
    function mask(x: number, y: number, size: number, color: string) {
      p.save();
      p.translate(x, y);
      p.scale(size, size);
      shape(color, -56,-42, 56,-42, 55,21, 32,54, -32,54, -55,21);
      mirror(() => {
        disc(ink, 55, 10, 18);
        disc(jade, 55, 10, 13);
        disc(bone, 55, 10, 6);
        shape(ink, 4,-25, 46,-33, 40,-4, 13,-4);
        disc(bone, 25, -16, 10);
        disc(ink, 23, -15, 6);
        rect(clay, 24, 4, 18, 6);
      });
      shape(sand, 0,-17, 11,11, -11,11);
      rect(ink, -30, 19, 60, 21);
      for (let i = -3; i <= 2; i++) rect(bone, i * 9 + 1, 21, 7, 12);
      shape(clay, -10,36, 10,36, 13,63, 0,73, -13,63);
      p.restore();
    }
    function calendar(x: number, y: number, scale: number, moon = false) {
      p.save();
      p.translate(x, y);
      p.scale(scale, scale);
      disc(ink, 0, 0, 199);
      disc(moon ? jade : clay, 0, 0, 192);
      for (let i = 0; i < 32; i++) {
        p.rotate(tau / 32);
        shape(i % 2 ? sand : bone, -16,-148, 0,i % 4 ? -187 : -212, 16,-148);
        disc(ink, 0, -162, 5);
      }
      disc(ink, 0, 0, 150);
      disc(gold, 0, 0, 142);
      disc(ink, 0, 0, 135);
      disc(moon ? night : clay, 0, 0, 105);
      for (let i = 0; i < 20; i++) {
        p.rotate(tau / 20);
        rect(i % 2 ? jade : bone, -14, -131, 28, 21);
        rect(ink, -8, -125, 13, 9);
        rect(gold, -4, -121, 12, 5);
      }
      if (moon) {
        disc(bone, 0, 0, 84);
        disc(night, 27, -21, 72);
        for (let i = 0; i < 7; i++) disc(gold, 33 + 39 * Math.cos(i * tau / 7), -18 + 39 * Math.sin(i * tau / 7), 6);
        disc(jade, 33, -18, 15);
      } else mask(0, -3, 1.15, gold);
      p.restore();
    }

    p.translate(width / 2, 0);
    const edge = width / 2;
    rect(sky, -edge, 0, width, 810);
    mirror(() => {
      for (let y = 65; y < 770; y += 46) for (let x = 16; x < edge; x += 46) {
        disc(ink, x, y, 14);
        disc((x + y) % 92 === 81 ? sand : jade, x, y, 8);
        disc(ink, x, y, 4);
      }
      // Fan of quetzal feathers and a stepped diagonal water course.
      for (let i = 0; i < 10; i++) {
        const x = (edge - 35) * i / 10;
        shape(i % 2 ? jade : clay, 0,294, x,61, x+23,46, x+40,75, 18,295);
        shape(bone, 9,270, x+21,69, x+23,94);
      }
      for (let i = 0; i < 5; i++) {
        const y = 694 - i * 29, w = edge * (0.81 - i * 0.13);
        rect(ink, 0, y, w + 5, 30);
        rect(i % 2 ? clay : sand, 0, y + 3, w, 23);
        for (let x = 22; x < w; x += 27) rect(bone, x, y + 7, 12, 14);
      }
      // Inward facing serpent heads with spiral ear ornaments and teeth.
      const x = edge - 64;
      p.save();
      p.translate(x, 540);
      p.scale(narrow ? 0.53 : 1, 1);
      shape(jade, -202,47, -188,3, -112,-12, -90,-53, -33,-44, 18,2, 12,105, -62,112, -105,48);
      shape(clay, -185,60, -85,24, -70,70, -178,86);
      for (let i = 0; i < 5; i++) shape(bone, -181+i*20,42-i*4, -165+i*20,39-i*4, -170+i*20,64-i*4);
      disc(ink, -76, -8, 25);
      disc(gold, -76, -8, 17);
      disc(ink, -81, -6, 9);
      for (let i = 0; i < 5; i++) disc([ink,bone,clay,gold,ink][i], -20, 55, 43-i*9);
      p.restore();
    });

    if (narrow) {
      calendar(0, 308, 0.92, face === "west");
      if (face === "east") {
        disc(night, 0, 308, 96);
        for (let i = 0; i < 3; i++) {
          p.beginPath();
          p.ellipse(0, 308, 85, 29, i * Math.PI / 3, 0, tau);
          p.strokeStyle = bone;
          p.lineWidth = 5;
          p.stroke();
        }
        disc(clay, 0, 308, 22);
        disc(gold, 0, 308, 13);
      }
      mirror(() => {
        shape(bone, 0,537, 46,510, 103,508, 102,610, 47,615, 0,646);
        for (let i = 0; i < 5; i++) rect(ink, 23, 544 + i * 14, 61, 5);
      });
    } else {
      const south = face === "south";
      for (const s of signs) {
        calendar(s * 356, south ? 316 : 280, 1.03, south ? s === 1 : s === -1);
        mask(s * 241, 557, 0.8, s === 1 ? jade : gold);
      }
      mirror(() => {
        shape(clay, 0,164, 148,98, 119,193, 38,275, 0,300);
        for (let i = 0; i < 6; i++) {
          const y = 261 + i * 40;
          shape(i % 2 ? gold : jade, 0,y, 114,y-39, 96,y+3, 0,y+42);
          disc(ink, 69, y-1, 10);
          disc(bone, 69, y-1, 5);
        }
        for (let i = 0; i < 6; i++) rect(ink, 9, 538 + i * 31, 82, 12);
      });
      mask(0, 207, 1.35, south ? bone : jade);
      calendar(0, 511, 0.52, false);
    }
    // Continuous fretwork and a double stone border at every corner.
    for (const y of [0, 739]) {
      rect(ink, -edge, y, width, 71);
      rect(gold, -edge, y+5, width, 5);
      rect(clay, -edge, y+60, width, 6);
      const count = narrow ? 6 : 17;
      for (let i = 0; i < count; i++) {
        const x = (i - count / 2) * 74;
        rect(i % 2 ? jade : sand, x, y+15, 69, 40);
        rect(ink, x+10, y+15, 49, 32);
        rect(bone, x+20, y+21, 30, 19);
        rect(ink, x+29, y+28, 23, 6);
      }
    }
    mirror(() => {
      rect(ink, edge-32, 0, 32, 810);
      rect(bone, edge-9, 0, 5, 810);
      for (let y = 7; y < 810; y += 27) rect(y % 2 ? clay : jade, edge-28, y, 13, 21);
    });

    // Break the brush colours into staggered tesserae with chipped, dark joints.
    const rng = random(width + face.charCodeAt(0));
    const pixels = p.getImageData(0, 0, width, 810);
    const data = pixels.data;
    for (let y = 0; y < 810; y += 6) {
      for (let x = 0; x < width;) {
        const size = 4 + Math.floor(rng() * 6), value = 0.82 + rng() * 0.39;
        for (let j = 0; j < 6; j++) for (let i = 0; i < size && x+i < width; i++) {
          const at = ((y+j)*width + x+i) * 4;
          const shade = value * (!i || !j ? 0.71 : 1) + rng() * 0.13;
          for (let k = 0; k < 3; k++) data[at+k] *= shade;
        }
        x += size;
      }
    }
    p.putImageData(pixels, 0, 0);
  });
}

function lava(T: Three) {
  const map = painted(T, 512, 256, (p) => {
    const rng = random(31);
    p.fillStyle = "#302b2b";
    p.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 16) {
      for (let x = -rng()*30; x < 512;) {
        const w = 11 + rng()*31, v = 61 + rng()*54;
        p.fillStyle = `rgb(${v+4},${v-3},${v-6})`;
        p.beginPath();
        p.moveTo(x+4, y);
        p.lineTo(x+w-4, y+rng()*2);
        p.lineTo(x+w, y+10);
        p.lineTo(x+w-3, y+15);
        p.lineTo(x+3, y+14);
        p.lineTo(x, y+5);
        p.fill();
        x += w;
      }
    }
  });
  if (map) map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

function library(T: Three) {
  const m = model(T, "Biblioteca Central UNAM"), { box, glass, surface } = m;
  box(basalt, 0, 0.52, 0, 65, 1.04, 43);
  box(concrete, 0, 1.14, 0, 65.5, 0.2, 43.5);
  box(0x517878, 0, 5.1, 0, 58, 7.8, 36, glass);
  const rock = surface(lava(T));
  for (const s of signs) {
    for (let i = -16; i <= 16; i++) {
      const pier = i % 4 === 0;
      box(pier ? concrete : bronze, i*1.8, 5.1, s*(pier ? 19 : 18), pier ? 0.48 : 0.11, 7.8, pier ? 0.68 : 0.21);
    }
    for (let i = -10; i <= 10; i++) box(bronze, 29*s, 5.1, i*1.8, 0.25, 7.8, 0.12);
    box(0xe9e1ce, 29.8*s, 5.1, 0, 1.8, 7.8, 17, rock);
    box(0xe1d3bc, 0, 4.75, 20*s, 18, 0.32, 5.6);
    box(bronze, 0, 4.21, 18.25*s, 14.4, 0.23, 0.28);
    for (const side of signs) {
      box(0x2f4c4e, 3.6*side, 2.72, 18.18*s, 5.8, 2.9, 0.2, glass);
      for (let i = -2; i <= 2; i++) {
        box(bronze, 3.6*side+i*1.45, 2.72, 18.32*s, 0.12, 2.94, 0.13);
      }
      for (const k of signs) box(0xd2b87b, 3.6*side+k*0.22, 2.5, 18.42*s, 0.065, 0.85, 0.085);
    }
    for (let i = 0; i < 7; i++) box(0xb5ab99, 0, 0.09+i*0.175, s*(24-i*0.4), 18, 0.18, 0.44);
    for (const side of signs) box(0xe4d9c1, 24*side, 2.45, s*18.35, 9, 2.45, 1.3, rock);
  }
  box(0xb7c5b9, 0, 5.25, 0, 58.7, 0.23, 36.7);
  box(concrete, 0, 9.15, 0, 63, 0.55, 40);
  box(0x433a34, 0, 9.73, 0, 42.6, 0.62, 15.6);
  // Ten closed stack floors share one uninterrupted mural on each face.
  for (const [face, yaw, span, offset] of [
    ["south", 0, 43, 8], ["north", Math.PI, 43, 8],
    ["east", Math.PI/2, 16, 21.5], ["west", -Math.PI/2, 16, 21.5],
  ] as const) {
    const map = mosaic(T, face);
    const mat = surface(map, 0.78);
    if (!map) mat.color.setHex(0xb57e52);
    const wall = m.add(new T.PlaneGeometry(span, 27), mat, "O'Gorman / " + face);
    wall.position.set(Math.sin(yaw)*offset, 23.5, Math.cos(yaw)*offset);
    wall.rotation.y = yaw;
  }
  box(0x78664d, 0, 10, 0, 43.12, 0.14, 16.12);
  box(0xb4a584, 0, 37.11, 0, 43.22, 0.23, 16.22);
  box(0xa3977f, 0, 37.66, -1, 11, 0.9, 7);
  return m.finish();
}

// Cut stone silhouettes in a local vertical plane. Pigment continues around
// the edges so the raised figures retain their colour from oblique views.
function relief(m: Model) {
  const { T } = m;
  const parts: BufferGeometry[] = [];
  function carve(color: number, depth: number, ...points: number[]) {
    const shape = new T.Shape();
    shape.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) shape.lineTo(points[i], points[i+1]);
    shape.closePath();
    const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    const rgb = new T.Color(color), count = g.getAttribute("position").count;
    const colors = new Float32Array(3 * count);
    for (let i = 0; i < count; i++) rgb.toArray(colors, 3*i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  function oval(color: number, depth: number, x: number, y: number, w: number, h: number) {
    const points = [];
    for (let i = 0; i < 10; i++) points.push(x+w*Math.cos(i*tau/10), y+h*Math.sin(i*tau/10));
    carve(color, depth, ...points);
  }
  function mount(name: string) {
    const mat = m.surface(null, 0.74);
    mat.vertexColors = true;
    const mesh = m.add(mergeGeometries(parts), mat, name);
    for (const g of parts) g.dispose();
    return mesh;
  }
  return { carve, oval, mount };
}

// Rivera's east slope. The two runners turn inward towards the family,
// with the eagle above and the plumed serpent along the foot of the talud.
function rivera(m: Model) {
  const { carve, oval, mount } = relief(m);
  const chalk = 0xe7d5b3, amber = 0xe2ad55, iron = 0x362b2b, red = 0xb45335, green = 0x577c6b;
  for (const s of signs) {
    function side(c: number, d: number, ...xy: number[]) {
      carve(c, d, ...xy.map((v, i) => i % 2 ? v : s*v));
    }
    for (let i = 0; i < 8; i++) {
      const x = i * 2;
      side(i%2 ? amber : chalk, 0.25+i*0.03, 0,15, x+4,18-i*0.36, x+7,17.8-i*0.36, x+4,16-i*0.48, 0,13);
    }
    side(iron, 0.6, 0,12, 0,16, 3,18, 8,17, 4,16, 7,15, 3,15, 2,12);
    oval(amber, 0.7, s*3, 16.5, 0.47, 0.4);
    // Family and linked arms.
    oval(chalk, 0.78, s*4.7, 10.6, 1.3, 1.46);
    side(s === 1 ? green : red, 0.67, 3,9, 6,9.7, 10,3, 2,2, 3.7,6);
    side(chalk, 0.9, 5,8.2, 4,9, 2,7, 0,7.5, 0,6.3, 2.3,5.6);
    // Sprinting figure, bent knee, and torch.
    side(amber, 0.62, 18,8, 21,7, 26,4, 30,5, 31,4, 25,2.5, 19,5);
    side(chalk, 0.74, 20,7, 15,6, 11,2, 14,2, 16,4.7, 21,5.6);
    side(red, 0.8, 16,10.5, 19,11, 22,6.5, 18,6);
    oval(chalk, 0.91, s*16, 11.6, 1.35, 1.3);
    side(chalk, 0.94, 16,10, 12,9, 10,11, 10,9.4, 12,7.7, 17,9);
    side(amber, 0.76, 10,9, 8.4,12.5, 11,12.5, 10.5,9);
    side(red, 0.84, 9,12, 7,14.5, 9.4,14, 10.4,15.4, 11,12);
    side(green, 0.57, 0,0, 25,0.5, 31,2, 30,3, 23,2, 0,2.5);
    for (let i = 0; i < 10; i++) {
      const x = i * 2.5;
      side(i%2 ? chalk : amber, 0.73, x,0.6, x+2,1.9, x+2.4,0.6);
    }
  }
  oval(amber, 0.95, 0, 8.6, 1, 1);
  carve(chalk, 0.99, -1,7.4, 1,7.4, 0.8,3, -0.8,3);
  const panel = mount("Rivera / La Universidad, la familia y el deporte");
  // Conform the relief to the elliptical batter instead of suspending a flat sign.
  const p = panel.geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const z = -p.getX(i), y = 0.75 + p.getY(i)*0.76;
    const x = (126 - 1.5*y) * Math.sqrt(1 - (z/(155 - 1.5*y))**2);
    p.setXYZ(i, x + p.getZ(i) + 0.18, y, z);
  }
  panel.geometry.computeVertexNormals();
}

function field(m: Model) {
  const { T, box } = m;
  const map = painted(T, 1024, 1536, (p) => {
    p.scale(1024/124, 1536/200);
    p.translate(62, 100);
    p.fillStyle = "#8e5b4d";
    p.fillRect(-62, -100, 124, 200);
    function track(r: number) {
      p.beginPath();
      p.arc(0, -40, r, Math.PI, tau);
      p.arc(0, 40, r, 0, Math.PI);
      p.closePath();
    }
    track(48);
    p.fillStyle = "#b34935";
    p.fill();
    p.strokeStyle = "#f3d7b5";
    p.lineWidth = 0.14;
    for (let i = 0; i <= 8; i++) {
      track(48 - i*1.22);
      p.stroke();
    }
    p.fillStyle = "#397444";
    p.fill();
    for (let i = 0; i < 16; i++) {
      p.fillStyle = i%2 ? "#589549" : "#488443";
      p.fillRect(-34, i*105/16-52.5, 68, 105/16);
    }
    p.lineWidth = 0.24;
    p.strokeStyle = "#f7f6df";
    p.strokeRect(-34, -52.5, 68, 105);
    p.strokeRect(-34, 0, 68, 52.5);
    p.beginPath();
    p.arc(0, 0, 9.15, 0, tau);
    p.stroke();
    for (const s of signs) {
      p.strokeRect(-20.16, s*52.5, 40.32, -s*16.5);
      p.strokeRect(-9.16, s*52.5, 18.32, -s*5.5);
      p.fillStyle = "#ffffff";
      p.fillRect(-0.3, 41.5*s, 0.6, 0.6);
      p.fillRect(38.3*s, 37*s, 9.7*s, 0.27);
    }
  });
  const mat = m.surface(map, 0.92);
  if (!map) mat.color.setHex(0x498542);
  const grass = m.add(new T.CircleGeometry(1, 96), mat, "Cancha y pista");
  grass.rotation.x = -Math.PI/2;
  grass.scale.set(62, 100, 1);
  grass.position.y = 0.23;
  for (const s of signs) {
    for (const k of signs) box(0xf3ecdf, k*3.66, 1.45, s*52.5, 0.16, 2.44, 0.16);
    box(0xf3ecdf, 0, 2.67, s*52.5, 7.48, 0.16, 0.16);
  }
}

function stadium(T: Three, context?: V2BuildContext) {
  const m = model(T, "Estadio Olímpico Universitario"), { box, surface, stone } = m;
  field(m);

  // Sweep the section from pitch to pavement. The western grandstand rises
  // higher than the low east lip facing Rectoría.
  const segments = 96;
  const rim = (a: number) => 16 + 5*(1-Math.cos(a)) - 2*Math.sin(a)**2;
  const pos: number[] = [], uv: number[] = [], colors: number[] = [], idx: number[] = [];
  const rgb = new T.Color();
  type Ring = [number, number, (angle: number) => number];
  let last: Ring = [62, 100, () => 0.23];
  function band(next: Ring, hex: number, aisle = false) {
    for (let i = 0; i < segments; i++) {
      const start = pos.length / 3;
      rgb.setHex(aisle && i%6 === 3 ? 0xdfd1b9 : hex);
      for (const j of [i, i+1]) {
        const a = j*tau/segments;
        for (const [rx, rz, y] of [last, next]) {
          pos.push(rx*Math.cos(a), y(a), rz*Math.sin(a));
          uv.push(j*0.5, y(a)*0.21);
          colors.push(rgb.r, rgb.g, rgb.b);
        }
      }
      idx.push(start, start+2, start+1, start+1, start+2, start+3);
    }
    last = next;
  }
  const rows = 19;
  for (let row = 0; row < rows; row++) {
    const y = (a: number) => 0.23 + (rim(a)-0.23)*(row+1)/rows;
    const x = 62 + 2*row, z = 100 + 1.5*row;
    band([x, z, y], row === 9 ? 0xbd943f : 0x3c4756, true);
    band([x+2, z+1.5, y], row === 9 ? concrete : row < 9 ? 0x63778a : 0x475e78, true);
  }
  band([102, 131, rim], concrete);
  const lavaStart = idx.length;
  band([126, 155, () => 0], 0xffffff);

  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.addGroup(0, lavaStart, 0);
  g.addGroup(lavaStart, idx.length-lavaStart, 1);
  const rock = lava(T), bank = surface(rock, 0.19), stands = surface(null, 0.6);
  bank.vertexColors = stands.vertexColors = true;
  if (!rock) bank.color.setHex(basalt);
  m.add(g, [stands, bank], "Talud y graderías");
  rivera(m);

  // Recessed portals with projecting stone lintels at the foot of the bank.
  for (let i = 1; i < 16; i++) {
    const a = i*tau/16, yaw = Math.atan2(155*Math.cos(a), 126*Math.sin(a));
    const x = 126*Math.cos(a), z = 155*Math.sin(a);
    box(0x231f20, x, 2.3, z, 8, 4.6, 1, stone, yaw);
    box(0x918777, x-2.4*Math.sin(yaw), 4.8, z-2.4*Math.cos(yaw), 10, 0.65, 7, stone, yaw);
    for (const s of signs) {
      box(basalt, x+s*4.3*Math.cos(yaw)-2.4*Math.sin(yaw), 2.3,
        z-s*4.3*Math.sin(yaw)-2.4*Math.cos(yaw), 0.68, 4.6, 6, stone, yaw);
    }
  }
  // West press gallery, ribbon windows and thin projecting roof.
  box(0xb0a68e, -98, 26.5, 0, 8, 2, 42);
  box(0x314351, -98, 29, 0, 7.8, 3, 41, m.glass);
  box(concrete, -97.5, 30.85, 0, 11, 0.7, 44);
  for (let i = -5; i <= 5; i++) box(bronze, -98, 29, i*4, 8.1, 3, 0.18);

  const lamps = surface(null, 0, 0xe0f3ff, 5.5);
  for (const sx of signs) for (const sz of signs) {
    const x = sx*79, z = sz*78, yaw = Math.atan2(-x, -z);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (const side of signs) {
      box(0x807e75, x+cos*side*1.6, 30.5, z-sin*side*1.6, 0.45, 36, 0.55, stone, yaw);
    }
    for (let i = -1; i < 8; i++) box(0xb6b5a9, x, 20+i*3.6, z, 0.23, 4.85, 0.26, stone, yaw, 0, i%2 ? 0.73 : -0.73);
    box(bronze, x, 49, z, 12, 5.9, 1.1, stone, yaw);
    for (const side of signs) {
      box(0x93938d, x+cos*side*3.35, 44.6, z-sin*side*3.35, 0.34, 5.2, 0.48, stone, yaw, 0, -side*0.74);
    }
    for (let j = -1; j <= 1; j++) for (let k = -3; k <= 3; k++) {
      box(0xe9edf1, x+cos*k*1.65+sin*0.64, 49+j*1.8, z-sin*k*1.65+cos*0.64, 1.44, 1.57, 0.46, lamps, yaw, 0.28);
    }
  }
  const result = m.finish();
  // The V2 catalogue uses the east stand as its marker. Centre the bowl on
  // the baked collision field, leaving a standalone build at the origin.
  if (!context) return result;
  const group = new T.Group();
  group.name = result.group.name;
  result.group.position.set(-78.58, 0, 12.55);
  result.group.rotation.y = 6.29*Math.PI/180;
  group.add(result.group);
  return { group };
}

// Siqueiros: diagonal fields of colour project out of the south wall.
// The books, reaching arms and foreshortened hands are separate stone layers.
function siqueiros(m: Model) {
  const { carve, oval, mount } = relief(m);
  const rust = 0xb83924, black = 0x282633, gold = 0xe3993c;
  const blue = 0x23537a, pearl = 0xe8d4ac, umber = 0x683329;
  carve(blue, 0.18, -16,-5, -16,5, -2,5, 15,-4);
  carve(rust, 0.24, -15,-5, 5,5, 16,5, 16,1, -5,-5);
  carve(gold, 0.34, -16,-4, 9,3, -11,-5);
  carve(black, 0.4, -16,2, -5,4, 4,-2, 15,-5, 3,-5);
  // Three profiles in motion, with sweeping arms converging on the book.
  for (let i = 0; i < 3; i++) {
    const x = -12+i*5.8, y = 1.8+i*0.45, d = 0.55+i*0.36;
    carve([rust,blue,umber][i], d, x-3.7,-4.9, x-1.6,y-1.2, x+1,y-1,
      x+6,-3.8, x+2,-3, x+0.4,-1.8, x-1,-4.7);
    oval(black, d+0.08, x, y, 1.65, 1.65);
    carve(i === 1 ? gold : pearl, d+0.18, x-0.9,y+0.35, x+0.9,y+1, x+1.7,y-0.35,
      x+1.2,y-0.41, x+1,y-1.32, x-0.4,y-1, x-0.3,y-0.4);
    carve(black, d+0.22, x+0.18,y+0.21, x+1.18,y+0.31, x+0.76,y-0.09);
    carve(gold, d+0.31, x-1.2,y-1.5, x-0.6,y-2.1, x+3.7,-2.6,
      x+6,-0.3, x+3.4,-1.1);
  }
  carve(black, 1.7, -3,-4.9, 3,0.2, 6.8,-0.5, 12,2, 15,0.2, 8,-4, 4,-3);
  carve(rust, 1.82, -2,-4.8, 2.7,-0.3, 6,-1.3, 3,-3.6);
  carve(pearl, 1.92, 3,-2.1, 8,-0.8, 10,1.4, 12,-0.5, 7,-3.6);
  carve(gold, 2, 6,3.6, 9,4.5, 11.4,3.4, 15.9,4.5, 14.8,1.5, 11,-0.2, 7.2,1.1);
  carve(pearl, 2.1, 6.3,4.1, 8.9,4.9, 11.3,3.7, 10.9,0.6, 8,2.2);
  carve(pearl, 2.1, 11.7,3.6, 15.6,4.9, 14.2,2.1, 11.4,0.6);
  for (let i = 0; i < 4; i++) {
    const x = 9+i*0.93;
    carve(i%2 ? umber : rust, 2.27+i*0.06, x,-1.3, x+0.4,1.1+i*0.22,
      x+1,1.5+i*0.22, x+1.2,0.7, x+0.7,-1.9);
  }
  mount("Siqueiros / El pueblo a la Universidad").position.set(4, 10.5, 21);
}

function rectoria(T: Three) {
  const m = model(T, "Torre de Rectoría UNAM"), { box, glass, stone } = m;
  const dark = m.surface(null, 0.03, 0x192b37, 0.14);
  const office = m.surface(null, 0.1, 0xffda9d, 0.74);
  const rng = random(1952);
  const panes = [0x385663, 0x456977, 0x6d888c, 0x547582, 0x425e67];
  // Stone terraces and the long edge of Las Islas east of the tower.
  box(0xbcb3a0, 0, 0.16, 1, 62, 0.32, 58);
  box(basalt, 0, 0.76, 1, 53, 0.88, 49);
  box(concrete, 0, 1.28, 1, 54, 0.16, 50);
  for (let i = 0; i < 6; i++) {
    box(0xbab19f, 5, 0.41+i*0.17, 29-i*0.51, 30, 0.19, 0.53);
    box(concrete, 30-i*0.51, 0.41+i*0.17, 0, 0.53, 0.19, 24);
  }
  box(0xb9b4a2, 52.5, 0.11, 0, 43, 0.22, 78);
  box(0x638d47, 54, 0.25, 0, 39, 0.16, 75);
  for (const s of signs) {
    box(basalt, 34, 0.49, s*25, 0.9, 0.62, 24);
    box(concrete, 34, 0.84, s*25, 1, 0.12, 24);
    for (let i = 0; i < 4; i++) {
      const x = 40+i*9;
      box(0x425833, x, 0.71, 36*s, 6, 0.8, 1.7);
      box(0x698346, x+0.5, 1.25, 36*s, 4.3, 0.39, 1.5);
    }
  }
  // Two-storey lobby, pilotis and the projecting council chamber.
  box(0x647f80, 0, 4.85, -2, 34, 7, 23, glass);
  box(concrete, 0, 8.45, -1, 39, 0.5, 28);
  for (let i = -4; i <= 4; i++) {
    for (const s of signs) box(concrete, i*4, 4.87, s*11-1, 0.58, 7, 0.65);
    box(0xa7aaa1, 18, 4.87, i*2.9-1, 0.38, 7, 0.27);
  }
  box(0x5c5551, -12, 5, -12, 11, 7.5, 6, m.surface(lava(T)));
  for (const x of [-8, 4, 16]) box(basalt, x, 3.42, 14, 1.05, 4.15, 1.1);
  box(0x473c35, 4, 10.5, 15, 32.4, 10.4, 12);
  box(0xcebd9c, 4, 15.85, 15, 33, 0.3, 12.6);
  box(0xc2b89f, 4, 5.29, 15, 32.8, 0.24, 12.4);
  siqueiros(m);

  // Fourteen office levels above the lobby, set inside a concrete perimeter.
  box(0x283943, 0, 33.1, 0, 28, 49, 14, dark);
  for (const side of signs) {
    box(concrete, side*14.35, 33, 0, 0.7, 49.4, 15.6);
    for (let i = -10; i <= 10; i++) {
      box(i%5 ? bronze : concrete, i*1.4, 33, side*7.27, i%5 ? 0.092 : 0.25, 49.2, 0.35);
    }
    for (let floor = 0; floor < 14; floor++) {
      const y = 8.7+floor*3.5;
      box(concrete, 0, y+0.33, side*7.2, 28.4, 0.66, 0.64);
      box(bronze, 0, y+2.74, side*7.23, 28, 0.105, 0.27);
      for (let bay = 0; bay < 10; bay++) {
        const tint = panes[Math.floor(rng()*panes.length)];
        box(tint, bay*2.8-12.6, y+2.08, side*7.05, 2.79, 2.83, 0.15, rng() < 0.22 ? office : dark);
      }
      if (side === 1) box(0x496774, 14.72, y+2.1, 0, 0.15, 2.76, 12.6, floor%4 ? dark : office);
    }
  }
  for (let i = -4; i <= 4; i++) box(bronze, 14.8, 33, i*1.55, 0.22, 49, 0.13);
  box(0x99907d, -15, 33.7, -1, 3.8, 50.6, 9);
  box(0xc9bfa5, -16.95, 33.7, -1, 0.24, 50.6, 7.6);
  box(concrete, 0, 58.23, 0, 30.5, 1.06, 16.3);
  box(0xa49e92, -4, 58.88, -1, 11, 0.24, 8);
  return m.finish();
}

const district = "Ciudad Universitaria";
export const landmarks = [
  { id: "biblioteca_central_unam", replaces: "biblioteca_central_unam", heading: -6.36*Math.PI/180, name: "Biblioteca Central UNAM", district, lat: 19.3335, lon: -99.1872, radius: 40, build: library },
  { id: "estadio_olimpico_universitario", replaces: "estadio_olimpico_unam", name: "Estadio Olímpico Universitario", district, lat: 19.3319, lon: -99.1922, radius: 210, build: stadium },
  { id: "torre_rectoria_unam", replaces: "torre_rectoria_unam", heading: -6.39*Math.PI/180, name: "Torre de Rectoría UNAM", district, lat: 19.3321, lon: -99.1886, radius: 84, build: rectoria },
];
export default landmarks;
