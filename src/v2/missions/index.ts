import { readPhoto, readShift } from "../../turno/save";
import { callback } from "../../turno/contacts";
import { finishAvailable } from "../../turno/visita/save";
import { sent } from "../../turno/meta/save";
import { OPENING } from "../../core/config";
import { Vector3 } from "three";
import type { Game, Place } from "../../core/types";
import type { Navigator, Point } from "../../core/navigation";
import type { MapActivity } from "../../ui/map";
import { prefs } from "../../ui/state";
import { albumReady, postcards, finale } from "./album";
import { createRide, type RideSave } from "./drive";
import { createMarkers } from "./markers";
import { createHud } from "./hud";
import { stories, type Stop, type Story } from "./stories";

const KEY = "cdmx-stories-v1";
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const bearing = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const bound = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

type Phase = "opening" | "play" | "failed" | "won";
type Failure = "travel" | "late" | "spill" | "lost" | "route" | "car" | "timeout" | "day";
type Checkpoint = { story: Story; step: number };
type Offer = Story | MapActivity;
const origin = (item: Offer) => "startInfo" in item ? item.startInfo : item.start;

function load() {
  const completed = new Set<string>();
  const records: RideSave = {};
  let seen = false;
  let resume: Checkpoint | undefined;
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    seen = data.seen === true;
    for (const key of ["tip", "bestTip", "bestTime"] as const) {
      const v = data.records?.[key];
      if (key === "bestTime" ? Number.isFinite(v) && v > 0 && v < 300 :
          Number.isInteger(v) && v >= 0 && v <= 100) records[key] = v;
    }
    for (const story of stories) {
      if (Array.isArray(data.done) && data.done.includes(story.id)) completed.add(story.id);
      if (story.id === data.id && Number.isInteger(data.step) && story.stops[data.step])
        resume = { story, step: story.id === "night" ? 0 : data.step };
    }
  } catch { /* A corrupt or disabled save must never block the game. */ }
  return { completed, resume, records, seen };
}

export function mergeMissionSave(completed: Set<string>, records: RideSave, resume?: Checkpoint, finished?: Story) {
  const existing = load();
  for (const id of existing.completed) completed.add(id);
  if (existing.records.bestTip !== undefined) records.bestTip = Math.max(records.bestTip ?? 0, existing.records.bestTip);
  if (existing.records.bestTime !== undefined) records.bestTime = Math.min(records.bestTime ?? Infinity, existing.records.bestTime);
  // Completing one story must not clear another tab's ongoing trip. Keep
  // the tip attached to the checkpoint without changing a live ride's tip.
  const other = existing.resume;
  if (other && ((!resume && other.story !== finished) ||
      (resume?.story === other.story && other.step > resume.step))) {
    return { seen: true, done: [...completed], id: other.story.id, step: other.step,
      records: { ...records, tip: existing.records.tip } };
  }
  return { seen: true, done: [...completed], id: resume?.story.id, step: resume?.step, records };
}

// The host event bus has no off(). Retain only this detachable reference.
function listen(g: Game, callbacks: { teleport(p: Place): void; lang(): void; suspend(): void; crash(force: number): void }) {
  let target: typeof callbacks | undefined = callbacks;
  g.on("teleport", p => target?.teleport(p));
  g.on("crash", force => target?.crash(force));
  g.on("lang", () => target?.lang());
  g.on("pause", on => { if (on) target?.suspend(); });
  g.on("photo", on => { if (on) target?.suspend(); });
  return () => { target = undefined; };
}

/** Install after the radar and the host teleport listener. Tick once after
 * movement and navigation, including tour frames so the signs can disappear. */
