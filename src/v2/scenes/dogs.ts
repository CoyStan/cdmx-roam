import type { Game } from "../../core/types";
import { Piece, type Batch } from "./batch";
import type { Contact } from "./contacts";
import { orizabaDog, type Runner } from "./orizaba-dog";
import { contactShadows } from "./shadows";

const white = 0xfff1cf, ink = 0x251d24, honey = 0xf2aa56;

// Local +Z is the muzzle. Each piece starts at its joint, including the
// neck at the withers, so the ears can follow a deep sniff and still flick.
export function dogModels(models: Map<string, Piece>) {
  for (const floppy of [false, true]) {
    const id = floppy ? "pinto" : "canela",
      fur = floppy ? 0xb56739 : 0xdc8039,
      saddle = floppy ? 0x392e33 : 0xc35c25,
      trim = floppy ? 0x16bdb2 : 0xe02548;
    const trunk = () => new Piece()
      .pipe([[0, 0, -.21], [0, .01, -.04], [0, 0, .17]], .12, .153, 9, fur)
      .ball(0, 0, -.21, .127, 8, 5, fur, 0, 1.08)
      .ball(0, -.012, .17, .153, 8, 5, fur, 0, 1.13)
      .ball(0, -.038, .232, .119, 8, 5, white, 0, 1.23)
      .pipe([[0, .055, -.235], [0, .061, -.06], [0, .054, .133]], .102, .124, 8, saddle)
      .ball(0, .055, -.235, .102, 8, 4, saddle)
      .ball(0, .054, .133, .124, 8, 4, saddle);
    models.set(id, trunk());
    if (floppy) {
      // A red neckerchief with a cream hem, tied over one shoulder. Work
      // it into the runner's torso so it takes no extra instance or draw.
      const red = 0xff2032;
      models.set("pinto.panuelo", trunk()
        .pipe([[0,.017,.046],[0,.038,.16],[0,.067,.212]],.166,.18,12,red)
        .pipe([[0,.02,.06],[0,.024,.082]],.17,.173,12,white)
        .ball(.128,.161,.122,.069,7,4,red)
        .pipe([[.128,.16,.12],[.113,.194,.036],[.083,.175,-.115]],.052,.012,5,red)
        .pipe([[.142,.144,.127],[.184,.091,.062],[.188,.03,-.024]],.048,.01,5,red));
    }
    const head = new Piece()
      .pipe([[0, 0, 0], [0, .17, .17]], .125, .107, 9, fur)
      .pipe([[0, .067, .067], [0, .104, .104]], .134, .131, 10, trim)
      .ball(0, -.004, .181, .031, 7, 4, 0xffbf35)
      .ball(0, .183, .186, .15, 10, 7, fur)
      .ball(0, .217, .269, .063, 8, 4, white, 0, 1.39)
      .ball(0, .105, .329, .073, 8, 4, ink, 0, .57)
      .ball(0, .081, .371, .04, 8, 4, 0xf06578, 0, .79);
    for (const s of [-1, 1]) {
      head.ball(s * .075, .208, .305, .027, 7, 5, ink, 0, 1.14)
        .ball(s * .075 - .007, .22, .325, .008, 5, 3, 0xffffff)
        .ball(s * .081, .255, .283, .029, 6, 4, honey, 0, .48)
        .ball(s * .038, .146, .333, .073, 8, 5, white, 0, .81);
    }
    head.ball(0, .179, .397, .049, 8, 5, ink, 0, .8);
    models.set(id + ".head", head);
    models.set(id + ".ear", floppy
      ? new Piece().ball(0, -.064, .004, .07, 7, 5, 0x573127, 0, 1.67)
      : new Piece().pipe([[0, 0, 0], [0, .168, -.017]], .073, .006, 6, saddle)
        .pipe([[0, .012, .045], [0, .138, .01]], .034, .003, 5, 0xff9a87));
    models.set(id + ".tail", new Piece()
      .pipe([[0, 0, 0], [0, .041, -.128], [0, .147, -.226]], .048, .042, 7, saddle)
      .pipe([[0, .147, -.226], [0, .225, -.233], [0, .287, -.19]], .043, .003, 7, white));
    models.set(id + ".leg", new Piece()
      .lathe(0, 0, [[0, -1.14], [.039, -1], [.063, -.41], [.064, 0], [0, .23]], 7, fur));
  }
  models.set("sock", new Piece()
    .lathe(0, 0, [[.032, -1], [.031, -.54], [.041, 0], [0, .11]], 6, white));
  models.set("paw", new Piece()
    .lathe(0, .016, [[.052, 0], [.053, .033], [.035, .063], [0, .067]], 7, white));
}

