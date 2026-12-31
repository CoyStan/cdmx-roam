import { reducedMotion } from "../core/camera/boom";
import type { Game, System } from "../core/types";
import { streetBirds } from "./furniture-birds";

// Southwest corner of San Luis Potosí, immediately before the taco stand.
// Local +f is down Orizaba. +u points left toward the street.
const X = 929.06, Z = 1418.59, YAW = .234, S = Math.sin(YAW), C = Math.cos(YAW);
// Feet on the pavement, delay, lateral spread in the air, plumage.
const flock = [
  [-1.48, .44, .04, 2.2, .86],
  [-1.07,-.46, .12,  .5, 1.48],
  [ -.58, .39,   0, 7.2, .73],
  [ -.23,-.42, .17, 4.8, 1.24],
  [  .38, .22, .09, 6.1, .82],
  [  .87,-.49, .21, 3.5, 1.37],
  [ 1.46, .08, .13, 1.7, .62],
  [ 1.12, .85, .64, 5.5, 3.68],
] as const;
const tones = flock.map(b => b[4]);
function ease(a: number, b: number, t: number) {
  const u = Math.min(1, Math.max(0, (t-a)/(b-a)));
  return u*u*(3-2*u);
}

// A walker can turn this corner, or the driver can leave a car on the
// pavement. Check the little patch of crumbs only while it is occupied.
function crowded(g: Game) {
  function near(x: number, z: number, margin: number) {
    const dx = x-X, dz = z-Z;
    return Math.abs(dz) < 5 && Math.abs(dx) < 5 &&
      Math.abs(dx*S + dz*C) < 1.5+margin && Math.abs(dx*C - dz*S - .18) < .68+margin;
  }
  for (const d of g.collider.dynamic) if (near(d.x,d.z,d.r+.65)) return true;
  if (g.walkers) for (const p of g.walkers) if (p.on && near(p.x,p.z,.86)) return true;
  return false;
}

export function createOrizabaBirds(g: Game, busy: () => boolean, flutter: (x: number, z: number) => void): System {
  let visible = false, ready = true, cooldown = 0, clock = 0, flight = -1, heard = false;
  function hide() {
    if (visible) streetBirds.get(g)?.release();
    visible = false;
  }
  g.on("teleport", hide);
  return { name: "orizabaBirds", update(dt) {
    if (dt <= 0 || g.paused || g.photo) return;
    cooldown = Math.max(0, cooldown-dt);
    const dx = g.focus.x-X, dz = g.focus.z-Z, range = dx*dx + dz*dz;
    if (range > 115**2) { ready = true; return hide(); }
    if (g.mode !== "drive" || (!visible && (!ready || cooldown > 0)) ||
        !g.chunks.list.has("1,2") || busy()) return hide();

    const ahead = -(dx*S + dz*C), lane = dx*C - dz*S;
    if ((!visible || flight < 0) && (ahead < 6 || lane < 1.5 || lane > 8 ||
        Math.cos(g.heading-YAW) < .8)) return hide();

    // A car accelerating out of the bakery bay can cover the last 60 m
    // in 1.6 seconds. Leave room to see the laggard in both cameras.
    const braking = g.input.brake > .2 || g.input.y < -.2;
    const gas = Math.max(g.input.y, g.input.gas);
    const lead = braking ? 1.15*g.speed : 1.65*g.speed + (gas > .5 && g.speed > 5 ? 11 : 0);
    if (!visible && (ahead > Math.max(35,lead+12) || ahead < 10)) return;
    const urgent = (!visible || flight < 1.1) && crowded(g);
    if (!visible && urgent) return;
    const batch = streetBirds.get(g);
    if (!batch || !batch.begin(tones)) return hide();
    if (!visible) { visible = true; flight = -1; heard = false; }
    if (flight > 5.2) return;
    clock += dt;
    if (flight < 0) {
      if (urgent || ahead < 12 || ahead < Math.min(82, lead)) {
        flight = 0; ready = false; cooldown = 90;
      }
    } else flight += dt * (urgent ? 2 : 1);

    const calm = reducedMotion();
    for (let i = 0; i < flock.length; i++) {
      const [front, side, delay, fan] = flock[i], late = i === flock.length-1;
      const age = Math.max(0, flight-delay), size = late ? 1.78 : 1.43;
      let f = front, u = side, y = .15, wings = 0, roll = 0, yaw = YAW;
      let pitch = .55 * ease(.3, .96, Math.sin(5*clock + i*1.9));
      if (!age) {
        // The white bird gets two false starts while the rest are climbing.
        if (late && flight > 0) {
          const second = flight > .32;
          const t = (flight-(second ? .32 : 0))/.32, hop = 4*t*(1-t);
          y += hop * (calm ? .12 : second ? .44 : .23);
          pitch = -.27*hop;
          wings = hop * (second ? .88 : .42);
        }
      } else {
        // Rise vertically clear of pedestrians and the awning before
        // fanning over the road, then bank back to the 7.5 m parapet.
        const end = late ? 4.25 : 4.25-delay, perch = 21.6 + i*1.25;
        const out = ease(.68, 2.14, age), back = ease(2.14, end, age);
        const crest = ease(.9, 2.65, age) * (1-ease(2.65, end, age));
        const lift = 1-Math.max(0, 1-age/1.14)**2;
        f += (perch-front)*ease(0, end, age);
        u += (fan-side)*out;
        u += (-2.512 - (perch-20.2)*.01348 - u)*back;
        y += 6.2*lift + 1.23*back + (calm ? 1.95 : 2.3 + (i%4)*.61)*crest;
        wings = ease(0,.09,age) * (1-ease(end-.23,end,age));
        yaw += .55*out - 1.14*back;
        pitch = -.62*(1-lift) + .21*back*(1-ease(end-.3,end,age));
        roll = calm ? 0 : .35*Math.sin(Math.PI*(out+back));
      }
      const x = X + S*f + C*u, z = Z + C*f - S*u;
      batch.put(i, x, y, z, yaw, pitch, roll, size, wings);
      if (!heard && i === 2 && age > .08 && age < 2.35 &&
          (x-g.focus.x)**2 + (z-g.focus.z)**2 <= 23**2) {
        heard = true; flutter(x,z);
      }
    }
    batch.submit();
  } };
}