export function createMissions(g: Game, nav: Navigator, touring: () => boolean, activities: readonly MapActivity[] = [], offerWelcome = true,
  groupPhoto?: () => void, cafe?: () => void) {
  let { completed, resume, records, seen } = load();
  const nico = stories.find(s => s.id === "centro")!;
  let greeting: Story["opening"] | undefined;
  let welcome = offerWelcome && !seen && !completed.size && !resume;
  let firstWin = false, finishInvite = false;
  let ride: ReturnType<typeof createRide> | undefined;
  function prepare(current: Story) {
    if (current.id !== "taxi" && current.id !== "night") return;
    ride ??= createRide(g, current, records, blocked);
    ride.seat();
  }
  const markers = createMarkers(g, activities, nav);
  const hud = createHud(g, act, leave, travel);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const view = new Vector3(), ownerEye = new Vector3(), ownerRotation = g.camera.quaternion.clone();
  let disposed = false, clock = 0, elapsed = 0, seconds = 0, held = 0, pouring = false;
  let story: Story | undefined, offer: Offer | undefined, offerLang = g.lang, launching = false;
  const dismissed = new Set<Offer>();
  let step = 0, phase: Phase = "play", failure: Failure = "travel";
  let misses = 0, missTime = 0, meter = 0, width = 0, atStop = false;
  let waiting: { id: string; retry?: Checkpoint; grid?: Story } | undefined, trip = 0;
  let routeId = "", pan = false, framing = 0, redraw = 0, arrived = false;

  function refresh() { redraw = 0; hud.menu(completed, phase === "won" ? undefined : story, resume?.story); }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(mergeMissionSave(completed, records, resume, story)));
    } catch { /* Session rewards still work in private browsing. */ }
    refresh();
  }
  function clear() {
    if (routeId && nav.snapshot.destination?.id === routeId) nav.clearRoute();
    routeId = "";
  }
  function leave() {
    if (disposed) return;
    welcome = false;
    const current = story ?? offer;
    if (current) dismissed.add(current);
    clear();
    markers.rivalHide();
    ride?.restore();
    ride = undefined;
    story = waiting = undefined;
    suspend();
    refresh();
  }
  function guide(stop: Stop) {
    arrived = false;
    routeId = "story-" + story!.id + "-" + step;
    nav.setDestination({ id: routeId, name: stop.name, x: stop.x, z: stop.z });
  }
  function play(current: Story, index: number) {
    hud.line();
    story = current;
    step = index;
    phase = "play";
    const stop = current.stops[index];
    seconds = stop.seconds ?? 0;
    elapsed = held = misses = missTime = framing = 0;
    atStop = pan = pouring = false;
    ride?.start(step);
    guide(stop);
    resume = { story, step: ride?.race ? 0 : step };
    save();
    if (seconds > 0) g.playCue?.("chase");
  }
  function fail(why: Failure) {
    clear();
    phase = "failed";
    hud.line();
    g.playCue?.("fail");
    failure = why;
    markers.rivalHide();
    ride?.restore();
    if (ride?.race) step = 0;
    markers.hide();
    if (story) { resume = { story, step }; save(); }
  }
  function complete() {
    if (!story) return;
    if (story.id === "centro") hud.flash();
    // The existing short mechanical latch doubles as a shutter / ticket stamp.
    g.emit("door");
    hud.tools(false, false);
    if (step + 1 < story.stops.length) return play(story, step + 1);
    clear();
    markers.hide();
    elapsed = 0;
    phase = "won";
    markers.rivalHide();
    ride?.finish();
    g.playCue?.("success");
    firstWin = !completed.has(story.id);
    if (firstWin) hud.reward();
    completed.add(story.id);
    finishInvite=story.id==="night" && finishAvailable(completed) && !sent();
    resume = undefined;
    save();
  }
  function jump(current: Story, retry?: Checkpoint, grid?: Story) {
    const n = retry?.step ?? 0;
    const from = n ? current.stops[n - 1] : current.start;
    const id = "story-trip-" + (++trip);
    waiting = { id, retry, grid };
    suspend();
    // Use the normal player/vehicle, collision, chunk and navigation handoff.
    // Hosts that stream before delivering teleport may do this asynchronously.
    const place: Place = { id, es: current.title.es, en: current.title.en, sub: current.area,
      x: from.x, z: from.z, heading: current.id === "night" ? -1.71 : bearing(from, current.stops[n]) };
    g.emit("teleport", place);
  }
  function travel(current: Story) {
    if (blocked() || (story && phase !== "won")) return;
    markers.rivalHide();
    ride?.restore();
    ride = undefined;
    story = undefined;
    // Another tab may have advanced while this menu was open. Never replace
    // a later session-only checkpoint if quota prevented its last write.
    const disk = load();
    if (disk.resume?.story === current && (resume?.story !== current || disk.resume.step > resume.step)) {
      resume = disk.resume;
      records.tip = disk.records.tip;
    }
    jump(current, resume?.story === current ? resume : undefined);
  }
  function suspend() {
    offer = undefined;
    redraw = 0;
    markers.suspend();
    ride?.suspend();
    hud.hide();
  }
  const detach = listen(g, {
    lang: refresh,
    crash(force) { if (story && phase === "play" && !g.paused && !g.photo) ride?.crash(force); },
    suspend,
    teleport(p) {
      suspend();
      welcome = false;
      const pending = waiting;
      waiting = undefined;
      dismissed.clear();
      if (pending && p?.id === pending.id) {
        if (pending.grid) begin(pending.grid);
        else if (pending.retry) {
          prepare(pending.retry.story);
          play(pending.retry.story, pending.retry.step);
        }
      } else if (story && phase === "won") leave();
      else if (story) fail("travel");
    },
  });
  function blocked() {
    return disposed || !!waiting || launching || g.mode === "title" || g.paused || g.photo ||
      touring() || !!prefs.modal || hud.traveling();
  }
  function begin(current: Story) {
    story = current;
    prepare(story);
    offer = undefined;
    greeting = readShift().runs > 0 ? callback(current, current.id === "centro" && !!readPhoto()) : undefined;
    phase = "opening";
    step = elapsed = 0;
    g.emit("door");
    if (story.id !== "reforma") g.playCue?.("calm");
    refresh();
  }
  async function launch(activity: MapActivity) {
    // The activity owns its modal, travel and save. Its own busy check can
    // consult missions.busy() while importing, so guard repeated input locally.
    launching = true;
    suspend();
    try { await activity.start(); }
    catch (error) { console.warn("Activity", error); }
    finally { launching = false; }
  }
  // The clock and camera sequence start only after the normal streamed
  // handoff to Lola. Declining leaves the player free to explore Roma.
  const invitation = () => welcome && g.mode === "walk" && distance(g.focus, OPENING) <= 32;
  function act() {
    if (blocked()) return;
    if (!story) {
      if (offer === stories[0] && invitation()) {
        welcome = false;
        return jump(offer, undefined, offer);
      }
      if (!offer || g.pursuit || g.mode === "drive" && Math.abs(g.speed) >= 1.5 || Math.abs(g.speed) >= 9 || distance(g.focus, origin(offer)) > 45) return;
      if ("startInfo" in offer) {
        if (offer.canStart()) void launch(offer);
        return;
      }
      welcome = false;
      // Walk-up offers can be accepted from either direction. Align
      // both cars on the grid using the same host handoff as a retry.
      if (offer.id === "night") jump(offer, undefined, offer);
      else begin(offer);
    } else if (phase === "opening") play(story, 0);
    else if (phase === "won") {
      const invite = firstWin && albumReady(completed) && !!groupPhoto;
      // Don't let the first press on the fifth reward dismiss Nico's
      // invitation before his postcard has appeared.
      if (invite && elapsed < 6) { elapsed=6; return; }
      const atVera=story.id==="roma";
      leave();
      if (invite) groupPhoto?.();
      else if (atVera) cafe?.();
    }
    else if (phase === "failed") {
      if (failure === "spill" && distance(g.focus, story.stops[step]) < 25) play(story, step);
      else jump(story, { story, step });
    } else if (ride?.race && step === 0) {
      if (!ride.toggle()) return;
      guide(ride.stop(step));
      redraw = 0;
    } else if (atStop && story.id === "roma") {
      if (!pouring || missTime > 0) return;
      if (Math.abs(meter - .5) <= width / 2) complete();
      else if (++misses >= 3) fail("spill");
      else missTime = .8;
    } else if (atStop && story.id === "centro") pan = true;
  }
  function key(e: KeyboardEvent) {
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.isComposing ||
        blocked() || (!story && !offer) || (e.target as HTMLElement)?.closest?.("input,textarea,select,button,[contenteditable=true]")) return;
    if (e.code === "Enter" || e.code === "NumpadEnter") { e.preventDefault(); act(); }
    else if (e.code === "KeyQ" && (!story || phase === "failed" || phase === "won")) leave();
  }
  window.addEventListener("keydown", key);
  refresh();

  function opening(current: Story) {
    const [a, b, aim] = current.shot;
    const u = Math.min(1, elapsed / 5.6);
    const t = calm ? .5 : u * u * (3 - 2 * u);
    const camera = g.camera;
    ownerEye.copy(camera.position);
    ownerRotation.copy(camera.quaternion);
    camera.position.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
    if (current.id === "taxi") {
      camera.position.applyAxisAngle(camera.up, g.heading).add(g.focus);
      camera.lookAt(view.set(...aim).add(g.focus));
    } else camera.lookAt(...aim);
    // Blend back into the live camera, never into a saved, stale player pose.
    if (t > .90) {
      const blend = (t - .90) * 10;
      camera.position.lerp(ownerEye, blend);
      camera.quaternion.slerp(ownerRotation, blend);
    }
    if (current.id === "reforma" && t < .9) {
      const drift = calm ? .5 : t;
      markers.balloon(-30 + 18 * drift, 11 + 19 * drift, 1 + 25 * drift, 6.5, calm ? 0 : clock);
    } else markers.hide();
    if (ride?.rival) markers.radarPins(.05, current.stops[0], ride.rival);
    hud.ticket(current, "opening", current.area, current.title[g.lang], "", g.lang === "en" ? "Skip" : "Omitir");
    hud.line(current, (greeting ?? current.opening)[g.lang]);
  }

  function frame(stop: Stop, dt: number) {
    const target = stop.sight!, eye = g.camera.position;
    // The vehicle chase camera has a hard tilt limit below the domes.
    // While parked, Aim uses a short lens pan from the driver's current view.
    // The driving system owns the pose again as soon as the vehicle moves.
    const driving = g.mode === "drive";
    if (driving && Math.abs(g.speed) >= 1.5) pan = false;
    if (driving && pan) {
      framing = calm ? 1 : Math.min(1, framing + dt / .85);
      ownerRotation.copy(g.camera.quaternion);
      g.camera.lookAt(target.x, target.y, target.z);
      g.camera.quaternion.slerp(ownerRotation, 1 - framing * framing * (3 - 2 * framing));
      view.set(0, 0, -1).applyQuaternion(g.camera.quaternion);
    } else framing = 0;
    const d = distance(eye, target), pitch = Math.atan2(target.y - eye.y, d);
    const yawError = wrap(Math.atan2(view.x, view.z) - bearing(eye, target));
    const pitchError = Math.asin(bound(view.y, 1)) - pitch;
    const halfY = Math.tan(g.camera.fov * Math.PI / 360);
    const x = Math.abs(yawError) / Math.atan(halfY * Math.min(1.35, g.camera.aspect) * .19);
    const y = Math.abs(pitchError) / Math.atan(halfY * .18);
    const aligned = Math.max(x, y) <= 1;
    if (!driving && pan && Math.max(x, y) > .16) {
      // Keyboard framing assist feeds the usual orbit input. Mouse and touch
      // still frame directly, in either camera and without entering Photo mode.
      g.input.lookX += bound(yawError, 2.6 * dt);
      g.input.lookY += bound(pitchError, 1.2 * dt);
    } else if (!driving) pan = false;
    held = aligned && Math.abs(g.speed) < 1.5 ? held + dt : 0;
    const arrow = x > y ? (yawError > 0 ? "→" : "←") : (pitchError > 0 ? "↓" : "↑");
    hud.aim(aligned ? "●" : arrow, Math.min(1, held / 1.15));
    markers.show(target, step === 3 ? "pair" : "cat", d, calm ? 0 : clock, 0, target.y);
    if (held >= 1.15) complete();
  }

  function objective(current: Story, dt: number) {
    const stop = ride?.stop(step) ?? current.stops[step], d = distance(g.focus, stop), en = g.lang === "en";
    const destination = nav.snapshot.destination;
    if (destination && destination.id !== routeId) return fail("route");
    if (d > (ride ? 2100 : 780)) return fail("lost");
    if (!destination && d <= 32) arrived = true;
    if (!destination && d > 37) {
      // Distinguish the navigator's automatic arrival from a manual cancellation.
      if (!arrived) return fail("route");
      guide(stop);
    }
    if (ride) {
      const status = ride.update(dt, step);
      if (status === "next") return complete();
      if (status) return fail(status);
      markers.show(stop, current.id, d, calm ? 0 : clock, ride.race ? 26 : 24, undefined, ride.race && step === current.stops.length - 1);
      if ((redraw -= dt) > 0) return;
      redraw = .1;
      const angle = wrap(Math.atan2(view.x, view.z) - bearing(g.focus, stop));
      const gps = nav.snapshot;
      const turn = gps.status === "active" && gps.destination?.id === routeId && !gps.walkingM ? gps.nextTurn : null;
      const info = ride.display(step, "↑↗→↘↓↙←↖"[Math.round(angle * 4 / Math.PI) & 7], turn);
      hud.objective(info.top, info.main, info.detail, info.action, info.result, info.urgent, current.id);
      hud.line(current, info.line);
      return;
    }
    if (stop.seconds) {
      if (seconds > 12 && seconds - dt <= 12) g.playCue?.("tension");
      seconds -= dt;
      if (seconds <= 0) return fail("late");
      if (d <= 20) return complete();
    }
    const near = d < (atStop ? 25 : 18);
    if (!near) { held = 0; pan = false; }
    if (near !== atStop) redraw = 0;
    atStop = near;
    const aiming = near && !!stop.sight;
    const serving = near && current.id === "roma";
    hud.tools(aiming, serving);
    const t = calm ? 0 : clock;
    if (!aiming) {
      markers.show(stop, current.id === "reforma" && step === 2 ? "twin" : current.id, d, t, stop.seconds ? 19 : 16);
    }
    // Keep aiming and pouring at simulation rate. Distance and subtitle changes
    // on the road do not need a full DOM refresh every frame.
    if (!near && (redraw -= dt) > 0) return;
    redraw = .1;
    const index = (step + 1) + "/" + current.stops.length;
    const direction = wrap(Math.atan2(view.x, view.z) - bearing(g.focus, stop));
    const arrow = "↑↗→↘↓↙←↖"[Math.round(direction * 4 / Math.PI) & 7];
    let metric = stop.seconds ? Math.ceil(seconds) + " s" : "";
    let detail = arrow + " " + Math.round(d) + " m  ·  " +
      (stop.seconds ? (en ? "Catch the ribbon" : "Atrapa el listón") :
       stop.sight ? (en ? "Reach the camera" : "Llega a la cámara") : (en ? "Reach the cup" : "Llega a la taza"));
    let action = "";
    if (aiming) {
      const moving = g.mode === "drive" && Math.abs(g.speed) >= 1.5;
      detail = moving ? (en ? "Stop to take the photo" : "Detente para tomar la foto") :
        en ? "Frame the cat and hold still" : "Encuadra al gato sin moverte";
      if (!moving) action = en ? "Aim" : "Apuntar";
    } else if (serving) {
      const stopped = Math.abs(g.speed) < 1;
      if (!pouring || !stopped) held = 0;
      pouring = stopped;
      missTime = Math.max(0, missTime - dt);
      if (stopped) held += dt;
      width = .38 - step * .035;
      const cycle = held / (1.65 - step * .12);
      meter = 1 - Math.abs(1 - cycle % 2);
      hud.pour(meter, width);
      detail = !stopped ? (en ? "Stop to pour" : "Detente para servir") :
        missTime > 0 ? (en ? "Spilled! Try again" : "¡Se tiró! Intenta otra vez") :
        (en ? "Pour on gold" : "Sirve en el dorado");
      metric = "●".repeat(3 - misses);
      if (stopped && !missTime) action = en ? "Pour" : "Servir";
    } else pouring = false;
    hud.objective(current.title[g.lang] + "  ·  " + index, stop.name, detail, action, metric, seconds > 0 && seconds < 12, current.id);
    hud.line(current, elapsed < 6.2 ? stop.line[g.lang] : "");
    if (aiming) frame(stop, dt);
  }

  function nearby() {
    if (g.pursuit) { markers.hide(); return; }
    // Street markers remain visible on a drive-by. Save the full offer
    // for someone who has actually pulled up or approached on foot.
    const browsing = g.mode !== "drive" || Math.abs(g.speed) < 1.5;
    if (invitation()) { markers.hide(); return stories[0]; }
    let nearest: Offer | undefined, choice: Offer | undefined;
    let range = 280 ** 2, best = Infinity;
    // Keep dismissed starts on the street, even when two invitation zones
    // overlap. Each one resets only after leaving its own outer radius.
    for (let i = 0; i < stories.length + activities.length; i++) {
      const item: Offer = i < stories.length ? stories[i] : activities[i - stories.length];
      const point = origin(item);
      const d2 = (point.x - g.focus.x) ** 2 + (point.z - g.focus.z) ** 2;
      if (d2 > 48 ** 2 && dismissed.size) dismissed.delete(item);
      if (d2 >= range && (d2 > 43 ** 2 || d2 >= best)) continue;
      if ("startInfo" in item && !item.canStart()) continue;
      if (d2 < range) { range = d2; nearest = item; }
      // Keep the balloon pin over the glorieta. At Lola's elbow, make
      // room for her conversation unless the player routed to the chase.
      if (item === stories[0] && g.lolaAtCurb && nav.snapshot.destination?.id !== "story-reforma") continue;
      if (browsing && d2 <= 43 ** 2 && d2 < best && !dismissed.has(item) && Math.abs(g.speed) < 9) {
        choice = item;
        best = d2;
      }
    }
    const sign = choice ?? nearest;
    if (sign) markers.show(origin(sign), "startInfo" in sign ? "activity" : sign.id,
      Math.sqrt(choice ? best : range), calm ? 0 : clock, 4);
    else markers.hide();
    return choice;
  }

  function update(dt: number) {
    if (disposed) return;
    if (blocked()) return suspend();
    if (!(dt > 0 && Number.isFinite(dt))) return;
    clock += dt;
    elapsed += dt;
    const en = g.lang === "en";
    if (!story) {
      const next = nearby();
      markers.radarPins(dt);
      if (offer === next && offerLang === g.lang) return;
      offer = next;
      offerLang = g.lang;
      hud.tools(false, false);
      if (!offer) {
        if (seen) welcome = false;
        return hud.hide();
      }
      if ("startInfo" in offer) {
        hud.line();
        return hud.ticket("activity", "offer", offer.startInfo.sub || offer.area, offer.startInfo[g.lang],
          offer.invitation[g.lang], en ? "View" : "Ver");
      }
      if (welcome && !seen) {
        // Another tab may have started a mission while the title was up.
        // Showing a hint must never replace that checkpoint.
        ({ completed, resume, records, seen } = load());
        if (seen || completed.size || resume) { welcome = false; refresh(); }
        else { seen = true; save(); }
      }
      hud.line();
      if (invitation()) return hud.ticket(offer, "offer", "Lola · Ángel de la Independencia",
        offer.invitation[g.lang], "", en ? "Go to the Ángel" : "Ir al Ángel", true);
      if (welcome) return hud.ticket(offer, "offer", offer.title[g.lang],
        offer.invitation[g.lang], "", en ? "Start" : "Empezar", true);
      hud.ticket(offer, "offer", (completed.has(offer.id) ? "✓ " : "") + (en ? "Mission" : "Misión") + " · " + offer.area,
        offer.title[g.lang], offer.invitation[g.lang], en ? "Start" : "Jugar");
      return;
    }
    if (phase === "opening" && (elapsed >= 5.6 || Math.abs(g.speed) > 1.5))
      play(story, 0);
    if (phase === "opening") { hud.tools(false, false); return opening(story); }
    if (phase === "play") {
      view.set(0, 0, -1).applyQuaternion(g.camera.quaternion);
      markers.radarPins(dt, ride?.stop(step) ?? story.stops[step], ride?.rival);
      objective(story, dt);
      if (phase === "play") return;
    }
    hud.tools(false, false);
    if (phase === "failed") {
      const reason = {
        day: en ? "The race runs at night" : "La carrera es de noche",
        car: en ? "You left your car" : "Dejaste tu coche",
        timeout: en ? "Out of time" : "Se acabó el tiempo",
        late: en ? "The balloon got away" : "Se fue el globo",
        spill: en ? "Out of atole" : "Se acabó el atole",
        lost: en ? "Too far from the route" : "Te alejaste de la ruta",
        travel: en ? "Trip interrupted" : "Viaje interrumpido",
        route: en ? "GPS route changed" : "Cambió la ruta GPS",
      };
      hud.line();
      hud.ticket(story, "failed", story.title[g.lang], reason[failure], (en ? "Checkpoint " : "Control ") + (step + 1),
        en ? "Retry" : "Reintentar");
    } else {
      // Keep the arch in place until the chase camera clears the line.
      if (ride?.race) markers.finish();
      const atVera=story.id==="roma" && !!cafe;
      const after=atVera ? en ? "Visit Vera" : "Ir con Vera" : en ? "Done" : "Listo";
      if (firstWin && elapsed >= 6) {
        const full = albumReady(completed);
        hud.ticket(nico, "won", (en ? "Nico’s album" : "Álbum de Nico") + " · " + completed.size + "/" + stories.length,
          full ? (en ? "All together" : "La foto de todos") : (en ? "New postcard" : "Nueva postal"),
          (en ? "Reputation " : "Reputación ") + completed.size * 100,
          full && groupPhoto ? en ? "Meet Nico" : "Ir con Nico" : after,false,full || atVera);
        hud.line(nico, (full ? finale : postcards[story.id])[g.lang]);
        if (elapsed > (full ? 19 : 12)) leave();
        return;
      }
      const reward = ride?.score() ?? (en ? "Reputation " : "Reputación ") + completed.size * 100;
      const postcard = firstWin && albumReady(completed) && groupPhoto;
      hud.ticket(story, "won", en ? "Mission complete" : "Misión cumplida", story.title[g.lang], reward,
        postcard ? en ? "Nico’s postcard" : "Postal de Nico" : after,false,atVera);
      hud.line(story, finishInvite && elapsed>=2.5 ? en ? "Your mom brought a camera! Open Foto Roma in Pause and look for Nico." :
        "¡Tu mamá trajo cámara! Busca a Nico en Foto Roma, en Pausa." : ride?.ending() ?? story.ending[g.lang]);
      if (elapsed > 8) leave();
    }
  }

  return {
    update,
    /** Reserve the story during its asynchronous trip, too. */
    busy: () => !!story || !!waiting,
    completed: (): ReadonlySet<string> => completed,
    dispose() {
      if (disposed) return;
      disposed = true;
      window.removeEventListener("keydown", key);
      detach();
      markers.rivalHide();
      ride?.restore();
      clear();
      markers.dispose();
      hud.dispose();
    },
  };
}
