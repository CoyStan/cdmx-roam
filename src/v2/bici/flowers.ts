import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from "three";
import type { Game } from "../../core/types";
import { at, gates, zone } from "./course";
import type { Lap } from "./lap";

type Point = [number, number, number];
const pink = 0xff4088, mango = 0xffb93d, mint = 0x65ffd1, cream = 0xfff4d5, ink = 0x21304b;

// Three vertex-colour batches. Draw ranges reveal the next few metres of
// arrows and remove one paper cone at a time from the carrier.
function batch() {
  const pos: number[] = [], rgb: number[] = [], color = new Color();
  function face(tint: number, ...points: Point[]) {
    color.setHex(tint);
    for (let i = 2; i < points.length; ++i) {
      pos.push(...points[0], ...points[i - 1], ...points[i]);
      for (let k = 0; k < 3; ++k) rgb.push(color.r, color.g, color.b);
    }
  }
  function flower(x: number, y: number, z: number, r: number, tint: number) {
    // Folded petals with a raised amber centre, facing the approach (-Z).
    const point = (a: number, d: number, h: number): Point =>
      [x + r * d * Math.sin(a), y + r * d * Math.cos(a), z - h * r];
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      face(tint, [x,y,z], point(a - .44,.64,.13), point(a - .17,1,.3),
        point(a + .17,1,.3), point(a + .44,.64,.13));
      face(tint === mango ? 0x97355d : mango, [x,y,z - .36*r], point(a,.37,.34), point(a + Math.PI/4,.37,.34));
    }
  }
  function geometry() {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new Float32BufferAttribute(rgb, 3));
    return geo;
  }
  return { face, flower, geometry, count: () => pos.length / 3 };
}

function carrier() {
  const rack = batch(), cuts: number[] = [];
  for (let i = 0; i < gates.length; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    const x = side * (.16 + row * .069), y = 1.25 - row * .085, z = -.53 - row * .165;
    // A flared paper sleeve tucked into the rear rack, with a folded cuff.
    const base: Point = [side * .084,.755,z + .078];
    rack.face(0xad593d, base, [x - .12,y - .08,z], [x,y - .13,z - .093]);
    rack.face(0xe99851, base, [x + .12,y - .08,z], [x,y - .13,z - .093]);
    rack.face(cream, [x - .12,y - .08,z], [x,y - .19,z - .1], [x + .12,y - .08,z]);
    for (const a of [-1,1]) {
      rack.face(0x4aba71, [x,y - .17,z], [x + a*.157,y + .03,z + .01], [x + a*.04,y,z]);
      rack.flower(x + a*.059,y - .025,z - .025,.088, (i + a) % 3 ? pink : cream);
    }
    rack.flower(x,y + .066,z - .06,.094, [mango, cream, 0xdf4bfc][row]);
    cuts.push(rack.count());
  }
  return { geometry: rack.geometry(), cuts };
}

function arch() {
  const b = batch();
  for (const side of [-1, 1]) {
    const x = side * 3.55;
    b.face(ink, [x-.11,0,0],[x+.11,0,0],[x+.11,4.3,0],[x-.11,4.3,0]);
    b.face(mango, [x-.057,0,-.02],[x+.057,0,-.02],[x+.057,4.3,-.02],[x-.057,4.3,-.02]);
    for (let j = 0; j < 4; j++) b.flower(x,.7 + j*1.16,-.05,.42,j % 2 ? pink : mango);
  }
  // A low garland of cut-paper flags, sagging slightly in the middle.
  for (let i = -6; i <= 6; i++) {
    const x = i*.54, y = 3.72 + .014*i*i;
    b.face([mint, mango, pink, cream][(i+6)%4], [x-.28,y,0], [x+.28,y,0], [x,y-.5,0]);
  }
  b.flower(0,3.9,-.16,.81,pink);
  for (const z of [-zone, zone]) {
    b.face(mango, [-3,.055,z-.16],[3,.055,z-.16],[3,.055,z+.16],[-3,.055,z+.16]);
  }
  return b.geometry();
}

const interval = 6;
function arrows() {
  const b = batch();
  let stride = 0;
  for (let s = interval; s <= gates[gates.length-1].s + zone; s += interval) {
    const { x, z, heading } = at(s), sin = Math.sin(heading), cos = Math.cos(heading);
    const p = (u: number, v: number): Point => [x + cos*u + sin*v, .046, z - sin*u + cos*v];
    const tint = gates.some(g => Math.abs(g.s - s) <= zone) ? mango : mint;
    for (const dir of [-1,1]) {
      b.face(tint, p(0,1), p(dir*.85,.1), p(dir*.85,-.53), p(0,.35));
    }
    if (!stride) stride = b.count();
  }
  return { geometry: b.geometry(), stride };
}

export function flowers(g: Game) {
  const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false });
  const pile = carrier(), trail = arrows();
  const rack = new Mesh(pile.geometry, material), sign = new Mesh(arch(), material);
  const path = new Mesh(trail.geometry, material), group = new Group();
  group.name = "Ecobici · Rodada en flor";
  group.add(rack, sign, path);
  g.scene.add(group);
  let index = -1;
  return {
    update(lap: Lap) {
      if (lap.index !== index) {
        index = lap.index;
        const p = at(lap.gate.s);
        sign.position.set(p.x, g.collider.floor(p.x, p.z, .15), p.z);
        sign.rotation.y = p.heading;
        pile.geometry.setDrawRange(0, pile.cuts[gates.length - lap.delivered - 1] ?? 0);
      }
      sign.visible = lap.distance < 115;
      trail.geometry.setDrawRange(Math.max(0, Math.floor(lap.s / interval) - 1) * trail.stride, 15 * trail.stride);
      rack.visible = !g.firstPerson;
      rack.position.copy(g.focus);
      rack.rotation.y = g.heading;
    },
    dispose() {
      group.removeFromParent();
      for (const part of [rack, sign, path]) part.geometry.dispose();
      material.dispose();
    },
  };
}