const tau = 2 * Math.PI, slots = 5 + 4 * 3;
const smooth = (u: number) => u * u * (3 - 2 * u);
// Clear circuits beside the Parque México and Parque España arrivals.
// The baked-tile replay checks the full reach of the dog around each loop.
const parks = [
  { id: "canela", x: -148.9, z: 1633.5, radius: 2.35, start: 1.22, strides: 24, size: 1, tile: "-1,3" },
  { id: "pinto", x: -402, z: 1283, radius: 2, start: -1, strides: 24, size: .86, tile: "-1,2" },
];
type Park = typeof parks[number];

// A bone points down its local Y axis. Aim it between world-space joints;
// the lower leg ends at the paw even when the two feet straddle a slope.
function bone(batch: Batch, id: string, size: number, x: number, y: number, z: number,
  dx: number, dy: number, dz: number) {
  const run = Math.sqrt(dx * dx + dz * dz);
  batch.put(id, x, y, z, Math.atan2(dx, dz), size, Math.sqrt(run * run + dy * dy), size, -Math.atan2(run, -dy));
}

function legs(g: Game, batch: Batch, park: Park, stride: number, x: number, y: number, z: number, a: number) {
  const s = Math.sin(a), c = Math.cos(a), k = park.size;
  for (let fore = -1; fore <= 1; fore += 2) {
    for (let side = -1; side <= 1; side += 2) {
      const u = side * .091 * k, v = fore * .204 * k,
        hx = x + c * u + s * v, hz = z - s * u + c * v;
      // Diagonal pairs alternate. During stance use the position halfway
      // through that footprint, independent of the current body transform.
      const offset = side === fore ? 0 : .5, step = stride + offset,
        swing = Math.max(0, 2 * (step % 1) - 1),
        plant = Math.floor(step) + .25 - offset + smooth(swing),
        angle = park.start + plant * tau / park.strides,
        r = park.radius - u, reach = v + .024 * fore * k,
        fx = park.x - r * Math.cos(angle) + reach * Math.sin(angle),
        fz = park.z + r * Math.sin(angle) + reach * Math.cos(angle),
        lift = .087 * k * Math.sin(Math.PI * swing) ** 2,
        floor = g.collider.floor(fx, fz, .15),
        ankle = floor + lift + .046 * k,
        bend = -fore * (.047 * k + lift * .53),
        kx = hx + (fx - hx) * .45 + s * bend, kz = hz + (fz - hz) * .45 + c * bend,
        ky = (y + ankle) * .5;
      bone(batch, park.id + ".leg", k, hx, y, hz, kx - hx, ky - y, kz - hz);
      bone(batch, "sock", k, kx, ky, kz, fx - kx, ankle - ky, fz - kz);
      batch.put("paw", fx, floor + lift, fz, angle, k, k, k);
    }
  }
}

// The two circuits and the street runner share the same five upper body
// pieces. The runner can drop its chest between the front paws to play.
function body(batch: Batch, id: string, k: number, x: number, y: number, z: number, a: number,
  yaw: number, pitch: number, wag: number, clock: number, interest: number, bounce: number, tilt = 0, coat = id) {
  const s = Math.sin(a), c = Math.cos(a), rise = k * Math.sin(tilt);
  const hx = x + .195*k*s, hz = z + .195*k*c, hy = y - .195*rise;
  batch.put(coat, x, y, z, a, k, k, k, tilt);
  batch.put(id + ".head", hx, hy, hz, yaw, k, k, k, pitch);
  const earZ = (.267 * Math.sin(pitch) + .16 * Math.cos(pitch)) * k,
    earY = (.267 * Math.cos(pitch) - .16 * Math.sin(pitch)) * k;
  for (let side = -1; side <= 1; side += 2) {
    const earX = side * k * (id === "pinto" ? .132 : .092),
      flick = .15 * Math.sin(9 * clock + side) + .21 * interest;
    batch.put(id + ".ear", hx + earX * Math.cos(yaw) + earZ * Math.sin(yaw), hy + earY,
      hz - earX * Math.sin(yaw) + earZ * Math.cos(yaw), yaw, k, k, k, pitch + .13 * bounce,
      side * (id === "pinto" ? .27 + flick : -.38 + flick));
  }
  batch.put(id + ".tail", x - .291*k*s, y + .06*k + .291*rise, z - .291*k*c, a + wag, k, k, k, -.28 + .24*interest);
}

