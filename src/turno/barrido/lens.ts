import type { Game } from "../../core/types";
import { reducedMotion } from "../../core/camera/boom";
import { clamp, wrap } from "../../drive/body";
import { createPass, SWEEP_AT } from "./car";
import { LENS } from "./site";
import { openShutter } from "./shutter";

export type Take = "miss" | "pass" | "sharp";
export type Mode = "free" | "track" | "fixed";
const offset = -.29;
const panRate = .585;
const pi = Math.PI;

export function viewScale(aspect: number) {
  // A 4:5 vertical print or 1.9:1 panorama, centred in the viewport.
  const span = clamp(aspect,.8,1.9);
  const halfWidth = .348 + .12 * (span-.8);
  return { halfWidth, fov: 360 / pi * Math.atan(halfWidth / Math.min(aspect, 1.9)) };
}

export function gradeShot(time: number, error: number, span: number, speed: number, relative: number, still: boolean): Take {
  const normalized = Math.abs(Math.tan(error)) / span;
  if (Math.abs(error)>1 || normalized>.79 || Math.abs(time-SWEEP_AT)>1.63) return "miss";
  // Both composition and actual optical tracking count. A tripod in
  // reduced motion scores entirely on the position of the passing car.
  const held = still || speed>.25 && Math.abs(relative)<.25;
  return held && normalized < .29 && Math.abs(time-SWEEP_AT) < .54 ? "sharp" : "pass";
}

export function createLens(g: Game) {
  const camera = g.camera, oldFov = camera.fov;
  const original = g.portraitSpace, standing = {x:LENS.x,z:LENS.z,radiusSq:15**2};
  g.portraitSpace = standing;
  const still = reducedMotion();
  let yaw = still ? 0 : offset, assist = false;
  let left = false, right = false, drift = 0, speed = 0, relative = 0;
  let previousYaw = yaw, previousError = 0, grade: Take = "miss";
  let pass: ReturnType<typeof createPass> = null;
  let exposure: ReturnType<typeof openShutter> | undefined;
  let lastExposureTime = 0;
  let halfWidth = .4;
  function park() {
    pass?.dispose();
    pass = null;
    exposure?.dispose();
    exposure = undefined;
    left = right = false;
    yaw = previousYaw = still ? 0 : offset;
    previousError = relative = drift = speed = 0;
    grade = "miss";
  }
  function mode(): Mode { return still ? "fixed" : assist ? "track" : "free"; }
  function update(dt:number) {
    const scale = viewScale(camera.aspect);
    halfWidth = scale.halfWidth;
    if (pass) {
      pass.update(dt);
      if (exposure) {
        dt=pass.time-lastExposureTime;
        lastExposureTime=pass.time;
      }
      const p = pass.locate();
      const bearing = wrap(Math.atan2(p.x-LENS.x,p.z-LENS.z)-LENS.heading);
      if (!still) {
        if (assist) yaw = clamp(bearing,offset,.49);
        else if (exposure) yaw += speed*dt;
        else yaw += drift + panRate*(Number(left)-Number(right))*dt;
        yaw=clamp(yaw,-.76,.83);
      }
      drift = 0;
      const error = wrap(bearing-yaw);
      if (dt>0) {
        const a = 1 - Math.exp(-dt*13);
        speed += (clamp((yaw-previousYaw)/dt,-2,2)-speed)*a;
        relative += (clamp((error-previousError)/dt,-2,2)-relative)*a;
      }
      previousYaw = yaw;
      previousError = error;
      if (!exposure) grade = gradeShot(pass.time,error,halfWidth,speed,relative,still);
    }
    const heading = LENS.heading + yaw;
    camera.position.set(LENS.x,LENS.y,LENS.z);
    camera.lookAt(LENS.x+Math.sin(heading), LENS.y+.007, LENS.z+Math.cos(heading));
    if (camera.fov !== scale.fov) { camera.fov=scale.fov; camera.updateProjectionMatrix(); }
  }
  return {
    park, update, mode,
    start() {
      park();
      pass = createPass(g);
      return !!pass;
    },
    ready() { return grade !== "miss"; },
    locked() { return grade === "sharp"; },
    done() { return !!pass?.done; },
    time() { return pass?.time ?? 0; },
    tracking() { return assist; },
    toggle() {
      if (still || exposure) return;
      assist=!assist;
      left=right=false;
      if (!pass) yaw=offset;
    },
    hold(which:"left"|"right", down:boolean) {
      if (still || assist || exposure) return;
      if (which==="left") left=down; else right=down;
    },
    release() { left=right=false; drift=0; },
    drag(dx:number) {
      if (still || assist || !pass || exposure) return;
      drift-=dx*2*halfWidth;
    },
    expose() {
      if (!pass || exposure) return;
      lastExposureTime=pass.time;
      if (!still && grade!=="miss") pass.expose();
      exposure = openShutter(still);
      return grade;
    },
    afterRender() {
      if (!pass || !exposure) return;
      const image=exposure.frame(g.renderer.domElement,pass.time,pass.done);
      if (image===undefined) return;
      exposure=undefined;
      return {image,grade};
    },
    dispose() {
      park();
      if (g.portraitSpace===standing) g.portraitSpace=original;
      camera.fov=oldFov;
      camera.updateProjectionMatrix();
    },
  };
}
export type Lens = ReturnType<typeof createLens>;
