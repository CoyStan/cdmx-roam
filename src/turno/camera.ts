import { Vector3 } from "three";
import { reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import { clamp } from "../drive/body";
import type { Pose } from "../drive/place";
import { customerSpace, luzStandAt } from "./route";

function local(out: Vector3, p: Pose, r: number, f: number, y: number) {
  const c = Math.cos(p.heading), s = Math.sin(p.heading);
  return out.set(p.x - c * r + s * f, y, p.z + s * r + c * f);
}
const smooth = (a: number) => a * a * (3 - 2 * a);

/** Warm the opening from the same street-level angle while the opaque
 * cover is up. No actor, input, audio or mission state is started here. */
export function frameDeparture(g:Game,aim:Vector3,p:{x:number;z:number},heading:number,height=0,age=0,preview=false) {
  // The planted foot and the open visor are on the camera side.
  // Move towards a profile on tall screens to keep the cook in shot.
  const { camera:cam } = g;
  const tall = clamp((1.5-cam.aspect)/1.04,0,1);
  const push = smooth(age/2.27);
  const c = Math.cos(heading), s = Math.sin(heading);
  const r = -2.16-.51*tall+.115*push, f = 1.72-.75*tall;
  const dx = -c*r+s*f, dz = s*r+c*f;
  // The launch reserves the lane. An already-parked car beside it
  // can still cover this angle. In that case stay on the live boom.
  if (!preview) for (const disc of g.collider.dynamic) {
    if ((disc.owner as {state?:string}|null)?.state==="player") continue;
    const x=disc.x-p.x, z=disc.z-p.z;
    const t=clamp((x*dx+z*dz)/(r*r+f*f),0,1);
    if ((x-dx*t)**2+(z-dz*t)**2<(disc.r+.32)**2) return false;
  }
  const lead = .875-.245*tall;
  cam.position.set(p.x+dx,height+.89+.13*tall+.035*push,p.z+dz);
  cam.lookAt(aim.set(p.x+s*lead,height+.85,p.z+c*lead));
  const angle=56+33*clamp((1.75-cam.aspect)/1.3,0,1);
  if (Math.abs(cam.fov-angle)>.001) { cam.fov=angle; cam.updateProjectionMatrix(); }
  return true;
}

/** The vehicle boom still runs underneath the opening. It owns collision,
 * input and the target view even when the player takes off immediately. */
export function shiftCamera(g: Game) {
  const cam = g.camera, aim = new Vector3(), eye = new Vector3();
  const canvas = g.renderer.domElement;
  let launched = false, yaw = 0, pitch = 0, shot = false, locked = false, pan = 0;
  let portraitSpace: Game["portraitSpace"], previousSpace: Game["portraitSpace"];
  let kerb: boolean | undefined;
  let id = -1, x = 0, y = 0;
  function drag(e: PointerEvent) {
    // A finger can lift over the pause sheet. Its capture still ends even
    // though this event is not allowed to move the composition.
    if (e.pointerId === id && (e.type === "pointerup" || e.type === "pointercancel" || e.type === "lostpointercapture")) {
      id = -1;
      if (locked && !g.paused) e.stopImmediatePropagation();
      return;
    }
    if (!locked || g.paused) return;
    e.stopImmediatePropagation();
    if (!shot) return;
    if (e.type === "pointerdown" && id < 0) {
      canvas.setPointerCapture(id = e.pointerId);
    } else if (e.pointerId !== id) return;
    else if (e.type === "pointermove") {
      yaw = clamp(yaw + (e.clientX - x) * .002, -.38, .38);
      pitch = clamp(pitch + (e.clientY - y) * .002, -.22, .22);
    } else return;
    x = e.clientX;
    y = e.clientY;
  }
  const gestures = ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"] as const;
  for (const name of gestures) canvas.addEventListener(name, drag, { capture:true });
  function fov(degrees: number) {
    if (Math.abs(cam.fov - degrees) < .001) return;
    cam.fov = degrees;
    cam.updateProjectionMatrix();
  }
  return {
    opening(_dt: number, age: number, moving: boolean) {
      if (launched) return;
      // Cut on the first throttle input, or at the end of the cook's
      // wave. The driving camera has already framed the road this tick.
      if (g.firstPerson || g.mode !== "drive" || moving || g.speed>.2 || age>=2.27 || reducedMotion()) {
        launched = true;
        return;
      }
      if (!frameDeparture(g,aim,g.focus,g.heading,g.focus.y,age)) launched=true;
    },
    cut() { launched = true; },
    // Look just far enough across the bars for both the car and Luz
    // to fit in a portrait viewport while the delivery is being offered.
    approach(dt: number, d: number) {
      if (cam.aspect >= .95 || reducedMotion()) return;
      pan += (clamp((23 - d) / 14, 0, 1) * .13 - pan) * (1 - Math.exp(-5*dt));
      if (pan > .0005) cam.rotateY(-pan);
    },
    frameKey(code: string) {
      if (!shot) return;
      if (code === "ArrowLeft" || code === "KeyA") yaw = clamp(yaw + .019, -.38, .38);
      if (code === "ArrowRight" || code === "KeyD") yaw = clamp(yaw - .019, -.38, .38);
      if (code === "ArrowUp" || code === "KeyW") pitch = clamp(pitch + .019, -.22, .22);
      if (code === "ArrowDown" || code === "KeyS") pitch = clamp(pitch - .019, -.22, .22);
    },
    beginPortrait() {
      locked = true;
      g.releasePointer?.();
    },
    exchange(p: Readonly<Pose>, time: number) {
      const floor = g.collider.floor(p.x, p.z, .15);
      const push = reducedMotion() ? 0 : smooth(clamp(time / 1.58, 0, 1)) * .14;
      local(eye, p, -.2 + push, 4.4, floor + 1.47);
      local(aim, p, 2.22, 3.13, floor + 1.34);
      cam.position.copy(eye);
      cam.lookAt(aim);
      fov(cam.aspect < .93 ? Math.min(81, 2 * Math.atan(.31 / cam.aspect) * 180 / Math.PI) : 32);
    },
    portrait(p: Readonly<Pose>, t: number, framing: boolean) {
      shot = framing;
      // The courier is behind the lens now, even when the player walked
      // up to the front bumper. Keep the exchange's pedestrian exclusion.
      if (!portraitSpace && !g.handoff && g.audienceSpace) {
        previousSpace = g.portraitSpace;
        portraitSpace = g.portraitSpace = g.audienceSpace;
      }
      const floor = g.collider.floor(p.x, p.z, .15);
      // Back up two steps along the pavement, a little toward the kerb.
      // The jacaranda and lamp behind Luz clear her hair at this angle.
      local(eye, p, 2.02, 5.8, floor + 1.37);
      if (kerb === undefined) {
        // A blocked convoy can stop early beside a shelter or a wall.
        // Pick a clear mark once, so the framing never jumps on a drag.
        const mark = luzStandAt(p), owner = customerSpace.get(g);
        const dx = mark.x-eye.x, dz = mark.z-eye.z;
        kerb = g.collider.sweep(eye.x, eye.z, mark.x, mark.z, eye.y) < 1 ||
          g.collider.sweep(eye.x, eye.z, p.x, p.z, eye.y) < 1 ||
          !!g.arrivals?.occupied(eye.x, eye.z, .42) ||
          !!g.arrivals?.occupied(eye.x+dx*.5, eye.z+dz*.5, .46);
        // Trunks, posts and a scooter parked on the pavement use discs.
        if (!kerb) for (const disc of g.collider.dynamic) {
          if (disc.owner === owner) continue;
          const x = disc.x-eye.x, z = disc.z-eye.z;
          const u = clamp((x*dx+z*dz)/(dx*dx+dz*dz), 0, 1);
          if ((x-u*dx)**2 + (z-u*dz)**2 < (disc.r+.32)**2) { kerb = true; break; }
        }
      }
      if (kerb) local(eye, p, .35, 5.8, floor + 1.37);
      const span = kerb ? .67 : .594;
      const width = Math.max(span, .535*cam.aspect);
      const degrees = 2 * Math.atan(width/cam.aspect) * 180 / Math.PI;
      // Protect the fingertips and the far bumper in a tall 4:5 print.
      // A wider finder has room for a much larger horizontal movement.
      const room = .044 + (width-span)*.48;
      yaw = clamp(yaw, -room, room);
      const tilt = pitch * clamp(3*(width/cam.aspect-.39), .45, .78);
      const across = kerb ? .83 : -.57;
      local(aim, p, (kerb ? .35 : 2.02) + across + 3.6*yaw,
        2.2 + across*yaw, floor + 1.01 + 3.6*tilt);
      // If the courier's mark was blocked, begin on this side of the
      // Vocho too. A short optical push avoids travelling through the car.
      const push = reducedMotion() ? 0 : 1 - smooth(clamp(t / .85, 0, 1));
      cam.position.copy(eye);
      cam.lookAt(aim);
      fov(degrees + push*1.5);
    },
    dispose() {
      if (portraitSpace && g.portraitSpace === portraitSpace) g.portraitSpace = previousSpace;
      for (const name of gestures) canvas.removeEventListener(name, drag, { capture:true });
      if (id >= 0 && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    },
  };
}

/** Called directly after post.render. A local, bounded JPEG without HUD or
 * device metadata, even when the WebGL back buffer is transient. */
export function capture(g: Game, portraitPrint = false): string | undefined {
  const source = g.renderer.domElement, canvas = document.createElement("canvas");
  // The 4:5 finder on tall phones cuts the sky and foreground equally.
  // Other shoots (especially the newspaper spread) use the whole image.
  const h = portraitPrint ? Math.min(source.height, Math.round(source.width * 1.25)) : source.height;
  const scale = Math.min(1, 960 / Math.max(source.width, h));
  canvas.width = Math.round(source.width * scale); canvas.height = Math.round(h * scale);
  try {
    const c = canvas.getContext("2d");
    if (!c || !canvas.width || !canvas.height) return;
    if (h < source.height) {
      c.drawImage(source, 0, (source.height - h) / 2, source.width, h, 0, 0, canvas.width, canvas.height);
    } else c.drawImage(source, 0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL("image/jpeg", .83);
    if (jpeg.startsWith("data:image/jpeg;base64,") && jpeg.length < 900000) return jpeg;
  } catch { /* Photo storage or readback unavailable on this device. */ }
  finally { canvas.width = canvas.height = 0; }
}