type Paw = { x: number; z: number; planted: boolean };
function runningDog(batch: Batch, dog: Runner, floor: number, paws: Paw[]) {
  const { x, z, a, phase, speed, time, alert, bow, spring } = dog;
  const k = 1.09, s = Math.sin(a), c = Math.cos(a);
  const gait = smooth(Math.min(1, Math.max(0, (speed-2.2)/3.2)));
  const weight = Math.min(1,speed), calm = dog.calm ? .3 : 1;
  const beat = Math.sin(phase*tau);
  const bounce = weight * calm * ((1-gait)*beat*beat + gait*(.64-.92*beat));
  const tilt = .36*bow + .13*gait*calm*Math.cos(phase*tau);
  const y = floor + spring + k*(.422 + .036*bounce - .095*bow - .028*dog.sniff);
  const wag = calm*(.23*Math.sin(7*time) + alert*.65*Math.sin(15*time));
  body(batch,"pinto",k,x,y,z,a,a+dog.look,.05-.19*alert+.36*bow+.06*bounce+1.04*dog.sniff,
    wag,time,alert,bounce,tilt,"pinto.panuelo");
  // Change from diagonal pairs to staggered hind and front pairs. The
  // loaded part of each stride shortens as it lengthens, so the paw
  // moves backward by the distance the body actually covered.
  const stance = .5 - .33*gait, stride = dog.stride;
  let index = 0;
  for (let fore = -1; fore <= 1; fore += 2) {
    for (let side = -1; side <= 1; side += 2) {
      const offset = side === fore ? 0 : .5;
      const gallop = fore < 0 ? (side < 0 ? 0 : .11) : (side < 0 ? .55 : .44);
      const at = (phase + 1 - offset - gait*(gallop-offset)) % 1;
      const swing = Math.max(0,(at-stance)/(1-stance));
      const reach = stride*weight*(at < stance ? stance*.5-at : stance*(smooth(swing)-.5));
      const u = side*.091*k, v = fore*.204*k;
      const hx = x+c*u+s*v, hz = z-s*u+c*v, hy = y-v*Math.sin(tilt);
      let fx = hx + s*reach, fz = hz + c*reach;
      const lift = weight*(.09+.07*gait)*Math.sin(Math.PI*swing)**2 + .29*spring;
      // Keep the original footprint when the shoulders pivot round a
      // planter during stance. Release it if the next step is out of reach.
      const paw = paws[index++];
      if (paw.planted && !lift && (paw.x-hx)**2+(paw.z-hz)**2<.33**2) {
        fx = paw.x;
        fz = paw.z;
      }
      paw.x = fx;
      paw.z = fz;
      paw.planted = !lift;
      const sole = floor + spring + lift, ankle = sole + .046*k;
      const bend = -fore*(.042*k + .54*lift + .076*bow);
      const kx = hx + .45*(fx-hx)+s*bend, kz = hz + .45*(fz-hz)+c*bend, ky = (hy+ankle)*.5;
      bone(batch,"pinto.leg",k,hx,hy,hz,kx-hx,ky-hy,kz-hz);
      bone(batch,"sock",k,kx,ky,kz,fx-kx,ankle-ky,fz-kz);
      batch.put("paw",fx,sole,fz,a,k,k,k);
    }
  }
}

