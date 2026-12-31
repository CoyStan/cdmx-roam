import { HalfFloatType, PerspectiveCamera, SRGBColorSpace, UnsignedByteType, WebGLRenderTarget } from "three";
import { env } from "../../core/env";
import type { Desk } from "../azul/scene";
import { atFinish, finishMark } from "./cast";
import { glassAspect, mirrorFrame, rim } from "./mirror-frame";

// Mamá is just behind the photographer. A positive offset turns the lens
// toward increasing world heading and moves her left in the reflection.
const eye = atFinish(0,4), mom = atFinish(.5,5.5);
const heading = finishMark.heading + Math.atan2(.5,1.5);

export function createFinishMirror({g}: Desk) {
  const {renderer,camera,scene} = g;
  const height = g.quality.tier==="low" ? 88 : 176;
  const target = new WebGLRenderTarget(height*glassAspect,height,{
    type:g.quality.post ? HalfFloatType : UnsignedByteType, generateMipmaps:false,
  });
  if (!g.quality.post) target.texture.colorSpace = SRGBColorSpace;
  target.texture.name = "Foto de llegada · Mamá";
  const reverse = new PerspectiveCamera(19.4,glassAspect,.18,136);
  const frame = mirrorFrame(target.texture);
  const {root} = frame;
  root.visible = false;
  scene.add(root);
  let dead = false, next = 0, last = NaN;

  function mount(yaw: number) {
    // Maintain a clear margin for the caption and pause button. The frame
    // sits in the actual photo frustum so the ordinary shutter captures it.
    const {aspect} = camera, portrait = aspect<1;
    const depth = Math.max(.69,camera.near+.4);
    const viewHeight = 2*depth*Math.tan(camera.fov*Math.PI/360)/camera.zoom;
    const width = portrait ? Math.min(.72*aspect,.45) : Math.min(.37*aspect,.54);
    const scale = viewHeight*width/(glassAspect+2*rim);
    const top = portrait ? .153 : .047;
    root.quaternion.copy(camera.quaternion);
    root.position.set(portrait ? 0 : .24*aspect*viewHeight,
      (.5-top)*viewHeight - (.5+rim)*scale,-depth).applyQuaternion(root.quaternion).add(camera.position);
    root.scale.setScalar(scale);
    root.rotateY(Math.max(-.09,Math.min(.09,yaw*.18)));
    root.rotateZ(-.012);
    const night = env.uNight.value;
    frame.glass.material.color.setRGB(1+night*.62,1+night*.44,1+night*.26);
  }

  function expose(yaw: number) {
    const floor = g.collider.floor(mom.x,mom.z,.15,true);
    reverse.position.set(eye.x,floor+1.5,eye.z);
    reverse.lookAt(eye.x+Math.sin(heading+yaw),floor+1.5,eye.z+Math.cos(heading+yaw));
    const old = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const shadows = renderer.shadowMap, auto = shadows.autoUpdate, pending = shadows.needsUpdate;
    // No sampling a live draw attachment, recursive render or shadow pass.
    root.visible = false;
    try {
      shadows.autoUpdate = shadows.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(scene,reverse);
    } finally {
      renderer.setRenderTarget(old,face,level);
      shadows.autoUpdate = auto;
      shadows.needsUpdate = pending;
      root.visible = true;
    }
  }

  return {
    update(dt: number, yaw: number) {
      if (dead) return;
      mount(yaw);
      next -= dt;
      if (next>0 && !(dt===0 && last!==yaw)) return;
      next = Math.max(0,Math.min(1/12,next+1/12));
      last = yaw;
      expose(yaw);
    },
    dispose() {
      if (dead) return;
      dead = true;
      frame.dispose();
      target.dispose();
    },
  };
}
