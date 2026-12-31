// Surveyed centre lines in city metres. The third coordinate is the
// corner speed in m/s. The two roads share the grid and the run-in.
type Mark = [number, number, number?];
const grid: Mark[] = [
  [3660,-701], [3582,-712], [3556,-725,14], [3542,-741,13], [3530,-781,14],
  [3540,-861],
];
const tacuba: Mark[] = [[3544,-902,8], [3240,-944]];
const belisario: Mark[] = [
  [3556,-998], [3582,-1184,8], [3500,-1196], [3460,-1203], [3371,-1212],
  [3155,-1247,8], [3140,-1154], [3113,-965,8],
];
const reforma: Mark[] = [
  [2844,-1007], [2642,-1043], [2498,-1072], [2223,-1138], [2187,-1149,12],
  [2165,-1133,16], [2011,-1024], [1927,-979], [1849,-932], [1400,-704],
  [1360,-700,17], [1335,-689,17], [1304,-656,17], [1146,-578], [978,-493],
  [954,-484,18], [905,-470,18], [884,-456,18], [865,-441,18], [615,-314],
  [467,-240], [438,-236,14], [409,-244,12], [383,-230,12], [370,-191,12],
  [96,-55], [57,-36,0],
];
const distance = (a: Mark, b: Mark) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export type Position = { x: number; z: number };
export type Pose = Position & { heading: number };

export function build(marks: Mark[]) {
  const line = [{ x: marks[0][0], z: marks[0][1], s: 0, dx: 0, dz: 0, length: 0, speed: 30 }];
  // Trim the straights and join their tangents with quadratic bends.
  function append(x: number, z: number, speed = 30) {
    const p = line[line.length - 1];
    p.length = Math.hypot(x - p.x, z - p.z);
    p.dx = (x - p.x) / p.length;
    p.dz = (z - p.z) / p.length;
    line.push({ x, z, s: p.s + p.length, dx: 0, dz: 0, length: 0, speed });
  }
  for (let i = 1; i < marks.length - 1; i++) {
    const a = marks[i-1], b = marks[i], c = marks[i+1];
    const before = distance(a,b), after = distance(b,c);
    const trim = Math.min(14, before * .4, after * .4);
    const n = b[2] ? 8 : 3;
    for (let j = 0; j <= n; j++) {
      const u = trim * (1 - j/n) ** 2 / before, v = trim * (j/n) ** 2 / after;
      append(b[0] + (a[0]-b[0])*u + (c[0]-b[0])*v, b[1] + (a[1]-b[1])*u + (c[1]-b[1])*v, b[2]);
    }
  }
  append(...marks[marks.length - 1]);
  // Back-propagate a comfortable braking envelope through successive turns.
  for (let i = line.length - 2; i >= 0; i--) {
    const p = line[i];
    p.speed = Math.min(p.speed, Math.sqrt(line[i+1].speed ** 2 + 12 * p.length));
  }
  const end = line[line.length - 1].s;
  // Use shared normals on both sides of each join, so an offset wheel
  // track is continuous through even the tightest turn.
  const normals = line.map((p,i) => {
    const a = line[Math.max(0,i-1)], b = line[Math.min(line.length-2,i)];
    const x = a.dx + b.dx, z = a.dz + b.dz, length = Math.hypot(x,z);
    return { x: x/length, z: z/length };
  });
  function at(s: number, lane: number, out: Pose) {
    let i = 0, hi = line.length - 1;
    while (i + 1 < hi) {
      const mid = (hi+i) >> 1;
      if (line[mid].s <= s) i = mid;
      else hi = mid;
    }
    const a = line[i], b = line[i+1], d = Math.min(s - a.s, a.length);
    const n = normals[i], m = normals[i+1], t = d/a.length;
    const x = n.x + (m.x-n.x)*t, z = n.z + (m.z-n.z)*t;
    out.x = a.x + a.dx*d - z*lane;
    out.z = a.z + a.dz*d + x*lane;
    out.heading = Math.atan2(x,z);
    return Math.min(Math.sqrt(a.speed ** 2 + 9*d), Math.sqrt(b.speed ** 2 + 12*(a.length-d)));
  }
  // A player's progress is a projection of their actual position. It
  // decreases when reversing and doesn't depend on their time bonuses.
  let nearest = 0;
  function project(p: Position) {
    let best = Infinity, s = 0;
    const last = nearest;
    const search = (i: number) => {
      const a = line[i];
      const x = p.x-a.x, z = p.z-a.z;
      const d = Math.min(a.length, Math.max(0, x*a.dx + z*a.dz));
      const error = (x-a.dx*d)**2 + (z-a.dz*d)**2;
      if (error < best) { nearest = i; best = error; s = a.s + d; }
    };
    for (let i = Math.max(0,last-3); i <= Math.min(last+3,line.length-1); i++) search(i);
    if (best > 100 || Math.abs(nearest-last) === 3) {
      for (let i = 0; i < line.length; i++) search(i);
    }
    return s;
  }
  return { at, project, end };
}

const routes: ReturnType<typeof build>[] = [];
export function course(alternate: boolean) {
  return routes[+alternate] ??= build([...grid, ...alternate ? belisario : tacuba, ...reforma]);
}
