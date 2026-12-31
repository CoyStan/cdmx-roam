import { courses, START, type Branch, type Course, type Gate } from "./course.ts";
import type { Position } from "../v2/missions/course.ts";

export type Run = Position & {
  elapsed: number;
  branch: Branch | null;
  next: number;
  split: number | null;
  finish: number | null;
  wrong: boolean;
  retreat: number;
  missed: Gate | null;
  s: number;
};

export function createRun(p: Position = START): Run {
  return { x: p.x, z: p.z, elapsed: 0, branch: null, next: 0,
    split: null, finish: null, wrong: false, retreat: 0, missed: null, s: 0 };
}

export function recoveryPose(run: Readonly<Run>, safe: number) {
  const road = courses[run.branch ?? "avenue"];
  const last = road.gates[run.next-1];
  // An offset lane can fall just short of the stripe at the same s.
  // Land beyond an earned fork so reversing can undo that choice.
  const floor = last?.kind === "branch" ? last.s + .5 : last?.s ?? 0;
  let s = Math.max(floor, safe-63);
  if (run.branch === "avenue" && s > 273 && s < 395) s = 273;
  const pose = { ...START, s };
  road.at(s,-1.15,pose);
  return pose;
}

// Fraction of the physics step at which the centre of the car crossed
// the stripe. Reversing, moving along the stripe and missing its ends
// all leave the gate available for a second approach.
function crossing(g: Gate, a: Position, b: Position) {
  const dx = Math.sin(g.heading), dz = Math.cos(g.heading);
  const from = (a.x-g.x)*dx + (a.z-g.z)*dz;
  const to = (b.x-g.x)*dx + (b.z-g.z)*dz;
  if (from >= 0 || to < 0) return -1;
  const sideways = (b.z-a.z)*dx - (b.x-a.x)*dz;
  if (to-from < .1 * Math.abs(sideways)) return -1;
  const t = from / (from-to);
  const x = a.x-g.x + (b.x-a.x)*t, z = a.z-g.z + (b.z-a.z)*t;
  return Math.abs(z*dx - x*dz) <= g.half ? t : -1;
}

const sample = { ...START };
function errorSq(course: Course, s: number, p: Position) {
  course.at(s, 0, sample);
  return (p.x-sample.x)**2 + (p.z-sample.z)**2;
}

// Projection drives cues only. Keep guiding a missed turn back to its
// exit gate even if the car finds a later part of the course.
function guide(run: Run) {
  let road = courses[run.branch ?? "avenue"];
  let next = road.gates[run.next];
  let s = road.project(run);
  let distanceSq = errorSq(road, s, run);
  if (!run.branch && next.kind === "branch") {
    const cut = courses.cut.project(run);
    const other = errorSq(courses.cut, cut, run);
    if (other < distanceSq) {
      road = courses.cut;
      next = road.gates[run.next];
      distanceSq = other;
      s = cut;
    }
  }
  const previous = road.gates[run.next-1]?.s ?? 0;
  // Guide a missed stripe from its approach side. A backwards crossing
  // shouldn't advance the cue to the finish or clear the recovery button.
  if (s > next.s + .15 || s === road.end) run.missed = next;
  else if (run.missed !== next || s < next.s - 13) run.missed = null;

  // Measure actual movement along the street. Let a driver back up to
  // switch branches at Córdoba or make a short three-point correction.
  const here = Math.min(s, next.s);
  const atFork = run.next <= 2 && Math.abs(s - road.forkS) < 47;
  run.retreat = atFork ? 0 : Math.min(6, Math.max(0,run.retreat + run.s - here));
  run.s = here;
  run.wrong = !!run.missed || run.retreat > 4 || distanceSq > 12**2 || s < previous - 12;
}

/** Call after each driving step with the same unpaused simulation clock
 * as Luz. Movement across a reset or a stationary clock earns no gate. */
export function advanceRun(run: Run, p: Position, elapsedSeconds: number) {
  if (run.finish !== null || !Number.isFinite(elapsedSeconds) || elapsedSeconds <= run.elapsed ||
      !Number.isFinite(p.x) || !Number.isFinite(p.z)) return run;
  const dt = elapsedSeconds - run.elapsed, oldGate = run.next;
  const travelSq = (p.x-run.x)**2 + (p.z-run.z)**2;
  // Even a 15 Hz sample at full speed moves under five metres. The
  // tolerance includes a collision correction but never spans two gates.
  if (travelSq <= Math.min(12, 90*dt+1.5)**2) {
    const road = courses[run.branch ?? "avenue"];
    const gate = road.gates[run.next];
    const last = road.gates[run.next-1];
    if (last?.kind === "branch" && crossing(last, p, run) >= 0) {
      // A driver who overshot Córdoba can back up and take Luz's turn.
      run.branch = null;
      run.next--;
    } else {
      const t = crossing(gate, run, p);
      if (t >= 0) {
        if (gate.kind === "branch") run.branch = "avenue";
        if (gate.kind === "reunion") run.split = run.elapsed + t*dt;
        if (gate.kind === "finish") run.finish = run.elapsed + t*dt;
        run.next++;
      } else if (gate.kind === "branch" && crossing(courses.cut.gates[run.next], run, p) >= 0) {
        run.branch = "cut";
        run.next++;
      }
    }
  }
  if (oldGate !== run.next) {
    run.retreat = 0;
    run.missed = null;
  }
  run.x = p.x;
  run.z = p.z;
  run.elapsed = elapsedSeconds;
  if (run.finish === null) guide(run);
  else { run.s = courses[run.branch!].end; run.wrong = false; }
  return run;
}

/** Judge ties at the same hundredth shown at the finish. */
export function outcome(playerSeconds: number, luzSeconds: number) {
  const diff = Math.round(playerSeconds * 100) - Math.round(luzSeconds * 100);
  return diff < 0 ? "win" : diff > 0 ? "loss" : "tie";
}
