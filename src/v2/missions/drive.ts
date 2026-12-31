import type { Game, TimeOfDay } from "../../core/types";
import type { TurnHint } from "../../core/navigation";
import { drive } from "../../drive/driving";
import type { Car } from "../../drive/fleet";
import { course } from "./course";
import { createExposures } from "./exposure";
import { createLuz } from "./luz";
import { chatter, detour, sprint } from "./rides";
import type { Line, Story } from "./stories";

export type RideSave = { tip?: number; bestTip?: number; bestTime?: number };
const gap = (g: Game, p: { x: number; z: number }) => Math.hypot(p.x - g.focus.x, p.z - g.focus.z);
const clock = (t: number) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
const say = (es: string, en: string) => ({ es, en });
const smooth = say("¡Así mero! Hasta me quedó derechito el delineador.", "Perfect! Even my eyeliner came out straight.");
const bumps = [
  say("¡Ay! La boca va aquí, no en la oreja.", "Oops! My lips are here, not on my ear."),
  say("¿Me presta el espejo? Ya traigo dos cejas de este lado.", "May I borrow the mirror? I’ve got two eyebrows on this side."),
  say("¡Mi ramo! A ver si no llego con puro tallo.", "My bouquet! I hope I get there with more than stems."),
];
const rush = say("¡Con calma! La novia soy yo. Sin mí no empiezan.", "Easy! I’m the bride. They won’t start without me.");
const scrape = say("Ese rayón no sale con jabón. ¡Dos segundos de castigo!", "Soap won’t fix that scratch. Two-second penalty!");
const pass = say("¡Por un pelito! Te quito dos segundos.", "By a whisker! Two seconds off your time.");
const overtaken = say("¡Ya te vi! ¿Me guardas lugar en la foto?", "There you go! Save me a spot in the photo?");
const overtaking = say("¡Con permiso! Voy por mi mejor ángulo.", "Coming through! This is my good side.");
const behind = say("¡Gané! Tú enjabonas, yo enjuago. ¿Sale?", "I won! You soap them up, I’ll rinse. Deal?");
const wager = say("Tú eliges. Tacuba es más corta. Por Belisario te quito 30 s.", "Your call. Tacuba is shorter. Belisario knocks 30 s off your time.");
const rightShot = say("¡Foto a la derecha! A 70 km/h te quito 2 s.", "Camera on the right! Hit 70 to cut 2 s.");
const leftShot = say("¡Ahora a la izquierda! A 70 km/h, otros 2 s.", "Now on the left! Hit 70 to cut 2 s.");
const snapped = say("¡Ésa va para Nico!", "That one’s for Nico!");
const inFrame = say("¡La cámara está en MI coche! Ya te tengo en la mira.", "The camera’s in MY car! I’ve got you in the shot.");
const distant = say("¡La cámara está en MI coche! ¿Cómo le hago con tanto zoom?", "The camera’s in MY car! How far does this thing zoom?");
const waiting = say("Ya llegué. Voy llenando la cubeta.", "I’m here. I’ll fill the bucket.");
const byANose = say("¡Me ganaste por una defensa! Pásame la esponja.", "You beat me by a bumper! Pass me the sponge.");
const nearly = say("¡Te gané por una defensa! Te presto la esponja.", "I beat you by a bumper! Here’s the sponge.");
const plate = say("¡Nomás salió tu placa! Bueno, ¿dónde dejé la cubeta?", "All I got was your plate! Now where did I put that bucket?");

