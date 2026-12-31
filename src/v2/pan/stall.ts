import { BoxGeometry, BufferAttribute, Color, CylinderGeometry, Mesh, MeshStandardMaterial, SphereGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import type { Stop } from "./route";

// A single batch for the current delivery. The striped valance and two brass
// wheels tie the five stalls together. Stock, silhouettes and colours change.
function cart(stop: Stop) {
  const parts: BufferGeometry[] = [];
  const cream = 0xffedbc, wood = 0x78352a, gold = 0xffbc47, green = 0x338562, ink = 0x382232;
  const tint = new Color();
  function add(geo: BufferGeometry, color: number, x: number, y: number, z: number) {
    tint.setHex(color);
    const rgb = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    parts.push(geo.setAttribute("color", new BufferAttribute(rgb, 3)).translate(x, y, z));
  }
  const box = (c: number, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) =>
    add(new BoxGeometry(w, h, d).rotateX(tilt), c, x, y, z);
  const pot = (c: number, x: number, y: number, z: number, r: number, h: number) =>
    add(new CylinderGeometry(r, r * .72, h, 10), c, x, y, z);
  const round = (c: number, x: number, y: number, z: number, r: number, stretch = 1) =>
    add(new SphereGeometry(r, 8, 6).scale(1, stretch, 1), c, x, y, z);
  for (const x of [-.6, .6]) {
    for (const z of [-.36, .36]) {
      add(new CylinderGeometry(.235, .235, .08, 16).rotateX(Math.PI / 2), ink, x, .235, z);
      add(new CylinderGeometry(.155, .155, .094, 16).rotateX(Math.PI / 2), gold, x, .235, z);
    }
    box(wood, x, 1.5, -.24, .055, 1.65, .055);
  }
  box(stop.color, 0, .62, 0, 1.52, .56, .7);
  box(cream, 0, .51, 0, 1.53, .05, .71);
  box(wood, 0, .92, 0, 1.65, .08, .82);
  for (let i = -4; i <= 4; i++) {
    const color = i % 2 ? cream : stop.color;
    box(color, i * .21, 2.22, 0, .211, .09, 1.18, .17);
    box(color, i * .21, 2.06, .55, .211, .2, .065);
    round(gold, i * .21, 1.95, .55, .038);
  }
  for (const i of [-1, 0, 1]) {
    const x = i * .44;
    if (stop.goods === "flowers") {
      pot(0x497383, x, 1.145, 0, .17, .37);
      for (let j = -1; j <= 1; j++) {
        const y = 1.48 + .12 * Number(j === 0);
        box(green, x + j * .11, 1.4, 0, .026, .35, .026);
        round([0xff7b9a, gold, 0xff235f][1 + i], x + j * .145, y, 0, .105);
        round(cream, x + j * .145, y, .09, .044);
      }
    } else if (stop.goods === "books") {
      for (let j = 0; j < 6 + 3 * i; j++) {
        const c = [0x236c84, gold, 0xbd345b, green][(j + i + 1) % 4];
        box(c, x, 1 + j * .08, 0, .38, .077, .5);
        box(cream, x, 1 + j * .08, .248, .32, .045, .012);
      }
    } else if (stop.goods === "juice") {
      for (let j = 0; j < 4; j++) {
        box(0xe79845, x, 1.02 + j * .083, 0, .42, .062, .65);
      }
      for (let j = 0; j < 6; j++) round(i === 1 ? 0x8ec635 : 0xff8f0e, x + (j % 2 - .5) * .2, 1.32, (Math.floor(j / 2) - 1) * .2, .11);
      round(i === 1 ? 0x95cd49 : gold, x, 1.48, 0, .115);
    } else if (stop.goods === "plants") {
      pot(0xc85633, x, 1.11, 0, .18, .3);
      round(green, x, 1.39, 0, .11, 1.95);
      round(0x78b853, x + .12, 1.53, 0, .068, 1.64);
      round(0xff4d89, x + .12, 1.65, 0, .05);
    } else {
      const h = i === 0 ? .46 : .28;
      pot(0x934a2e, x, .96 + h / 2, 0, .17, h);
      pot(cream, x, .96 + h * .6, 0, .16, .06);
      add(new CylinderGeometry(.17, .17, .018, 12), 0x452732, x, .96 + h, 0);
      add(new CylinderGeometry(.12, .12, .025, 12).rotateX(Math.PI / 2), 0xbf6134, x + .15, .96 + h * .6, 0);
    }
  }
  const batch = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return batch;
}

export function createStall(g: Game) {
  const material = dress(new MeshStandardMaterial({ vertexColors: true, roughness: .84, emissive: 0x361d13 }), "pan-cart");
  let mesh: Mesh | undefined;
  function clear() {
    mesh?.removeFromParent();
    mesh?.geometry.dispose();
    mesh = undefined;
  }
  return {
    update(stop: Stop, distance: number) {
      if (distance > 70) { if (mesh) mesh.visible = false; return; }
      if (!mesh) {
        mesh = new Mesh(cart(stop), material);
        mesh.name = "Pan dulce · " + stop.goods;
        mesh.rotation.y = stop.yaw;
        g.scene.add(mesh);
      }
      mesh.position.set(stop.x, g.collider.floor(stop.x, stop.z, .4), stop.z);
      mesh.visible = true;
    },
    clear,
    dispose() { clear(); material.dispose(); },
  };
}
