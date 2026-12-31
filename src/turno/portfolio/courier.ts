import { Vector3 } from "three";
import type { Navigator } from "../../core/navigation";
import type { Game, Place } from "../../core/types";
import { drive } from "../../drive/driving";
import type { Car } from "../../drive/fleet";
import { lanePose } from "../../drive/place";
import { createGuidance } from "../guidance";
import { createShiftSound } from "../sound";
import { createAtole } from "./atole";
import { createPetalo } from "./balloon";
import type { PortfolioHost } from "./bridge";
import { line, type Line } from "./copy";
import { errands, onTheWay, taxi } from "./deliveries";
import { createEnvelope } from "./envelope";
import { createRoadGuide } from "./guide";
import { locations } from "./locations";
import { createParcelHud, type ParcelAction, type RideView } from "./parcel-hud";
import { createPerformer } from "./performer";
import { earn, walletTemporary, type RideId } from "./wallet";
import { reducedMotion } from "../../core/camera/boom";

// Bucareli is four lanes, southbound. Nico waits at the right curb some
// 62 metres after the last corner, leaving the through lane free.
const nico = { x:1605.59, z:-243.75, heading:-.377 };
const lola = { x:-46.9, z:39.15, heading:2.38 };
const entrance = { x:889.52, z:1219.4, heading:-2.914 };
const starts = {
  atole: { x:922.48,z:1326.85,heading:-2.92 },
  film: { x:2772.09,z:-804.98,heading:1.414 },
};
const pickup = { ...locations.lola, x:-39, z:31 };
const assistKey = "cdmx-fotoroma-steering";
// Allow a careful rider time to pull in, collect the extra negative and
// wait behind slow traffic on the four-kilometre trip back to Orizaba.
const nextBatch = 360;

/** A job uses a real street destination. Replanning, passing the cab or
 * missing the lab deadline can never lock the player out of the next photo. */
