// Test rider for repeatable laps with the real driving system. This file
// isn't imported by the game. It can move only through gas, brake and X.
const unit = n => Math.max(0, Math.min(1, n));
export function pedals(g, line, sample, distance, parked, following) {
  const aim = {}, v = g.speed, radius = Math.min(10, 4.1 + .25*v);
  sample(line.s + radius, aim);
  const angle = g.heading - Math.atan2(aim.x-g.focus.x, aim.z-g.focus.z);
  const x = Math.max(-1,Math.min(1, .172*v*Math.max(3.2,v)*Math.sin(angle)/radius));
  let target = 25.5;
  if (line.leg < 3) target = Math.min(target,Math.sqrt(62+17*Math.max(0,line.turnIn-13)));
  if (line.leg === 3 && following) target = Math.min(target,
    Math.max(3, 6 + (distance-8)*1.45), Math.sqrt(5+15*Math.max(0,line.turnIn-10)));
  if (parked) {
    if (distance < 10) return { gas:0, brake:1, x:0 };
    target = Math.min(target, Math.sqrt(6 + 10*Math.max(0,distance-13)));
  }
  return {gas:unit(.1+.55*(target-v)),brake:unit(.28*(v-target)),x};
}
