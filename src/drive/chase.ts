import { Vector2, Vector3 } from "three";
import { createBoom, reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import { clamp, wrap, type Body } from "./body";
import type { createCockpit } from "./cockpit";
import type { Car } from "./fleet";

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Position the live camera. Driving blends the returned FOV during handoffs. */
export function createChase(g: Game, body: Readonly<Body>, cockpit?: Pick<ReturnType<typeof createCockpit>, "eye">) {
  const placeCamera = createBoom(g), eye = new Vector3(), look = new Vector3();
  const viewport = new Vector2();
  let paired = 0;
  let rear = false;
  let yaw = 0, orbit = 0, orbitView = 0, tilt = 0, idle = 2, fov = 60, zoom = 1, reachBack = 1, fresh = true;
  let roadY = 0, reverse = 0, preview = 0, impulse = 0, compression = 0, shake = 0, thud = 0;

  function reset(angle?: number, pitch = 0, restoreZoom = false) {
    fresh = true;
    if (angle !== undefined) { orbit = angle; tilt = pitch; idle = 2; }
    if (restoreZoom) zoom = 1;
  }
  function impact(k: number) { shake = Math.min(1, shake + k * .78); impulse += k * 6; }
  function bump(amount: number) { thud = Math.max(thud, amount); }

  function update(c: Car, dt: number, slipAngle: number, clock: number, framePair = 0) {
    const i = g.input, cam = g.camera, s = c.kind.spec, moto = s.motorcycle, tall = c.kind.height;
    const portrait = cam.aspect < 1, calm = reducedMotion(), v = g.speed;
    // Leaving the grid from Pause can end that shot in a single tick.
    paired = fresh ? framePair : Math.max(framePair, paired - dt * 2.5);
    // Most of the widening happens in the first block. Keep the cockpit,
    // scooter and backing views on their original speed scales.
    const chase = !moto && !g.firstPerson && body.forward >= 0;
    const pace = chase ? 1.4 * v / (v + 28) : v / (moto ? 24 : 45);
    const speed = calm ? 0 : Math.min(1, pace);
    orbit = wrap(orbit - i.lookX); tilt = clamp(tilt + i.lookY, -.55, .9);
    idle = i.lookX || i.lookY ? 0 : idle + dt;
    zoom = clamp(zoom * (1 + i.zoom * .09), .7, 1.9);
    i.lookX = i.lookY = i.zoom = 0;
    if (idle > 1.5 && Math.abs(body.forward) > 2) { const k = Math.exp(-2.4 * dt); orbit *= k; tilt *= k; }
    if (fresh) {
      orbitView = orbit; roadY = c.y; yaw = c.heading;
      preview = reverse = compression = impulse = shake = thud = 0;
    }
    roadY = clamp(roadY + (c.y - roadY) * ease(9, dt), c.y - .36, c.y + .36);

    // A damped impact and a single rebound. Flat roads stay steady at speed.
    const decay = Math.exp(-7 * dt), cos = Math.cos(13 * dt), sin = Math.sin(13 * dt);
    const displacement = compression * cos + impulse * sin / 13;
    impulse = decay * (impulse * cos - compression * 13 * sin);
    compression = decay * displacement;
    shake *= Math.exp(-8 * dt); thud *= Math.exp(-9 * dt);
    const j = calm ? 0 : shake * .065 + Math.min(.018, thud * .02);
    const jx = j && Math.sin(clock * 49) * j, jy = j && Math.cos(clock * 57) * j;
    let lens: number;
    const cut = rear !== !!i.lookBack;
    rear = !!i.lookBack;
    if (rear) {
      // Cut straight to the road behind. A spinning camera would obscure
      // the next turn. Keep the usual zoom, orbit and steering untouched.
      const x = Math.sin(c.heading), z = Math.cos(c.heading);
      const cabin = g.firstPerson;
      const arm = cabin ? -.6 : s.arm * (portrait ? 1.19 : 1.04);
      const y = Math.max(roadY + tall + (cabin ? .28 : 1.65), roadY + (cabin ? 1.8 : 3.1));
      eye.set(c.x + x*arm, y, c.z + z*arm);
      const span = placeCamera(eye, tall*.7, dt, fresh || cut);
      const behind = cabin ? 10 : 2.9*span + .2;
      look.set(c.x - x*behind, roadY + (cabin ? 1.1 : tall*.66 + .4), c.z - z*behind);
      cam.lookAt(look);
      // Follow turns in the background so release is immediate.
      yaw = c.heading;
      preview = 0;
      lens = cabin ? 78 : portrait ? 73 : 62;
    } else if (g.firstPerson) {
      const seat = cockpit?.eye(c) ?? s.eye, k = Math.sin(c.heading), q = Math.cos(c.heading);
      const roll = calm ? 0 : c.roll, ex = seat[0] - (moto ? 1.2 * Math.sin(roll) : 0), ez = seat[2];
      const up = seat[1] + (calm ? 0 : c.heave + jy) - (moto ? 1.2 * (1 - Math.cos(roll)) : 0);
      cam.position.set(c.x + q * ex + k * ez, roadY + up - Math.sin(c.pitch) * ez * (calm ? 0 : .55), c.z - k * ex + q * ez);
      // During a slide the nose already points well inside the path.
      // Ease off the extra head turn so the exit stays in the windscreen.
      const sport = c.kind.id === "deportivo";
      const anticipate = sport ? 1 - clamp((Math.abs(slipAngle) - .077) / .17, 0, 1) : 1;
      // Keep the rightmost speed digit in a narrow view at parking lock.
      const headTurn = sport && portrait ? clamp(body.yaw, -1, 1) : body.yaw;
      const h = c.heading + orbit - (calm ? 0 : headTurn * .08 * anticipate);
      const p = (moto ? (portrait ? -.23 : -.302) : sport ? -.108 : -.06) - (calm ? 0 : c.pitch * .55) - tilt;
      const bank = roll * (moto ? .32 : 1);
      look.set(Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p)).add(cam.position);
      cam.up.set(-q * Math.sin(bank), Math.cos(bank), k * Math.sin(bank));
      cam.lookAt(look); cam.up.set(0, 1, 0);
      lens = moto ? (portrait ? 88 : 78) + speed * 6 : 70 + speed * 11;
    } else {
      // Raise the lens and look behind the axle without reversing screen left and right.
      const backing = body.forward < -.65 || (body.forward < -.1 && reverse > .35);
      const automatic = clamp((idle - .3) * 2, 0, 1);
      reverse += ((backing ? automatic : 0) - reverse) * ease(3.8, dt);
      // Follow part of the slide. Let the arm catch up quickly so the
      // driver can unwind the wheel without swinging past the exit.
      const moving = clamp(body.forward / 8, 0, 1);
      const drift = clamp(slipAngle * (calm ? .45 : .36), -.27, .27) * moving;
      const turn = calm ? clamp(body.yaw * .23, -.34, .34) : clamp(body.yaw * .2, -.31, .31);
      preview += (turn * moving * automatic - preview) * ease(6, dt);
      // With a fixed lens the tail needs more room. Bring the arm round
      // the bend earlier without changing its length or speeding up its spring.
      const narrow = portrait && c.kind.id === "deportivo"
        ? clamp(((calm ? .72 : .65) - cam.aspect) / .2, 0, 1) : 0;
      const want = c.heading - drift - preview * (calm ? .32 + .6 * narrow : .6);
      const follow = moto ? 8.5 + speed * 2 : calm ? 5.4 : 7.5 + speed;
      yaw = wrap(yaw + wrap(want - yaw) * ease(follow, dt));
      const reach = zoom * (1 + speed * (moto ? .17 : .13) + reverse * .19);
      reachBack += (reach - reachBack) * (fresh ? 1 : ease(3.6, dt));
      // Keep the whole drag but limit the arc swept through walls per frame.
      const delta = wrap(orbit - orbitView);
      orbitView = wrap(orbitView + clamp(delta * ease(21, dt), -3.4 * dt, 3.4 * dt));
      const h = yaw + orbitView, push = calm ? 0 : clamp(compression, -.12, .34);
      const scale = moto ? (portrait ? 1.15 : 1.04) : (portrait ? 1.12 : 1);
      // On a slim phone the other lane falls outside the lens at rest.
      // Step back and aim just right of the car until the two lanes separate.
      const pair = paired && paired * clamp((.725 - cam.aspect) / .26, 0, 1) * Math.max(0, 1 - Math.abs(orbitView));
      const length = s.arm * reachBack * scale - push + pair * 1.44;
      const elevation = moto ? .235 - speed * .045 : .22 - speed * .05;
      const pitch = clamp(elevation + tilt + reverse * (calm ? .27 : .46), -.06, 1.25);
      const side = Math.cos(pitch) * length, top = Math.sin(pitch) * length;
      const hy = roadY + tall * .62 + .55, roof = c.y + tall + .38;
      eye.set(c.x - Math.sin(h) * side + Math.cos(h) * jx,
        Math.max(roof, hy + top + jy - push * .32), c.z - Math.cos(h) * side - Math.sin(h) * jx);
      const arm = placeCamera(eye, tall * .7, dt, fresh || cut);
      const limit = calm ? .45 : .4;
      let sweep = clamp(wrap(want - yaw) - preview * (calm ? 1 : .85), -limit, limit);
      if (chase && narrow) {
        // The arm already follows the slide. On narrow screens a second
        // look into the turn can push the rear lamp out past the edge.
        // At fixed FOV, centre some of the tail's lateral displacement
        // while the arm catches up. Free look still belongs to the driver.
        const tail = calm ? clamp(Math.sin(c.heading - yaw), -.32, .32) : 0;
        const weight = automatic * Math.max(0, 1 - Math.abs(orbitView) * 8);
        sweep += (.06 * Math.tanh(sweep / .06) - tail - sweep) * narrow * weight;
      }
      const ahead = h + sweep;
      const lead = ((1.6 + speed * (moto ? 3.6 : 3.4)) * (1 - reverse) - reverse * s.arm * .32)
        * Math.max(0, Math.cos(orbitView)) * arm;
      const rise = clamp(roof - hy - top, 0, length * .17);
      // A small bearing avoids looking exactly straight down at full compression.
      look.set(c.x + Math.sin(ahead) * lead + Math.sin(h) * .15,
        hy + (moto ? -.1 : .38) + speed * .18 - reverse * .85 - (1 - arm) * .65 + rise * arm,
        c.z + Math.cos(ahead) * lead + Math.cos(h) * .15);
      if (portrait && c.kind.id === "deportivo") {
        // On a short portrait display the map sits over the left tail
        // lamp. Use the renderer's cached CSS size, no layout read.
        const room = g.renderer.getSize(viewport).y;
        const small = clamp((742 - room) / 174, 0, 1);
        look.y -= (.78 + pair * .68) * small * arm;
      }
      if (pair > 0) {
        const lateral = 1.23 * pair * arm;
        look.x -= Math.cos(h) * lateral;
        look.z += Math.sin(h) * lateral;
      }
      cam.lookAt(look);
      lens = (portrait ? 65 : 58) + speed * (moto ? 11 : 12);
    }
    // A view switch at speed should land at the correct zoom immediately.
    fov += (lens - fov) * (fresh || cut || calm ? 1 : ease(g.firstPerson || moto ? 3 : 4.5, dt));
    fresh = false;
    return fov;
  }
  return { update, reset, impact, bump };
}
