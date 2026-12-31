import type { Game, ChunkArrays } from "../core/types";
import { cityLimits } from "./city-limits";

// A projected centreline can be in a tunnel, on a bridge, or hidden inside
// a landmark. Require clear pavement and a walk all the way to the lane.
export function backToStreet(g: Game, limits = cityLimits(g)!, focus: {x:number; z:number} = g.focus) {
  const { graph, collider } = g;
  let best = Infinity, result;
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const radius of [70, 220, 520]) {
    for (const edge of graph.around(focus.x, focus.z, radius)) {
      if (edge.cls > 5 || edge.walk & 8 || !edge.walk || !(edge.fwd + edge.back)) continue;
      const near = graph.nearest(focus.x, focus.z, Math.min(radius, best + 20), e => e === edge);
      if (!near) continue;
      for (const delta of [0, 3, -3, 7, -7, 13, -13]) {
        const s = near.along + delta;
        if (s < 0 || s > edge.length) continue;
        graph.at(edge,s,p);
        if (collider.floor(p.x,p.z,.15) > .1) continue;
        for (const sign of [1,-1]) {
          if (!(edge.walk & (sign > 0 ? 1 : 2))) continue;
          const off = sign * (edge.half + 1.35), x = p.x - p.dz*off, z = p.z + p.dx*off;
          const d = Math.hypot(x-focus.x,z-focus.z);
          if (d < 2 || d >= best || !limits.contains(x,z,14,true) || Math.abs(collider.floor(x,z,.15)-.15) > .02) continue;
          if (collider.onRoad(x,z) || collider.resolve({x,z},.6,.15) || collider.dynamic.some(c => Math.hypot(c.x-x,c.z-z) < c.r+.6)) continue;
          let clear = true;
          for (let j = 0; j < Math.abs(off); j += .32) {
            const k = j/Math.abs(off);
            if (collider.resolve({x:p.x+(x-p.x)*k,z:p.z+(z-p.z)*k},.32,.15)) { clear = false; break; }
          }
          if (clear && !g.arrivals?.occupied(x,z,.55)) { best=d; result={x,z,heading:Math.atan2(p.dx,p.dz)}; }
        }
      }
    }
    if (result) return result;
  }
  return limits.street(focus, graph, true);
}

// A road graph endpoint or old save can lie several metres *inside* a
// building. The regular wall solver only sees edges within the foot radius.
// Test the packed footprints once on arrival, including courtyard holes.
export function walkSpawn(g: Game, x: number, z: number, limits = cityLimits(g)) {
  if (!limits) return {x,z};
  for (const tile of g.chunks.list.values()) {
    const a = (x-tile.x)*50, b = (z-tile.z)*50;
    if (Math.abs(a)>32768 || Math.abs(b)>32768) continue;
    const {bn,bv,bh,bho,bhi,bhv} = tile.data as ChunkArrays & {bho?:Uint32Array;bhi?:Uint32Array;bhv?:Int16Array};
    const inside = (v:Int16Array,start:number,end:number) => {
      let odd = false;
      for (let i=start,j=end-1; i<end; j=i++) {
        const x0=v[2*j], z0=v[2*j+1], x1=v[2*i], z1=v[2*i+1];
        if ((z0>b)!==(z1>b) && a<x0+(x1-x0)*(b-z0)/(z1-z0)) odd=!odd;
      }
      return odd;
    };
    let at=0;
    for (let i=0; i<bn.length; i++) {
      const start=at; at+=bn[i];
      if (bh[i]<18 || !inside(bv,start,at)) continue;
      let court=false;
      if (bho && bhi && bhv) for (let j=bho[i];j<bho[i+1];j++)
        if (inside(bhv,bhi[j],bhi[j+1])) { court=true; break; }
      if (!court) return backToStreet(g,limits,{x,z});
    }
  }
  return {x,z};
}