export function createCourier(g: Game, nav: Navigator, host: PortfolioHost, id: "lola" | "studio",
  open: () => void, end: (next?: boolean) => void) {
  const film = id === "studio", ride: RideId = film ? "film" : "atole";
  const job = errands[film ? "negative" : "atole"];
  const source = locations[film ? "tere" : "vera"], start = starts[ride];
  const goal = film ? locations.studio : pickup, mark = film ? entrance : lola;
  const old = nav.snapshot.destination, before = g.lock, previous = g.bikeGuide;
  const road = createRoadGuide(g.graph), paint = createGuidance(g), sound = createShiftSound(g,true);
  const cup = film ? undefined : createAtole(g), letter = film ? createEnvelope(g) : undefined;
  const hud = createParcelHud(g,nav,ride,(cup ?? letter!).element,act);
  const view: RideView = { loading:true, underway:false, near:false, slow:true, stuck:false, guided:false,
    clock:nextBatch, distance:Infinity, seen:false, collected:false, from:job.sender };
  try { view.guided = localStorage.getItem(assistKey) === "1"; } catch { /* local preference */ }
  let cab: Car | undefined, actor: ReturnType<typeof createPerformer> | undefined;
  let petal: ReturnType<typeof createPetalo> | undefined;
  let elapsed = 0, waiting = 0, noteTime = 0, still = 0, age = 0, stall = 0, cooldown = 0;
  let passed = false, parked = false, first = false, last = false, late = false, disposed = false;
  const balloon = new Vector3();
  const dist = (p: {x:number; z:number}) => Math.hypot(g.focus.x-p.x,g.focus.z-p.z);
  const lock: NonNullable<Game["lock"]> = (event, detail) => {
    if (before?.(event,detail)) return true;
    if (event === "teleport") {
      const dest = (detail as Place)?.id;
      return dest !== "city-limit" && (dest !== source.id || !view.loading);
    }
    if (event === "photo" && detail !== false) { g.photo = false; return true; }
    return event === "action" || event === "vehicle";
  };
  function message(note: Line, from = job.sender, seconds = 6.5) {
    view.note = note; view.from = from; noteTime = seconds;
    sound.message();
  }
  function route() {
    nav.setDestination({...goal, name:job.goal[g.lang]});
  }
  function fail() {
    end();
    host.notify(g.lang === "es" ? "No llegó la moto. Reintenta en Foto Roma." : "No scooter available. Retry in Foto Roma.");
  }
  function depart() {
    if (disposed || !view.loading) return;
    host.clear(); host.cancelGlide();
    if (!g.mountMoto?.(start)) return fail();
    view.loading = false;
    nav.update(g.focus.x,g.focus.z,g.heading,0);
    route();
    hud.render(view);
  }
  function begin() {
    g.lock = lock;
    host.clear(); nav.clearRoute();
    hud.render(view);
    if (dist(source) <= 20) depart();
    else g.emit("teleport",source);
  }
  function toggleGuide() {
    view.guided = !view.guided;
    try { localStorage.setItem(assistKey,view.guided ? "1" : "0"); } catch { /* keep for this trip */ }
    if (!view.guided) g.bikeGuide = undefined;
    hud.render(view);
  }
  function finish() {
    if (!view.near || !view.slow || !view.underway || view.result || dist(goal) > 18 || Math.abs(g.speed) > 1.45) return;
    const perfect = film ? view.collected && view.clock > 0 : !!cup?.intact();
    const receipt = earn(ride,perfect);
    if (!receipt) return fail();
    view.added = receipt.added;
    view.temporary = walletTemporary();
    view.result = perfect ? job.perfect : view.collected ? taxi.late : job.rough;
    g.bikeGuide = undefined;
    host.clear(); g.releasePointer?.();
    sound.message(); paint.hide(); nav.clearRoute();
    hud.render(view);
  }
  function recover() {
    if (cooldown > 0 || view.loading || Math.abs(g.speed) > 4.2) return;
    const {route:plan, segment} = nav.snapshot;
    const a = plan?.points[segment], b = plan?.points[segment+1];
    const heading = a && b ? Math.atan2(b.x-a.x,b.z-a.z) : g.heading;
    const spot = lanePose(g,g.focus.x,g.focus.z,36,heading,host.fleet?.kinds.moto?.discs);
    if (spot && g.mountMoto?.(spot)) {
      host.clear(); stall = 0; cooldown = 2;
      g.bikeGuide = undefined;
      view.stuck = false;
      // Ignore the velocity discontinuity without refilling the cup.
      cup?.update(.26);
      nav.update(spot.x,spot.z,spot.heading,0);
      route();
    }
  }
  function act(key: ParcelAction) {
    if (disposed || g.paused) return;
    if (key === "leave") return end();
    if (key === "options") return open();
    if (view.result) {
      if (key === "next") end(true);
    } else if (key === "guide") toggleGuide();
    else if (key === "reset") recover();
    else if (key === "handoff") finish();
  }
  function cabStop(dt: number) {
    const d = dist(nico);
    if (d < 150 && !cab && !view.collected) {
      const car = host.fleet?.add("taxi_rosa","parked");
      if (car) {
        cab = car;
        car.x = nico.x; car.z = nico.z; car.heading = nico.heading;
        car.y = g.collider.floor(car.x,car.z,.1);
        car.tag = "foto-roma";
      }
    }
    if (cab && d > (view.collected ? 75 : 165)) { host.fleet?.remove(cab); cab = undefined; }
    if (view.collected) return;
    const ahead = (g.focus.x-nico.x)*Math.sin(nico.heading)+(g.focus.z-nico.z)*Math.cos(nico.heading);
    if (!view.seen && d < 145) {
      view.seen = true;
      message(taxi.incoming);
    }
    view.pickup = d <= 145 && (ahead < 16 || d < 18) ? d : undefined;
    if (d < 73 && !parked) { parked = true; message(taxi.collection,"Nico",8); }
    if (d < 15 && Math.abs(g.speed) < 1.8) {
      still += dt;
      if (still > .24) {
        view.collected = true;
        view.pickup = undefined;
        letter?.collect();
        message(taxi.collected,"Nico",7);
      }
    } else still = 0;
    if (view.seen && !passed && ahead > 22 && !view.collected) {
      passed = true;
      message(taxi.missed);
    }
  }
  function updateLola() {
    if (film || view.distance > 115) {
      actor?.dispose(); petal?.dispose(); actor = petal = undefined;
      return;
    }
    actor ??= createPerformer(g,"lola");
    petal ??= createPetalo(g,host.prepareProp);
    const t = reducedMotion() ? 0 : age, y = g.collider.floor(lola.x,lola.z,.3);
    actor.update(lola.x,y,lola.z,lola.heading,t,.65);
    balloon.set(lola.x-.95+.14*Math.sin(t),y+2.8+.13*Math.sin(t*1.7),lola.z-.35);
    petal.update(actor.hand,balloon,g.camera.position,t);
  }
  function update(dt: number) {
    if (view.loading) {
      if ((waiting+=dt)>18) fail();
      return;
    }
    sound.update(dt);
    age += dt;
    if (view.result) {
      updateLola();
      hud.render(view);
      return;
    }
    cup?.update(dt);
    const speed = Math.abs(g.speed);
    // A short tap can end between frames. Count reversing only once the
    // wheels turn backwards, so holding the brake cannot start the clock.
    if (!view.underway && speed > .05 &&
        (drive.reversing || drive.peakThrottle > .05 || g.input.gas > .05 || g.input.y > .05)) {
      view.underway = true;
      view.note = job.bonus;
      noteTime = 5;
    }
    if (view.underway) {
      elapsed += dt;
      if (film) view.clock = Math.max(0,nextBatch-elapsed);
    }
    if ((noteTime -= dt) <= 0) view.note = undefined;
    view.distance = dist(goal);
    view.near = view.distance <= (film ? 17 : 16);
    view.slow = speed < 1.4;
    cooldown = Math.max(0,cooldown-dt);
    stall = speed < 1.2 && view.underway && !view.near ? stall+dt : 0;
    view.stuck = stall >= (view.guided && !g.bikeGuide?.speed ? 13 : 3) && !cooldown;
    if (film && view.underway) cabStop(dt);
    updateLola();
    if (!first && elapsed > 15 && dist(start) > 210) {
      first = true;
      message(film ? host.completed().has("taxi") ? onTheWay.taxi : onTheWay.bow : onTheWay.cups);
    }
    if (!last && elapsed > 50 && view.distance < (film ? 1250 : 790) && !view.note) {
      last = true;
      message(film ? onTheWay.camera : onTheWay.swap,film ? "Tere Luna" : "Lola Ríos");
    }
    if (!late && !view.clock && !view.note) { late = true; message(onTheWay.scanned); }
    const gps = nav.snapshot;
    if (!view.near && gps.destination?.id !== goal.id) route();
    g.bikeGuide = view.guided && !view.near ? road.update(gps,g.focus.x,g.focus.z,g.heading,g.speed,g.input.x,host.fleet?.cars) : undefined;
    if (g.bikeGuide && view.pickup !== undefined) g.bikeGuide.speed = Math.min(g.bikeGuide.speed,
      Math.max(5.5,Math.sqrt(Math.max(0,view.pickup-8)*7)));
    paint.update(gps.progressM,gps.nextTurn?.distanceM ?? Infinity,!!gps.route && !view.near,
      view.pickup !== undefined ? nico : mark, gps.route ?? undefined);
    hud.render(view);
  }
  hud.render(view);
  return {
    begin, update, toggleGuide,
    arrived(place: Place) { if (place?.id === source.id) depart(); },
    bump(force: number) { if (view.underway && !view.result && !cooldown) cup?.bump(force); },
    options: () => ({ id, ride, framing:false, guided:view.guided, delivered:!!view.result }),
    key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.code === "Escape" || e.code === "KeyM" ||
        e.code === "KeyQ" && /^[wasd]$/i.test(e.key) && !view.result) return;
      if (e.code === "Tab") { if (!g.paused) e.stopImmediatePropagation(); return; }
      if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
      if (!["KeyB","KeyR","KeyZ","KeyE","KeyQ","KeyP","KeyG","KeyC","KeyT","KeyL","KeyN"].includes(e.code) &&
          !(view.result && ["KeyV","KeyW","KeyS","KeyA","KeyD","Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.repeat || g.paused) return;
      if (e.code === "KeyE") act(view.result ? "next" : "handoff");
      if (e.code === "KeyQ") act("leave");
      if (e.code === "KeyB") act("options");
      if (e.code === "KeyR") act("guide");
      if (e.code === "KeyZ") act("reset");
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (g.lock === lock) g.lock = before;
      g.bikeGuide = previous;
      if (cab) host.fleet?.remove(cab);
      actor?.dispose(); petal?.dispose();
      host.clear(); cup?.dispose(); letter?.dispose(); hud.dispose(); paint.dispose(); sound.dispose();
      if (old) nav.setDestination(old); else nav.clearRoute();
    },
  };
}