// Count a pass only once the rear bumper has cleared a moving motor
// vehicle. Discs for the same car are contiguous. Never score pedestrians,
// two-wheelers, parked vehicles, head-on encounters or a collision.
function passes(g: Game) {
  let candidate: Car | undefined;
  const counted = new WeakSet<Car>();
  return (enabled: boolean) => {
    if (!enabled || g.speed < 10) { candidate = undefined; return false; }
    const s = Math.sin(g.heading), c = Math.cos(g.heading);
    let last: Car | undefined, next: Car | undefined;
    for (const disc of g.collider.dynamic) {
      const car = disc.owner as Car | null;
      if (!car || last === car) continue;
      last = car;
      if (car.state !== "ai" || car.ghost || car.kind.width < 1.4 || car.speed < 1 ||
          counted.has(car) || Math.cos(car.heading - g.heading) < .85) continue;
      const dx = car.x - g.focus.x, dz = car.z - g.focus.z;
      const along = dx * s + dz * c;
      const clearance = Math.abs(dx * c - dz * s) - car.kind.width / 2 - .77;
      if (car === candidate) {
        if (clearance < .12 || clearance > 3 || along > 3) continue;
        if (along < -car.kind.length / 2 - 2.5) {
          counted.add(car);
          candidate = undefined;
          return true;
        }
        next = car;
      } else if (!next && along >= 0 && along <= 2.5 && clearance > .2 && clearance < 1.9 &&
          g.speed > car.speed + 2) next = car;
    }
    candidate = next;
    return false;
  };
}

