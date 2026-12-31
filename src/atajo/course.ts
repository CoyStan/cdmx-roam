import { build, type Pose, type Position } from "../v2/missions/course.ts";

export type Branch = "avenue" | "cut";
export type Turn = Position & { s: number; direction: "left" | "right"; street: string };
export type Gate = Pose & {
  approach: Pose;
  s: number;
  half: number;
  kind: "grid" | "branch" | "route" | "reunion" | "finish";
  direction: Turn["direction"] | "straight";
  street: string;
};
export type Course = ReturnType<typeof build> & {
  forkS: number;
  reunionS: number;
  turns: readonly Turn[];
  gates: readonly Gate[];
};

// Eastbound from Orizaba, then home on its northbound carriageway.
// Junctions are the actual intersections of the directed road graph.
export const START: Pose = { x: 885, z: 1324.707, heading: 1.777148 };
export const FORK: Position = { x: 1041.790, z: 1291.886 };
export const REUNION: Position = { x: 1362.556, z: 1448.574 };
export const FINISH: Pose = { x: 931.4674, z: 1366, heading: -2.915884 };
const east = { x: 1381.547, z: 1222.526 };
const chiapas = { x: 1091.498, z: 1506.110 };
const coahuila = { x: 1353.035, z: 1564.244 };
const orizaba = { x: 995.399, z: 1637.888 };

// The short tangents after the two narrow turns keep the inside tyres
// clear of the kerbs even with two cars running alongside each other.
type Mark = [number, number, number?];
const mark = (p: Position, speed?: number): Mark => [p.x, p.z, speed];
const avenue: Mark[] = [
  mark(FORK), mark(east, 10), [1372.17,1320.45], [1364.32,1412.15], mark(REUNION),
];
const cut: Mark[] = [
  mark(FORK, 11), mark(chiapas, 9.5), [1118.75,1499.69], [1218.47,1477.02], mark(REUNION, 10),
];
const home: Mark[] = [
  mark(coahuila, 10), [1172.47,1605.41], [1118.04,1615.95], mark(orizaba, 9.5),
  [989.03,1610.62], [970.34,1530.53], [935.666,1384.285], mark(FINISH),
];
// After the flag leave 120 m to brake, edging left past the projecting
// wall. This crosses the starting straight, so keep it out of project().
const runoff = build([mark(FINISH), [920.29,1317.31], [912.66,1292.58], [911.04,1284.6], [903.4,1248.6]]);

function make(shortcut: boolean): Course {
  const line = build([mark(START), ...(shortcut ? cut : avenue), ...home]);
  function at(s: number, lane: number, out: Pose) {
    return s > line.end ? runoff.at(s - line.end, lane, out) : line.at(s, lane, out);
  }
  const forkS = line.project(FORK);
  // Wait until the two lines are parallel. Both cars cross the same
  // transverse stripe 23 m south of the turn, even on different routes.
  const reunionS = line.project({ x: 1360.67, z: 1471.50 });
  const turns: Turn[] = [];
  const gates: Gate[] = [];
  function turn(p: Position, direction: Turn["direction"], street: string) {
    turns.push({ ...p, s: line.project(p), direction, street });
  }
  function gate(s: number, kind: Gate["kind"], direction: Gate["direction"], street: string, half = 7.5) {
    const approach = { ...START };
    line.at(s - 16, 0, approach);
    const g = { s, kind, direction, street, half, approach, x: 0, z: 0, heading: 0 };
    // Use the road tangent here. The interpolated car heading still
    // carries a little steering out of the preceding bend.
    line.at(s - 1, 0, g);
    const { x, z } = g;
    line.at(s, 0, g);
    g.heading = Math.atan2(g.x - x, g.z - z);
    gates.push(g);
  }
  // Put checks beyond turn exits so a wide entry or a cut apex counts.
  // Keep the finish narrow enough to exclude the opposite carriageway.
  gate(65, "grid", "straight", "Querétaro");
  if (shortcut) {
    turn(FORK, "right", "Córdoba");
    gate(forkS + 21, "branch", "right", "Córdoba");
    turn(chiapas, "left", "Chiapas");
    gate(line.project(chiapas) + 24, "route", "left", "Chiapas", 5.7);
    turn(REUNION, "right", "Cuauhtémoc");
  } else {
    gate(forkS + 18, "branch", "straight", "Querétaro");
    turn(east, "right", "Cuauhtémoc");
    gate(line.project(east) + 24, "route", "right", "Cuauhtémoc");
  }
  gate(reunionS, "reunion", shortcut ? "right" : "straight", "Cuauhtémoc");
  turn(coahuila, "right", "Coahuila");
  gate(line.project(coahuila) + 24, "route", "right", "Coahuila");
  turn(orizaba, "right", "Orizaba");
  gate(line.project(orizaba) + 24, "route", "right", "Orizaba", 5.4);
  gate(line.end, "finish", "straight", "Orizaba", 5.4);
  return { ...line, at, forkS, reunionS, turns, gates };
}

export const courses: Record<Branch, Course> = { avenue: make(false), cut: make(true) };
