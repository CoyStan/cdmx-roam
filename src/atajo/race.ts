import type { Mesh } from "three";
import type { Game, Place } from "../core/types";
import type { Navigator } from "../core/navigation";
import { STEP, type Body } from "../drive/body";
import { drive } from "../drive/driving";
import type { Car, Fleet } from "../drive/fleet";
import { sprint } from "../v2/missions/rides";
import { courses, START } from "./course";
import { advanceRun, createRun, outcome, recoveryPose } from "./rules";
import { records } from "./records";
import { luzTimes } from "./pace";
import { createRival } from "./rival";
import { aisle, createMarket } from "./market";
import { rattle } from "../v2/audio/rattle";
import { paintRoad } from "./paint";
import { raceHud, type Result } from "./hud";

export type Race = NonNullable<ReturnType<typeof race>>;
type Host = {
  clear(): void;
  enableGuidance(): void;
  prepareProp?: (mesh: Mesh) => void;
  cancelGlide(): void;
  transfer(p: Place, apply: () => boolean): void;
};
type BodyPoint = Pick<Body,"x"|"z">;
type Actions = { close():void; restart():void; recover(): void; lead():void };
export const grid: Place = {
  ...START, id:"atajo", sub:"Roma Norte", es:"¿Te sabes un atajo?", en:"Know a shortcut?",
};
courses.avenue.at(0,-1.58,grid);
const scores = { avenue:records("avenue"), cut:records("cut") };

// The radar uses the same asphalt line as the paint. Sample each course
// once and pass references to the HUD without replacing the Atlas GPS.
function trace(branch: "cut" | "avenue") {
  const road = courses[branch];
  const path = new Float32Array(2*(1+Math.ceil(road.end/9)));
  const p = { ...START };
  for (let i=0; i<path.length; i+=2) {
    const s = Math.min(road.end,i/2*9);
    const lane = branch === "avenue" ? aisle(s) : s<182 ? 1.42 : 0;
    road.at(s,lane,p);
    path[i] = p.x; path[i+1] = p.z;
  }
  return path;
}
const avenue = trace("avenue"), cut = trace("cut");
// Orizaba crosses the grid straight. Drawing the return leg here
// suggests a much earlier right turn than the actual fork at Córdoba.
const approachPoints = 2 * Math.ceil((courses.cut.forkS + 140) / 9);
const outAvenue = avenue.subarray(0, approachPoints), outCut = cut.subarray(0, approachPoints);