export function parkDogs(g: Game, batch: Batch) {
  let home: Park | undefined, shadow: ReturnType<typeof contactShadows> | undefined;
  const runner = orizabaDog(g);
  const paws = Array.from({length:4},()=>({x:0,z:0,planted:false}));
  let clock = 0, phase = 0, look = 0, interest = 0, wait = false;
  let bodyX = 0, bodyZ = 0, forwardX = 0, forwardZ = 0, indexedX = Infinity, indexedZ = Infinity;
  function clearPark() {
    home = undefined;
    clock = phase = look = interest = 0;
    wait = false;
    shadow?.begin();
  }
  function clear() {
    clearPark();
    runner.clear();
    for (const paw of paws) paw.planted = false;
  }
  g.on("teleport", clear);

  function shade(x: number, floor: number, z: number, a: number, k: number) {
    if (!shadow) {
      shadow = contactShadows();
      shadow.mesh.name = "Calle · huellas";
      g.scene.add(shadow.mesh);
    }
    shadow.put(x, floor, z, a, .67*k, 1.3*k);
  }

  function draw(dt: number) {
    const p = g.focus;
    let park: Park | undefined;
    for (let i = 0; i < parks.length; i++) {
      const q = parks[i];
      if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 29 ** 2) park = q;
    }
    if (!park || !g.chunks.list.has(park.tile) || batch.count + slots > batch.mesh.maxInstanceCount) {
      if (home) clearPark();
      else shadow?.begin();
      const dog = runner.update(dt);
      if (!dog || batch.count + slots > batch.mesh.maxInstanceCount) return;
      const floor = g.collider.floor(dog.x,dog.z,.15);
      if (floor < .1 || floor > .24) return;
      runningDog(batch,dog,floor,paws);
      shade(dog.x,floor,dog.z,dog.a,1.09-.52*dog.spring);
      return;
    }
    if (park !== home) {
      clear();
      home = park;
    }
    shadow?.begin();
    const { id, size: k, strides } = park;
    // Stop twice per circuit, once to sniff, once to listen. Complete
    // the current half step before yielding to an approaching walker.
    const half = strides / 2, span = half + 6,
      rate = g.time === "noche" ? 1.18 : g.time === "atardecer" ? 1.58 : 1.84;
    clock += dt;
    phase = Math.min(phase + rate * dt, wait ? Math.ceil(phase * 2) / 2 : Infinity) % (2 * span);
    const local = phase % span, rest = Math.max(0, local - half),
      stride = (phase >= span ? half : 0) + Math.min(half, local),
      a = park.start + stride * tau / strides, s = Math.sin(a), c = Math.cos(a),
      x = park.x - park.radius * c, z = park.z + park.radius * s,
      floor = g.collider.floor(x, z, .15);
    if (floor < .1 || floor > .24 || g.arrivals?.reserved(x, z, .7) || g.arrivals?.overlaps(x, z, .7)) return;

    let dx = p.x - x, dz = p.z - z, distance = dx * dx + dz * dz;
    const walkers = g.walkers;
    if (walkers) for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (!w.on) continue;
      const u = w.x - x, v = w.z - z, d = u * u + v * v;
      if (d < distance) {
        distance = d;
        dx = u;
        dz = v;
      }
    }
    const ahead = dx * s + dz * c, side = dx * c - dz * s;
    wait = distance < 1.65 ** 2 && ahead > .15 && Math.abs(side) < .95;
    const alert = distance < 3.4 ** 2 ? 1 : 0;
    interest += (alert - interest) * Math.min(1, dt * 5);
    look += (alert * Math.max(-.91, Math.min(.91, Math.atan2(side, ahead))) - look) * Math.min(1, dt * 7);
    const sniff = phase < span ? smooth(Math.min(1, rest, 6 - rest)) * (1 - interest) : 0,
      bounce = Math.sin(stride * tau) ** 2,
      y = floor + k * (.422 + .019 * bounce + .006 * Math.sin(clock * 3.1) - .036 * sniff),
      yaw = a + look + .14 * ((1 - sniff) * Math.sin(clock * 2) + sniff * Math.sin(clock * 5)),
      pitch = .03 + .05 * bounce - .22 * interest + sniff * (1.16 + .036 * Math.sin(clock * 14)),
      wag = .27 * Math.sin(7.5 * clock) + interest * .61 * Math.sin(15 * clock);
    body(batch,id,k,x,y,z,a,yaw,pitch,wag,clock,interest,bounce);
    legs(g, batch, park, stride, x, y, z, a);
    shade(x,floor,z,a,k);
    bodyX = x;
    bodyZ = z;
    forwardX = s * k;
    forwardZ = c * k;
  }
  return {
    draw, clear,
    contacts(add: Contact) {
      if (!home || !shadow?.mesh.visible) return;
      add(bodyX + .24 * forwardX, bodyZ + .24 * forwardZ, .24 * home.size);
      add(bodyX - .2 * forwardX, bodyZ - .2 * forwardZ, .22 * home.size);
    },
    // The player gets exact contacts each frame. Refresh the pedestrian
    // obstacle index only after a paw length of travel or on disappearance.
    moved() {
      // The Orizaba runner yields to the people it meets. It never puts
      // a moving obstacle in the path of the player or rebuilds the
      // pedestrian layout at sprint speed.
      if (!home || !shadow?.mesh.visible) {
        if (indexedX === Infinity) return false;
        indexedX = Infinity;
      } else {
        if ((bodyX - indexedX) ** 2 + (bodyZ - indexedZ) ** 2 < .15 ** 2) return false;
        indexedX = bodyX;
        indexedZ = bodyZ;
      }
      return true;
    },
  };
}
