import type { Mesh } from "three";
import type { Game, Place } from "../core/types";
import type { Destination, Navigator } from "../core/navigation";
import type { Pose } from "../drive/place";
import { drive } from "../drive/driving";
import { sprint } from "../v2/missions/rides";
import type { Story } from "../v2/missions/stories";
import { createCustomer } from "./customer";
import { brakeIn, CRUISE, createCourse, sample, totalMetres, TURN_TAP } from "./course";
import { createGuidance } from "./guidance";
import { capture, shiftCamera } from "./camera";
import { createShiftHud, type ShiftAction, type ShiftView } from "./hud";
import { courierStandAt, luzStandAt, CASA_LAMM, DROP_OFF, FOTO_ROMA, MOTO_START, TURN_POINTS } from "./route";
import { checkpoint, pay, readShift, savePhoto } from "./save";
import { createShiftPause } from "./pause";
import { createShiftSound } from "./sound";
import { sweepFee } from "./portfolio/wallet";
import { approachSpeed, createEncounter, type Encounter } from "./vocho";

interface Host {
  busy(): boolean;
  prepare(place: Place, ready: () => void, fail: () => void): void;
  closeModal(): void;
  clear(): void;
  cancelGlide(): void;
  prepareProp?(mesh: Mesh): void;
  completed?(): ReadonlySet<string>;
  portfolio?(entry?: "barrido"): void;
  onFreeRoam?(): void;
  notify(message: string): void;
}

const TIP_TIME = 105;
const distance = (a: {x: number; z: number}, b: {x: number; z: number}) => Math.hypot(a.x-b.x, a.z-b.z);
function stopAt(leg: number, metres: number): Pose {
  if (!leg && metres < 47) return MOTO_START;
  const p = { ...MOTO_START };
  // Rejoin on a straight, at least 32 m before a junction. Never set a
  // player back down at the apex or on top of a stopped delivery car.
  const after = leg ? TURN_POINTS[leg-1].distanceM + 14 : 0;
  const before = leg < 3 ? TURN_POINTS[leg].distanceM - 35 : totalMetres - 25;
  sample(Math.min(before, Math.max(after, metres-12)), p);
  return p;
}