export function race(g: Game, fleet: Fleet, nav: Navigator, host: Host, act: Actions, loan?: Car) {
  let run = createRun(grid), clock = 0, underway = false;
  let staging = 0, safe = 0, spilled = 0;
  let offTime = 0, stuck = 0, attempt = 0, ready = false;
  let result: Result | undefined;
  const old = nav.snapshot.destination;
  if (drive.step || !g.mountDeportivo) return;
  const luz = createRival(g, fleet, () => clock);
  if (!luz) return;
  if (!g.mountDeportivo(grid,loan)) { luz.dispose(); return; }
  host.cancelGlide();
  nav.clearRoute();
  const market = createMarket(g, fleet, host.prepareProp);
  const paint = paintRoad(g);
  const radar = { avenue:outAvenue, cut:outCut, rival:luz.car, branch:run.branch, missed:undefined as BodyPoint | undefined };
  const hud = raceHud(g, act);
  let lastDraw = -1, splitShown = false;
  const refresh = () => { lastDraw = -1; };
  function restore() {
    if (!ready || result) return;
    // Keep time and earned checks. Return to a clear run-up to the
    // missed exit, even after leaving the neighbourhood altogether.
    const home = { ...grid, ...recoveryPose(run,safe) };
    host.transfer(home, () => {
      if (!g.mountDeportivo?.(home)) return false;
      host.cancelGlide();
      run.x = home.x; run.z = home.z;
      run.s = safe = home.s; run.wrong = ready = false;
      run.retreat = 0;
      run.missed = null;
      stuck = offTime = 0;
      refresh();
      return true;
    });
  }
  function restart() { host.transfer(grid, rematch); }
  function rematch() {
    if (!g.mountDeportivo?.(grid)) return false;
    host.cancelGlide();
    run = createRun(grid);
    result = undefined;
    underway = ready = splitShown = false;
    clock = staging = safe = spilled = offTime = stuck = 0;
    drive.stopAtFlag = false;
    drive.framePair = 1;
    market.reset();
    ++attempt;
    luz!.reset();
    hud.reset();
    paint.reset();
    refresh();
    return true;
  }
  function raceStep(b: Body) {
    if (g.paused || g.photo || g.vehicle !== "deportivo") return;
    if (!underway) {
      if (!staging && !(drive.peakThrottle && b.forward > 0 || b.reversing && b.forward < 0)) return;
      // Fingers may land on gas and brake a frame apart. Ignore a shudder
      // at rest. Once the wheels roll, count from the very first input.
      if ((b.x-grid.x)**2 + (b.z-grid.z)**2 < .12**2) {
        staging = Math.abs(b.forward) > .001 ? staging + STEP : 0;
        return;
      }
      clock = staging;
      underway = true;
    }
    clock += STEP;
    if (drive.framePair) {
      const t = Math.max(0, Math.min(1, (clock-.45)/2.35));
      drive.framePair = 1 - t*t*(3-2*t);
    }
    if (run.finish !== null) return;
    const fruit = market.step(b);
    if (fruit) {
      rattle(g, g.speed, [192,253,174,422,350], .36);
      spilled |= fruit;
    }
    advanceRun(run,b,clock);
    if (!run.wrong) safe = run.s;
    if (run.finish !== null) drive.stopAtFlag = true;
  }
  drive.step = raceStep;
  drive.framePair = 1;

  function update(dt: number) {
    if (g.mode !== "drive" || g.vehicle !== "deportivo" || drive.step !== raceStep) return act.close();
    luz!.update(dt);
    market.update(dt);
    if (run.finish !== null && run.split !== null && run.branch && !result) {
      const score = scores[run.branch].save({finish:run.finish, split:run.split});
      result = {
        ...score, branch:run.branch, split:run.split, finish:run.finish,
        otherBest: scores[run.branch === "cut" ? "avenue" : "cut"].best(),
        outcome: outcome(run.finish,luzTimes.finish), attempt, spilled,
      };
      host.clear();
      g.playCue?.("calm");
      paint.hide();
      refresh();
    }
    if (!result) {
      offTime = run.wrong ? offTime + dt : 0;
      // Keep the rescue available when a thumb leaves Gas to tap it.
      stuck = underway && g.speed < 1.8 && (stuck > 1.2 || Math.max(g.input.gas, g.input.y) > .5) ? stuck+dt : 0;
      ready = offTime > .65 || stuck > 1.2;
      if (!splitShown && run.split !== null) {
        splitShown = true;
        hud.reunion(run.split, scores[run.branch!].best());
      }
      radar.avenue = run.branch ? avenue : outAvenue;
      radar.cut = run.branch ? cut : outCut;
      radar.branch = run.branch;
      radar.missed = run.wrong ? run.missed?.approach ?? courses[run.branch ?? "avenue"].gates[run.next] : undefined;
      paint.update(run);
    }
    if (lastDraw < 0 || (!result && clock-lastDraw >= .046)) {
      hud.update(run, clock, ready, result, attempt);
      lastDraw = clock;
    }
  }
  update(0);
  return {
    update, restart, recover:restore, refresh, radar,
    lead() {
      if (!result || result.outcome !== "win") return;
      act.close();
      // Opening the route as soon as the slip appears can still mean
      // 100 km/h with a right turn in 23 metres. Finish braking unless
      // the driver deliberately takes over. Resume (Q) stays unassisted.
      drive.stopAtFlag = true;
      host.enableGuidance();
      nav.setDestination({ ...sprint.start, id:"story-"+sprint.id, name:"Luz · Zócalo" });
    },
    dispose() {
      if (drive.step === raceStep) { drive.step = null; drive.stopAtFlag = false; drive.framePair = 0; }
      market.dispose();
      hud.dispose(); paint.dispose(); luz.dispose();
      if (old) nav.setDestination(old);
    },
  };
}