export function createRide(g: Game, story: Story, records: RideSave, blocked: () => boolean) {
  const race = story === sprint, vehicle = race ? "vocho_clasico" : "taxi_rosa";
  let checkPass: ReturnType<typeof passes> | undefined;
  let previous: TimeOfDay | undefined;
  let braking = 0, tip = 45, age = 0, stopped = 0, rough = 0, safe = 0, priorSpeed = 0;
  let time = 0, bonus = 0, headStart = 0, penalty = 0, warning = false, alternate = false;
  let reaction: Line | undefined, reactionTime = 0, badge = "", photoCredit = false, bumpsHeard = 0;
  let luz: ReturnType<typeof createLuz>;
  let photos: ReturnType<typeof createExposures> | undefined;
  let ending = story.ending;
  let ahead = false, nextRemark = 0, passUntil = 0, beatLuz = false;
  const net = () => Math.max(0, time + penalty - bonus - headStart);
  function react(line: Line, mark = "") {
    // Keep the result visible on the clock even if the speaker is
    // giving directions. Don't interrupt the reveal on the last leg.
    if (time >= nextRemark) {
      reaction = line;
      nextRemark = time + 10;
    } else reaction = undefined;
    reactionTime = 3.6;
    badge = mark;
    photoCredit = line === snapped;
  }
  function restore() {
    photos?.dispose();
    photos = undefined;
    luz?.dispose();
    luz = undefined;
    if (previous && g.time === "noche" && previous !== g.time) {
      g.time = previous;
      g.emit("time", previous);
    }
    previous = undefined;
  }
  function seat() {
    if (race && !previous) {
      previous = g.time;
      if (g.time !== "noche") { g.time = "noche"; g.emit("time", g.time); }
    }
    if (g.vehicle !== vehicle) g.emit("vehicle", vehicle);
    if (race) {
      // The nearest lane to the Zócalo lies directly behind the orange
      // Vocho. Start side by side even when arriving in another vehicle.
      const grid = { x:0, z:0, heading:0 };
      course(false).at(0,1.5,grid);
      g.gridVocho?.(grid);
      luz = createLuz(g, blocked);
      if (luz) photos = createExposures(g);
    }
  }
  function start(step: number) {
    if (step === 0) {
      if (race) checkPass = passes(g);
      time = bonus = penalty = headStart = nextRemark = bumpsHeard = 0;
      warning = alternate = ahead = beatLuz = false;
      passUntil = 0;
      ending = story.ending;
    }
    if (!race) {
      tip = step ? records.tip ?? 45 : 45;
      records.tip = tip;
      safe = 0;
    }
    stopped = age = rough = braking = reactionTime = 0;
    priorSpeed = g.speed;
    checkPass?.(false);
    photos?.start(step);
    if (race && step === 4) g.playCue?.("tension");
  }
  function crash(force: number) {
    checkPass?.(false);
    // No penalty for the host settling the car onto a fresh grid.
    if (force < .14 || rough > 0 || (race && time === 0)) return;
    rough = 2;
    safe = 0;
    if (race) {
      penalty += 2;
      react(scrape, "+2 s");
    } else {
      tip = Math.max(0, tip - Math.ceil(force * 10));
      react(bumps[bumpsHeard++ % bumps.length]);
    }
  }
  const stop = (step: number) => alternate && !step ? detour : story.stops[step];
  function update(dt: number, step: number) {
    if (race && g.time !== "noche") return "day";
    if (g.mode !== "drive" || g.vehicle !== vehicle) return "car";
    if (race && !time) {
      if (!luz) return "car";
      // The intro may end while the driver is reading the wager. Neither
      // the clock nor the rival moves on a route choice or a camera tap.
      // A buffered gas tap can be up before the next displayed frame.
      const input = drive.peakThrottle || drive.reversing || g.input.gas || g.input.brake || Math.abs(g.input.y) > .05;
      if (!input || g.speed < .05) return;
      luz.launch();
      g.playCue?.("chase");
    }
    const d = gap(g, stop(step));
    age += dt;
    rough -= dt;
    reactionTime -= dt;
    time += dt;
    if (race) {
      if (!luz) return "car";
      if (!luz.finished && (ahead ? luz.lead < -3 : luz.lead > 3)) {
        ahead = !ahead;
        passUntil = time + 2.6;
        if (step === 4 && age < 6.5) {
          g.playNpcHorn?.(gap(g, luz.car), ahead ? 1.1 : .95, luz.car.x, luz.car.z);
        }
      }
      const photo = photos?.update(dt, rough <= 0 && bonus < 16);
      if (photo) bonus += 2;
      // Keep one two-second slot for each upcoming photo. Otherwise a
      // busy first kilometre makes both frames vanish on the approach.
      // Missing a photo releases its slot to later overtakes.
      const slots = photos?.remaining ?? 0;
      const passed = checkPass?.(rough <= 0 && bonus < 16 - 2*slots);
      if (passed) bonus += 2;
      if (photo || passed) {
        react(photo ? snapped : pass, photo && passed ? "−4 s" : "−2 s");
      }
      if (!warning && net() >= 288) { warning = true; g.playCue?.("tension"); }
      if (net() >= 300) return "timeout";
      if (d <= 26) {
        if (step === 0 && alternate) headStart = 30;
        return "next";
      }
    } else {
      braking = priorSpeed > 15 && (priorSpeed - g.speed) / dt > 11 ? braking + dt : 0;
      priorSpeed = g.speed;
      if (rough <= 0 && (g.speed > 29 || braking > .65 || g.input.handbrake && g.speed > 8)) {
        tip = Math.max(0, tip - 4);
        safe = 0;
        rough = 4;
        react(rush);
      }
      if (rough <= 0 && g.speed > 5 && g.speed <= 25) safe += dt;
      if (safe >= 12) {
        safe = 0;
        tip = Math.min(100, tip + 4);
        if (step === 0 && age < 20) react(smooth);
      }
      stopped = d <= 24 && g.speed < 1.7 ? stopped + dt : 0;
      if (stopped >= .45) {
        records.tip = tip = Math.min(100, tip + (rough <= 0 ? 5 : 1));
        return "next";
      }
    }
  }
  function display(step: number, arrow: string, turn?: TurnHint | null) {
    const en = g.lang === "en", target = stop(step), d = Math.round(gap(g, target));
    const lane = chatter[race ? "night" : "taxi"];
    let line = age < 6.5 ? target.line : age > 9 && age < 15 ? lane[step] : undefined;
    if (race && !time) line = alternate ? detour.line : wager;
    if (luz && step === 4 && age < 6.5 && luz.lead > 3) line = luz.lead > 55 ? distant : inFrame;
    if (luz?.finished && step === 4 && line) line = waiting;
    if (age >= 6.5 && reactionTime > 0 && reaction) line = reaction;
    if (time < passUntil && (step !== 4 || age >= 6.5)) line = ahead ? overtaken : overtaking;
    if (photos?.approaching) line = step === 1 ? rightShot : leftShot;
    const delta = Math.round(luz?.lead ?? 0);
    const order = luz?.finished ? (en ? "Luz finished" : "Luz llegó") : Math.abs(delta) < 2 ?
      (en ? "Level" : "Parejos") : (delta > 0 ? (en ? "You" : "Tú") : "Luz") + " + " + Math.abs(delta) + " m";
    const result = race ? order :
      tip >= 65 ? (en ? "Thrilled" : "Feliz") : tip >= 35 ? (en ? "Relaxed" : "Tranquila") : (en ? "Nervous" : "Nerviosa");
    const top = race ? clock(net()) + " / 5:00" : (en ? "Tip $" : "Propina $") + tip;
    const detail = race ? (step === 4 ? (en ? "Finish" : "Meta") : (step + 1) + "/5") :
      d <= 24 ? (en ? "Stop here" : "Detente aquí") : (en ? "Stop in the ring" : "Frena en el círculo");
    const ready = race && !time;
    const change = photoCredit ? (en ? "Photo " : "Foto ") + badge : badge;
    // Once the router has a path, match the turn on the radar. Point at
    // the actual ring again on the final approach, including off-road stops.
    let cue = arrow + " " + d + " m";
    if (turn && d > 40) {
      const dir = turn.direction, distance = Math.max(0, Math.round(turn.distanceM));
      const symbol = dir === "left" ? "←" : dir === "right" ? "→" : "↑";
      if (dir === "u-turn") cue = en ? "Turn back" : "Da vuelta en U";
      else cue = symbol + " " + (distance < 8 && dir !== "straight" ? (en ? "Now" : "Aquí") : distance + " m");
    }
    return { top, result: ready ? "" : result, main: target.name,
      detail: ready ? (en ? "Gas to start" : "Acelera para salir") : cue + " · " +
        (race && reactionTime > 0 ? change : detail),
      action: race && !step && !luz?.locked ? (en ? "Via " : "Por ") + (alternate ? "Tacuba" : "Belisario") : "",
      urgent: race ? net() >= 288 : tip < 35, line: line?.[g.lang] ?? "" };
  }
  function finish() {
    if (race) {
      photos?.dispose();
      photos = undefined;
      beatLuz = !!luz && !luz.won;
      const metres = Math.abs(luz?.lead ?? Infinity);
      ending = metres < 4.05 ? (beatLuz ? byANose : nearly) :
        !beatLuz ? behind : metres > 55 ? plate : story.ending;
      records.bestTime = Math.min(records.bestTime ?? Infinity, net());
    }
    else records.bestTip = Math.max(records.bestTip ?? 0, tip);
  }
  function score() {
    const en = g.lang === "en";
    if (!race) return (en ? "Tip $" : "Propina $") + tip + " · " + (en ? "Best $" : "Récord $") + records.bestTip;
    const medal = !beatLuz ? (en ? "Bronze" : "Bronce") : net() < 195 ? (en ? "Gold" : "Oro") : (en ? "Silver" : "Plata");
    const precise = (seconds: number) => {
      const tenths = Math.floor((seconds + .0001) * 10);
      return clock(tenths / 10) + "." + tenths % 10;
    };
    return medal + " " + precise(net()) + " · " + (en ? "Best " : "Récord ") + precise(records.bestTime!);
  }
  return { race, seat, start, stop, crash, update, display, finish, score, restore,
    suspend() { photos?.suspend(); },
    get rival() { return luz?.car; },
    toggle() {
      if (!luz || luz.locked) return false;
      alternate = !alternate;
      luz.choose(alternate);
      age = 0;
      return true;
    },
    ending: () => ending[g.lang],
  };
}
