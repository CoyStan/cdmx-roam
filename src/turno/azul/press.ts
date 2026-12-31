import { Mesh, ShaderMaterial, Vector3, Vector4 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { inkMasks } from "./press-card";
import { fragmentShader, vertexShader } from "./press-light";
import { pressGeometry } from "./press-props";

// Above the portales, scaled so even the nearest grip stays beyond the
// higher near plane used by the aerial camera. No new light or render pass.
const x=3574.92, y=45, z=-1093.827, scale=.0065;
const distance=Math.hypot(556,208);
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function ramp(value:number,a:number,b:number) {
  const t=clamp((value-a)/(b-a));
  return t*t*(3-2*t);
}

export function createPress(g:Game) {
  const camera=g.camera, oldFov=camera.fov;
  const previous=camera.position.clone(), rotation=camera.quaternion.clone();
  const motion=new Vector4(), eye=new Vector3(), ink=inkMasks();
  const material=new ShaderMaterial({
    uniforms:{uInk:{value:ink},uEye:{value:eye},uMotion:{value:motion}},
    vertexShader,fragmentShader,
  });
  const press=new Mesh(pressGeometry(),material);
  press.name="Portales de Santo Domingo · Dos tintas";
  press.position.set(x,y,z);
  press.scale.setScalar(scale);
  press.updateMatrix();
  press.matrixAutoUpdate=false;
  g.scene.add(press);
  let disposed=false;
  return {
    update(_dt:number,registration:number,pull:number) {
      if (disposed) return;
      const t=clamp(pull);
      const closed=ramp(t,0,.43)-ramp(t,.57,.91);
      const reveal=ramp(t,.86,1);
      const focus=reducedMotion() ? 0 : reveal;
      const shift=Math.max(-1,Math.min(1,registration))*20;
      motion.set(shift,closed,reveal,t>=.43 ? 1 : 0);
      const aim=36+22*focus, front=6*focus;
      const half=159-41*focus;
      const fov=360/Math.PI*Math.atan(half/(distance*Math.max(.22,Math.min(1,camera.aspect))));
      if (Math.abs(fov-camera.fov)>.001) {
        camera.fov=fov;
        camera.updateProjectionMatrix();
      }
      eye.set(0,aim+556,front+208);
      camera.position.set(x,y+eye.y*scale,z+eye.z*scale);
      camera.lookAt(x,y+aim*scale,z+front*scale);
      camera.updateMatrixWorld();
    },
    dispose() {
      if (disposed) return;
      disposed=true;
      press.removeFromParent();
      press.geometry.dispose(); material.dispose(); ink.dispose();
      ink.image.width=ink.image.height=0;
      camera.fov=oldFov;
      camera.position.copy(previous); camera.quaternion.copy(rotation);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    },
  };
}
