import { Color, Group, Mesh, Sphere, Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { env } from "../../core/env";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial, jets } from "../../world/furniture-material";
import { cafeGeometry, OLLA } from "./front-model";
import { paintedPanels } from "./front-paint";
import { CAFE_TABLE, fromCafe, VERA_CAFE } from "./site";

function steam(small: boolean) {
  const plume = jets(small ? 2 : 4);
  plume.begin();
  // The city's steam shader expects world coordinates, including when
  // the mesh is a child of the shop. Its culling sphere stays local.
  for (const [u, height] of [[-.064, .411], [.058, .349], [.014, .28], [-.024, .326]]) {
    const { x, z } = fromCafe(OLLA.x+u, OLLA.z);
    plume.push(x, VERA_CAFE.y+OLLA.y, z, 1, .022, 0, .025, height);
  }
  plume.end();
  const { mesh } = plume;
  mesh.name = "Vapor de canela";
  mesh.geometry.boundingSphere = new Sphere(new Vector3(OLLA.x, OLLA.y+.35, OLLA.z), .81);
  mesh.frustumCulled = true;
  mesh.material.uniforms.uHazeFar = { value: new Color(1.21, 1.217, 1.175) };
  return mesh;
}

function shadows() {
  const shade = contactShadows();
  shade.begin();
  shade.put(0, 0, .108, 0, 7.8, .89);
  shade.put(1.735, 0, .577, 0, 3.64, 1.14);
  shade.put(3.02, 0, 1.097, 0, .76, .63);
  shade.put(CAFE_TABLE.x, 0, CAFE_TABLE.z, 0, 2.37, 1.36);
  for (const u of [-.607, .607]) for (const v of [-.297,.297])
    shade.put(CAFE_TABLE.x+u, 0, CAFE_TABLE.z+v, 0, .34, .32);
  shade.mesh.computeBoundingSphere();
  shade.mesh.frustumCulled = true;
  return shade.mesh;
}

export function createCafeFront(g: Game, prepareProp?: (mesh: Mesh) => void) {
  const small = g.quality.mobile || g.quality.tier === "low";
  const root = new Group();
  root.name = "La de Siempre";
  root.position.set(VERA_CAFE.x, VERA_CAFE.y, VERA_CAFE.z);
  root.rotation.y = VERA_CAFE.heading;
  root.updateMatrix();
  root.matrixAutoUpdate = false;
  const { geometry, street } = cafeGeometry();
  const facade = new Mesh(geometry, furnitureMaterial());
  facade.name = "Vera · cocina, toldo y mesa";
  facade.castShadow = !small;
  facade.receiveShadow = true;
  prepareProp?.(facade);
  const paint = paintedPanels(small), shade = shadows(), vapor = steam(small);
  root.add(facade, paint, shade, vapor);
  g.scene.add(root);
  const near = small ? 23**2 : 36**2, far = small ? 90**2 : 132**2;
  const all = geometry.index!.count;
  let disposed = false;
  function update() {
    if (disposed) return;
    const eye = g.camera.position;
    const d2 = (eye.x-VERA_CAFE.x)**2 + (eye.y-2)**2 + (eye.z-VERA_CAFE.z)**2;
    root.visible = d2 < far;
    if (!root.visible) return;
    geometry.setDrawRange(0, d2 < near ? all : street);
    shade.visible = d2 < near;
    vapor.visible = d2 < 16**2 && !reducedMotion();
    paint.material.color.setScalar(1.024 - .51*env.uNight.value);
  }
  update();
  return {
    root, update,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      // A player-owned mug may be attached or in transit to a hook.
      // Its materials and geometry have a separate lifetime.
      paint.material.map?.dispose();
      shade.dispose();
      for (const m of [facade, paint, shade, vapor]) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
