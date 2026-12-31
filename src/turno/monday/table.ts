import { CanvasTexture, Mesh, ShaderMaterial, SRGBColorSpace } from "three";
import type { Game } from "../../core/types";
import { makeTileCanvas, type Design } from "./tile";
import { fragmentShader, makeTableLight, vertexShader } from "./table-light";
import { makeProps } from "./table-props";

// An isolated tabletop above the studio, in the normal scene and post pass.
// The viewfinder and the centre crop keep the same physical print size at
// either orientation. No renderer, lights or additional targets are needed.
const distance = Math.hypot(.611-.02123,.123);
// Atmosphere switches to a 1–2 m near plane above the roofs. Enlarge
// the whole studio, lens included, so even the raised reflector is clear.
const scale = 5;

export function createTable(g: Game) {
  const { camera } = g, oldFov = camera.fov;
  const face = document.createElement("canvas");
  face.width = face.height = 480;
  const temporary = face.getContext("2d")!;
  temporary.fillStyle = "#19365f";
  temporary.fillRect(0,0,480,480);
  const tile = new CanvasTexture(face);
  tile.colorSpace = SRGBColorSpace;
  const light = makeTableLight();
  const card = { value:0 };
  const mat = new ShaderMaterial({
    uniforms: { uTile:{ value:tile }, uSlide:card, uLight:{ value:light } },
    fragmentShader, vertexShader,
  });
  const still = new Mesh(makeProps(),mat);
  still.name = "Inés · La firma";
  still.scale.setScalar(.001*scale);
  still.position.set(889,45,1218);
  still.updateMatrix();
  still.matrixAutoUpdate = false;
  g.scene.add(still);
  let design = -1, loaded = false, ticket = 0, disposed = false;
  function update(_dt: number, offset: number, selected: Design) {
    if (disposed) return 0;
    if (selected !== design) {
      design = selected;
      loaded = false;
      const request = ++ticket;
      void makeTileCanvas(selected).then(source => {
        if (request !== ticket) return;
        tile.image = source;
        tile.needsUpdate = true;
        loaded = true;
      });
    }
    const fov = 360 / Math.PI * Math.atan(.196 / (distance * Math.max(.22,Math.min(1,camera.aspect))));
    if (Math.abs(camera.fov-fov) > .001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(889,45+.611*scale,1218+.123*scale);
    camera.lookAt(889,45+.02123*scale,1218);
    camera.updateMatrixWorld();
    card.value = Math.max(-1,Math.min(1,offset));
    // The same amount of motion clears the signature from either side.
    const t = Math.max(0,Math.min(1,(Math.abs(card.value)-.16)/.40));
    return loaded ? t*t*(3-2*t) : 0;
  }
  return {
    update,
    get ready() { return loaded && !disposed; },
    dispose() {
      if (disposed) return;
      disposed = true;
      ++ticket;
      still.removeFromParent();
      still.geometry.dispose();
      mat.dispose();
      tile.dispose();
      light.dispose();
      camera.fov = oldFov;
      camera.updateProjectionMatrix();
    },
  };
}
