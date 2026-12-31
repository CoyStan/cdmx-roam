// One instanced batch for all nearby azoteas. Placements live as long as their facade block.
import { SceneryBatch } from "./scenery-batch";
import { Matrix4 } from "three";
import type { Game } from "../core/types";
import { furnitureMaterial } from "./furniture-material";
import { CAT, Kit } from "./furniture-models";

function tinaco(color: number) {
  return new Kit().lathe(0, 0, [
    [.51, 0], [.59, .09], [.59, .25], [.565, .28], [.59, .31],
    [.59, .82], [.565, .85], [.59, .88], [.59, 1.05], [.32, 1.25], [.21, 1.27],
  ], 10, color).lathe(0, 0, [[.225, 1.26], [.225, 1.34], [0, 1.35]], 10, 0x191b20).geometry();
}

function condenser() {
  const kit = new Kit().box(0, .8, 0, 2.12, 1.22, 1.46, 0xbfc5be, CAT.METAL);
  for (const s of [-1, 1]) {
    kit.box(s * .76, .1, 0, .15, .2, 1.56, 0x55565c)
      .box(0, .78, s * .74, 1.86, .84, .03, 0x42494c);
    for (let i = 0; i < 4; i++) kit.box(0, .44 + .21 * i, s * .77, 1.88, .06, .06, 0x919996, CAT.METAL);
    kit.lathe(s * .51, 0, [[.42, 1.41], [.42, 1.48], [.37, 1.48], [.37, 1.43], [0, 1.43]], 10, 0x42474b);
  }
  return kit.geometry();
}

export type RoofPlace = (model: "black" | "blue" | "ac", x: number, y: number, z: number, yaw?: number) => void;

export function createRooftops(g: Game) {
  const models = { black: tinaco(0x29292d), blue: tinaco(0x215584), ac: condenser() };
  const cap = g.quality.mobile ? 1600 : 4800;
  const shapes = Object.values(models);
  const vertices = shapes.reduce((sum, geo) => sum + geo.getAttribute("position").count, 0);
  const indices = shapes.reduce((sum, geo) => sum + geo.getIndex()!.count, 0);
  const batch = new SceneryBatch(cap, vertices, indices, furnitureMaterial());
  const ids = { black: batch.addGeometry(models.black), blue: batch.addGeometry(models.blue), ac: batch.addGeometry(models.ac) };
  for (const geo of shapes) geo.dispose();
  batch.name = "azoteas"; batch.frustumCulled = batch.sortObjects = false;
  batch.receiveShadow = true; batch.castShadow = !g.quality.mobile;
  g.scene.add(batch);
  const m = new Matrix4();
  return {
    place(slots: number[], cx: number, cz: number): RoofPlace {
      return (kind, x, y, z, yaw = 0) => {
        if (batch.instanceCount >= cap) return;
        const id = batch.addInstance(ids[kind]);
        batch.setMatrixAt(id, m.makeRotationY(yaw).setPosition(cx + x, y, cz + z));
        slots.push(id);
      };
    },
    clear(slots: number[]) {
      for (const id of slots) batch.deleteInstance(id);
      slots.length = 0;
    },
  };
}