export function createShift(g: Game, nav: Navigator, host: Host) {
  type Ride = ReturnType<typeof ride>;
  let run: Ride | undefined, ticket = 0, loading = false;
  const active = () => !!run || loading;
  let parked: { car: Encounter; customer: ReturnType<typeof createCustomer> } | undefined;
  function dismissLuz() {
    parked?.customer.dispose();
    parked?.car.dispose();
    parked = undefined;
  }
  const assistance = "cdmx-turno-steering";
  let assist = true;
  try { assist = localStorage.getItem(assistance) !== "0"; } catch { /* local only */ }
  const canStart = () => !active() && !host.busy() && g.mode !== "title";
  const route = (story: Story = sprint) => {
    host.closeModal();
    const first = story.character.split(" ")[0];
    nav.setDestination({ ...story.start, id: "story-" + story.id, name: first + " · " + story.area });
  };
  const menu = createShiftPause(g, {
    active, canStart, start: () => start(!!readShift().interrupted), route, ending: () => !!run?.ending(),
    studio() {
      host.closeModal();
      nav.setDestination(FOTO_ROMA);
    },
    completed: () => host.completed?.() ?? new Set<string>(),
    barrido() {
      if (canStart()) {
        dismissLuz();
        host.portfolio?.("barrido");
      }
    },
    portfolio: () => {
      if (run?.ending()) run.act("portfolio");
      else if (canStart()) host.portfolio?.();
    },
    assist: () => assist,
    setAssist(on) {
      assist = on;
      try { localStorage.setItem(assistance, on ? "1" : "0"); } catch { /* local only */ }
    },
    reset: () => run?.reset(),
    leave() {
      host.closeModal();
      if (loading) { ++ticket; setLoading(false); }
      run?.act("roam");
    },
  });
  const previousLock = g.lock;
  g.lock = (event, data) => {
    if (previousLock?.(event, data)) return true;
    if (!active()) return false;
    if (event === "teleport") return (data as Place)?.id !== "city-limit";
    return event === "vehicle" || (event === "action" && !!run?.ending());
  };
  g.on("crash", (force: number) => run?.bump(force));
  g.on("pause", () => run?.save());
  g.on("horn", down => {
    if (down === true && !loading && !g.paused && !g.photo && g.mode === "drive") run?.honk();
  });
  function setLoading(on: boolean) {
    loading = on;
    menu.pending(on);
  }
  function travel(leg: number, metres: number, begin: () => void) {
    const serial = ++ticket, p = stopAt(leg, metres);
    setLoading(true);
    host.closeModal();
    host.clear();
    const fail = () => {
      if (serial !== ticket) return;
      setLoading(false);
      host.notify(g.lang === "es" ? "No llegó la moto. Intenta de nuevo en Pausa." : "Bike unavailable. Retry from Pause.");
    };
    host.prepare({ ...p, id: "turno", sub: "", es: "Primer turno", en: "First shift" }, () => {
      if (serial !== ticket) return;
      if (!g.mountMoto?.(p)) return fail();
      host.cancelGlide();
      nav.update(g.focus.x, g.focus.z, g.heading, 0);
      setLoading(false);
      begin();
    }, fail);
  }

  function start(resume = false) {
    if (!canStart()) return;
    const prior = readShift(), saved = resume ? prior.interrupted : undefined;
    const oldRoute = nav.snapshot.destination;
    travel(saved?.leg ?? 0, saved?.metres ?? 0, () => {
      dismissLuz();
      const car = createEncounter(g);
      if (!car) {
        host.notify(g.lang === "es" ? "Luz está ocupada. Intenta de nuevo en Pausa." : "Luz is busy. Retry from Pause.");
        return;
      }
      if (saved) car.recover(saved.leg, !!saved.parked);
      run = ride(car, oldRoute, saved, prior.runs);
    });
  }
  function ride(car: Encounter, oldRoute: Destination | null, saved: ReturnType<typeof readShift>["interrupted"], runs: number) {
    const sound = createShiftSound(g, !!saved?.elapsed);
    const hud = createShiftHud(g, act), camera = shiftCamera(g);
    const customer = createCustomer(g, host.prepareProp), course = createCourse(), marks = createGuidance(g);
    const view: ShiftView = {
      stage: saved?.elapsed ? "ride" : "start", elapsed: saved?.elapsed ?? 0, age: 0,
      smooth: !saved?.bumps, progress: 0, speed: 0, tip: 0, turn: "right", turnIn: TURN_POINTS[0].distanceM,
      street: "Zacatecas", distance: totalMetres, hint: "gas", taking: false, recover: false, clock: TIP_TIME,
    };
    let bumps = saved?.bumps ?? 0, leg = saved?.leg ?? 0, sinceSave = 0, played = 0, still = 0;
    let exposed = false, moving = false, askedAt = leg > 0 ? -10 : Infinity;
    let perspective = g.firstPerson, metres = saved?.metres ?? 0;
    let nudge = 0, reroute = 0, manualLook = 0, warnedAt = Infinity;
    let brakingFor = -1, coastTo = -1;
    // A one-off exchange on the open straight. It has no bearing on the
    // tip or the save. Use game time so pausing won't use up the invitation.
    let callAt = Infinity, firstBeep = -Infinity, replyAt = Infinity;
    let replied = false;
    function honk() {
      if (view.greeting !== "call" || replyAt !== Infinity) return;
      if (played - firstBeep <= 2.2) replyAt = played + .42;
      else firstBeep = played;
    }
    function greet(remaining: number) {
      const safe = view.inSight && !view.moved && !view.signaling && !view.recover &&
        view.hint === "none" && !view.blocked && remaining > 78 && g.speed > 4;
      if (callAt === Infinity && safe && remaining < 232 && remaining > 166) callAt = played;
      view.greeting = undefined;
      view.oneBeep = played - firstBeep < 2.2;
      if (callAt === Infinity) return;
      if (!safe) {
        callAt = replyAt = -Infinity;
        return;
      }
      if (callAt === -Infinity) return;
      if (played < replyAt) {
        if (played - callAt < 5.7 || view.oneBeep) view.greeting = "call";
      } else {
        if (!replied) car.answer();
        replied = true;
        if (played - replyAt < 2.8) view.greeting = "answer";
      }
    }
    let onStreet: Pose | undefined;
    const audienceBefore = g.audienceSpace;
    function restoreWalker() {
      g.handoff = undefined;
      if (!onStreet) return;
      g.emit("mode", onStreet);
      onStreet = undefined;
      host.cancelGlide();
    }
    const ending = () => ["handoff","paid","photo","lead"].includes(view.stage);
    const save = () => {
      if (!ending()) checkpoint({ leg, elapsed: view.elapsed, bumps, metres, parked: car.status === "parked" }, runs);
      sinceSave = 0;
    };
    function stage(next: ShiftView["stage"]) {
      view.stage = next;
      view.age = 0;
    }
    function target() {
      const at = car.status === "parked" ? car.locate() : car.status === "waiting" ? CASA_LAMM : DROP_OFF;
      nav.setDestination({ id: "story-turno", name: car.status === "waiting" ? "Casa Lamm" : "Luz Tapia", x: at.x, z: at.z });
    }
    function dispose(linger = false) {
      g.audienceSpace = audienceBefore;
      restoreWalker();
      if (ending() && perspective !== g.firstPerson) {
        g.firstPerson = perspective;
        g.emit("view", perspective);
      }
      ticket++;
      setLoading(false);
      hud.dispose();
      sound.dispose();
      if (linger && car.status === "parked") {
        car.linger();
        parked = { car, customer };
      } else {
        customer.dispose();
        car.dispose();
      }
      marks.dispose();
      camera.dispose();
      g.bikeGuide = undefined;
      run = undefined;
      nav.clearRoute();
      host.clear();
      host.cancelGlide();
    }
    function reset() {
      if (loading || ending()) return;
      travel(leg, metres, () => {
        car.recover(leg, car.status === "parked");
        nudge = 0;
        view.recover = false;
        still = 0;
        brakingFor = coastTo = -1;
        course.reset();
        camera.cut();
        target();
      });
    }
    function act(action: ShiftAction) {
      if (loading || !run || (view.taking && action !== "roam")) return;
      if (action==="barrido" && view.stage==="lead" && view.offer && host.portfolio) {
        dispose();
        if (oldRoute) nav.setDestination(oldRoute);
        host.portfolio("barrido");
        return;
      }
      if (action === "skip" || action === "roam" || action === "lead" || action === "portfolio") {
        if (action === "portfolio" && (!ending() || !host.portfolio)) return;
        if (!ending()) checkpoint(undefined, runs);
        dispose(ending());
        if (action === "lead") {
          if (g.mode === "walk" && g.action?.kind === "enter" && g.action.vehicleId === "moto") g.emit("action");
          route();
        }
        else if (oldRoute) nav.setDestination(oldRoute);
        if (action === "portfolio") host.portfolio?.();
        else if (action === "roam" || action === "skip") host.onFreeRoam?.();
      } else if (action === "reset") reset();
      else if (action === "mount") {
        if (g.action?.kind === "enter") g.emit("action");
        else reset();
      } else if (action === "deliver" && view.hint === "deliver" && view.stage === "stop") {
        host.clear();
        if (g.mode === "drive") g.emit("action");
        if (g.mode !== "walk") {
          nudge = 3.2;
          return;
        }
        perspective = g.firstPerson;
        car.beginPortrait();
        // Keep the walkers moving one shop away. On the pavement behind
        // Luz their silhouettes merge with her in the saved portrait.
        g.audienceSpace = { ...luzStandAt(car.locate()), radiusSq: 5.6**2 };
        camera.beginPortrait();
        if (g.firstPerson) { g.firstPerson = false; g.emit("view", false); }
        if (g.mode === "walk") {
          const spot = courierStandAt(car.locate());
          if (!g.collider.resolve({ x: spot.x, z: spot.z }, .33, .15)) {
            onStreet = { x: g.focus.x, z: g.focus.z, heading: g.heading };
            g.handoff = { time: 0 };
            g.emit("mode", spot);
          }
        }
        host.cancelGlide();
        nav.clearRoute();
        view.tip = view.elapsed <= TIP_TIME ? (view.smooth ? 35 : 20) : 0;
        stage("handoff");
        view.alreadyPaid = !pay(view.tip, view.elapsed, runs);
      } else if (action === "frame" && view.stage === "paid") stage("photo");
      else if (action === "snap" && view.stage === "photo") {
        exposed = false;
        view.photoFailed = false;
        view.taking = true;
        sound.click();
      }
    }
    function primary() {
      if (view.stage === "paid") act("frame");
      else if (view.stage === "photo") act("snap");
      else if (view.stage === "lead") act(view.offer ? "barrido" : "lead");
      else if (!ending()) {
        if (view.hint === "deliver" || view.hint === "mount") act(view.hint);
        else g.emit("action");
      }
    }
    const guide: NonNullable<Game["bikeGuide"]> = { speed: assist ? CRUISE : Infinity, steer: 0, corner: false };
    g.bikeGuide = guide;
    target();
    save();
    if (saved?.elapsed) camera.cut();
    hud.render(view);
    return {
      ending, primary, reset, act, save, dispose, honk, frameKey: camera.frameKey,
      beforeInput(dt: number) {
        // Disabling assist from pause must take effect before the first
        // physics tick, including if the rider was midway through a bend.
        if (!assist) {
          guide.speed = Infinity;
          guide.steer = guide.intent = 0;
          guide.corner = false;
        }
        if (g.input.lookX || g.input.lookY) manualLook = 2;
        else manualLook = Math.max(0, manualLook-dt);
      },
      bump(force: number) {
        if (force > .24 && view.elapsed > 0 && !ending()) { bumps++; view.smooth = false; }
      },
      update(dt: number) {
        if (loading || g.paused) return;
        sound.update(dt);
        played += dt;
        view.age += dt;
        car.update(dt);
        if (ending()) {
          if (g.handoff) g.handoff.time = view.age;
          if (view.stage === "handoff" && view.age >= 1.58) {
            restoreWalker();
            g.playCue?.("success");
            stage("paid");
          }
          if (view.stage === "handoff" && g.handoff) camera.exchange(car.locate(), view.age);
          else camera.portrait(car.locate(), view.stage === "handoff" ? view.age : 1, view.stage === "photo");
          marks.hide();
          customer.update(dt, car.locate(), view.stage === "handoff" ? "handoff" : view.stage === "paid" ? "paid" : "photo");
          if (view.taking && exposed && view.age > .27) {
            view.taking = false;
            view.offer = !!host.portfolio && !sweepFee();
            stage("lead");
          }
          hud.render(view);
          return;
        }
        const gas = Math.max(g.input.gas, g.input.y, drive.peakThrottle);
        // Wait for real wheel motion even if a thumb is resting on
        // the brake. A deliberate reverse also counts as departure.
        const depart = gas > .1 || drive.reversing;
        if (g.mode === "drive" && depart && g.speed > .12) {
          moving = true;
          if (view.stage === "start") stage("ride");
        }
        const begun = moving;
        camera.opening(dt, played, begun || depart);
        if (car.status === "moving" && view.stage !== "follow") { stage("follow"); sound.prop("vochito"); target(); }
        if (car.status === "parked" && view.stage !== "stop") { stage("stop"); sound.message(); target(); }
        const d = distance(g.focus, car.locate());
        view.distance = d;
        view.speed = g.speed * 3.6;
        const close = car.status === "parked";
        const near = close && d < 11;
        const bike = g.deliveryBike?.();
        const hasOrder = (moving || view.elapsed > 0) && !!bike && distance(bike, car.locate()) < 13;
        // Keep the earned tip while the player reads, tries to dismount or
        // takes a breath at the door. Leaving the handoff resumes the clock.
        const canDeliver = near && hasOrder && Math.abs(g.speed) < 1.65;
        if (begun && !canDeliver) view.elapsed += dt;
        view.clock = Math.max(0, TIP_TIME - view.elapsed);
        if ((reroute -= dt) <= 0 && !nav.snapshot.destination && distance(g.focus,
            close ? car.locate() : car.status === "waiting" ? CASA_LAMM : DROP_OFF) > 12) {
          target();
          reroute = 2;
        }
        if (close && !manualLook && g.mode === "drive" && !g.firstPerson) camera.approach(dt, d);
        nudge -= dt;
        view.blocked = nudge > 0 && near;
        // In manual, an early lane correction should not silence the actual
        // turn cue. Only acknowledge steering when the junction is close.
        const turnWindow = assist ? TURN_TAP : 11;
        const line = course.update(dt, g.focus, g.heading, g.speed, g.input.x || guide.turnPress || 0, turnWindow);
        guide.turnPress = 0;
        const onRoute = line.lateral < 6 && line.facing && g.mode === "drive";
        const next = TURN_POINTS[line.next];
        if (onRoute && moving && line.leg >= leg) {
          metres = Math.max(metres, line.s);
          if (line.leg > leg) { leg = line.leg; save(); }
        }
        view.progress = Math.min(1, line.s / totalMetres);
        // A quiet straight after the first corner gives Luz room for
        // a one-off message. No notifications during a turn or recovery.
        if (askedAt === Infinity && moving && onRoute && line.s > 141 && line.leg === 1 && line.turnIn > 90) {
          askedAt = played;
          sound.message();
        }
        view.favor = played - askedAt >= 0 && played - askedAt < 5.1 && onRoute && line.turnIn > 42;
        // Luz texts on the straight. At the junction let the moving car and
        // its horn take over so the player can concentrate on the turn.
        if (warnedAt===Infinity && car.status==="waiting" && moving && onRoute &&
            line.leg===2 && line.turnIn<=(assist ? 202 : 225) && line.turnIn>105) {
          warnedAt=played;
          sound.message();
        }
        view.moved = car.status==="waiting" ?
          played-warnedAt>=0 && played-warnedAt<4.65 && onRoute && line.turnIn>65 :
          car.status==="moving" && (warnedAt===Infinity || played-warnedAt<2) && view.age<4.4;
        view.inSight = car.status==="moving" && onRoute && line.leg===3 && d<48 &&
          (car.locate().x-g.focus.x)*Math.sin(g.heading)+(car.locate().z-g.focus.z)*Math.cos(g.heading)>0;
        view.signaling = !!view.inSight && car.signaling;
        const turn = nav.snapshot.nextTurn;
        // Keep the turn displayed through the apex. Very short graph
        // segments at one-way junctions can otherwise flicker between turns.
        if (onRoute && next) {
          view.turn = next.direction;
          view.turnIn = line.turnIn;
          view.street = next.street;
        } else if (onRoute || near) {
          view.turn = car.status === "parked" ? "finish" : "straight";
          view.turnIn = car.status === "parked" ? d : totalMetres-line.s;
          view.street = "Álvaro Obregón";
        } else {
          view.turn = turn?.direction === "u-turn" ? "back" : turn?.direction ?? "straight";
          view.turnIn = turn?.distanceM ?? Infinity;
          view.street = "";
        }
        // Aim a couple of metres inside the handoff zone. An immediate
        // squeeze and a slower switch from Gas to Brake should both work.
        const brakingDistance = 8.8 + g.speed * (.12 + g.speed / 29.8);
        // Assisted turns take a tap in advance. Manual riders need the prompt
        // just before steering, and no second instruction through the apex.
        const promptTurn = !onRoute ? view.turnIn < 18 : assist ? view.turnIn < TURN_TAP-3 && !line.control.corner :
          view.turnIn > 0 && view.turnIn <= turnWindow && !line.control.corner;
        // The warning distance shrinks faster than the bike travels under
        // braking. Hold the cue through one squeeze and leave room to coast.
        // A fresh burst of gas can still bring back the warning.
        if (assist || !onRoute || !next || view.turnIn <= 10 || g.speed < 1) {
          brakingFor = coastTo = -1;
        } else if (brakingFor === line.leg) {
          if (g.speed <= 11.5) { coastTo = line.leg; brakingFor = -1; }
        } else if (g.speed > (coastTo === line.leg ? 14 : 10.8) && view.turnIn < brakeIn(g.speed)) {
          brakingFor = line.leg;
        }
        // In manual a rider can close quickly even while the Vocho is
        // running flat out. Warn on closing speed, never on proximity alone.
        const closing = Math.max(0, g.speed-car.speed);
        const catching = !assist && view.inSight && closing > 3 &&
          d < 6.5 + closing*(.4 + closing/22);
        view.hint = canDeliver ? "deliver" : g.mode !== "drive" ? "mount" :
          brakingFor === line.leg || catching || (close && d < brakingDistance && g.speed > .5) ? "brake" : !begun || g.speed < 1 && gas < .1 ? "gas" :
          promptTurn && (view.turn === "left" || view.turn === "right") ? view.turn : "none";
        // There is no speed governor on a detour or in manual. Keep the
        // encounter alive, including her signals and the final brake cue.
        guide.speed = assist && onRoute ?
          approachSpeed(line.control.speed, car.status, d, line.leg, totalMetres - line.s, true) : Infinity;
        guide.metres = onRoute ? line.s : undefined;
        view.assist = assist && onRoute;
        guide.steer = view.assist ? line.control.steer : 0;
        guide.corner = view.assist && line.control.corner;
        guide.intent = view.assist ? line.control.intent : 0;
        view.armed = guide.corner && !!next && line.turnIn <= TURN_TAP;
        still = gas > .2 && g.speed < 1.1 ? still + dt : 0;
        view.recover = !near && g.mode === "drive" && (still > 1.8 || line.wrong || view.turn === "back");
        greet(totalMetres - line.s);
        customer.update(dt, car.locate(), close ? "arrived" : "waiting");
        marks.update(line.s, line.turnIn, !near && onRoute && played > .65, !near && car.status !== "waiting" ? car.locate() : undefined);
        if ((sinceSave += dt) >= 5 && begun) save();
        hud.render(view);
      },
      afterRender() {
        if (!view.taking || exposed) return;
        const photo = capture(g, true);
        exposed = true;
        view.age = 0;
        if (photo) savePhoto(photo);
        else {
          view.taking = false;
          view.photoFailed = true;
        }
      },
    };
  }
  return {
    start, active, dismissLuz,
    key(e: KeyboardEvent) {
      if (!active() || e.ctrlKey || e.altKey || e.metaKey || e.code === "Escape" || e.code === "KeyM") return;
      // While riding Tab moves focus through the HUD. The normal garage
      // binding also handles Tab when focus is on the body after Play.
      if (e.code === "Tab") {
        if (!g.paused) e.stopImmediatePropagation();
        return;
      }
      if (e.code !== "KeyE" && !["KeyP","KeyN","KeyG","KeyC","KeyT","KeyL"].includes(e.code) &&
          !(run?.ending() && !g.paused && ["KeyV","KeyW","KeyS","KeyA","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code))) return;
      if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!g.paused && run?.ending()) run.frameKey(e.code);
      if (e.code === "KeyE" && !e.repeat && !g.paused) run?.primary();
    },
    beforeInput(dt: number) { run?.beforeInput(dt); },
    update(dt: number) {
      run?.update(dt);
      if (!parked) return;
      const spot = parked.car.locate();
      if (distance(g.focus, spot) > 115) dismissLuz();
      else parked.customer.update(dt, spot, "roam");
    },
    afterRender() { run?.afterRender(); },
    dispose() { ticket++; run?.save(); run?.dispose(); dismissLuz(); menu.dispose(); g.lock = previousLock; },
  };
}
