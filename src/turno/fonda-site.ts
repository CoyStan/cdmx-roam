import type { Game } from "../core/types";

// The opening corner on Orizaba, 6.7 m right and 2.5 m ahead of the
// rider. The shop on the corner starts 1.37 m behind the cart.
export const FONDA = { x: 928.706, z: 1324.036, heading: -1.2 };
const s = Math.sin(FONDA.heading), c = Math.cos(FONDA.heading);
const active = new WeakSet<Game>();
export function fromCart(u: number, v: number) {
  return { x: FONDA.x + u*c + v*s, z: FONDA.z - u*s + v*c };
}

// Pedestrians have their own path finder, independent of traffic discs.
export function fondaBlocked(g: Game, x: number, z: number, r: number) {
  const dx = x - FONDA.x, dz = z - FONDA.z;
  if (Math.abs(dx) > 2 + r || Math.abs(dz) > 2 + r || !active.has(g)) return false;
  return Math.abs(dx*c - dz*s) < 1.64 + r && Math.abs(dx*s + dz*c) < .79 + r;
}

export function cartContacts(g: Game) {
  const owner = {}, list = g.collider.dynamic;
  const points = [-1.15, -.39, .39, 1.15].map(u => fromCart(u, .04));
  const discs: Game["collider"]["dynamic"] = [];
  active.add(g);
  let close = false;
  function clear() {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].owner === owner) list.splice(i, 1);
  }
  function update() {
    const dx = g.focus.x - FONDA.x, dz = g.focus.z - FONDA.z;
    if (dx*dx + dz*dz > 14*14) {
      if (close) clear();
      close = false;
      return;
    }
    close = true;
    // Traffic rewrites the prefix each tick, sometimes taking ownership
    // of a former stand disc. Reuse only entries it did not claim.
    if (discs[0]?.owner === owner && list.includes(discs[0])) return;
    for (let i = 0; i < points.length; i++) {
      if (discs[i]?.owner !== owner) discs[i] = { ...points[i], owner, r: .76 };
      list.push(discs[i]);
    }
  }
  update();
  return { update, dispose() { clear(); active.delete(g); } };
}
