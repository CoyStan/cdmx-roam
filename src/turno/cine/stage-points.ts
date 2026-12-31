// Cine Ópera uses the baked San Rafael pivot. Coordinates on this pavement
// are relative to the centre of the sheet at ground level. +Z faces the
// street, +X is the audience's right. All heights are above the pavement.
export const stageYaw = -286 * Math.PI / 180;
const c = Math.cos(stageYaw), s = Math.sin(stageYaw);

export function stagePoint(x:number, y:number, z:number) {
  const u = x - 5.10, v = z + 37.55;
  return { x:885.74 + c*u + s*v, y:.15 + y, z:-1488.16 - s*u + c*v };
}

export const stageScreen = { ...stagePoint(0,2.95,0), heading:stageYaw, width:5.12, height:2.88 };

// The middle brass mullion on the closed kiosk ends at v=38.66. The
// outside print hangs 4 cm in front of it, above the projecting counter.
export const stagePoster = { ...stagePoint(5.10,2.32,1.15), heading:stageYaw, width:.82, height:1.23 };

function mark(x:number,z:number,yaw=0,seat=0) {
  return { ...stagePoint(x,0,z), heading:stageYaw + Math.PI + yaw, seat };
}

// The hips of seated actors are over the centre of the cushion. Their
// root stays at ground level. Seat measures the cushion top above it.
export const stageActors = {
  tere:mark(-.44,3.35,0,.45),
  maru:mark(.44,3.35,0,.45),
  player:mark(-1.41,3.37,-.20),
  left:mark(-2.76,4.36,-.42),
  right:mark(2.84,4.46,.41),
  operator:mark(-1.12,5.54,-.53),
  clerk:mark(4.95,2.08,-Math.PI),
  buyer:mark(4.95,3.69),
};

export const foldingRow = [
  [-2.00,4.61,-.28], [-1.10,4.52,-.15],
  [1.12,4.53,.12], [2.01,4.59,.31],
] as const;
export const stageSeats = foldingRow.map(([x,z,yaw])=>mark(x,z,yaw,.45));
