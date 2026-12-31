import type { Mesh } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import { crateMarks, createBooks } from "./books";
import { createMemo } from "./memo";
import { puller } from "./reach";
import { atStreet, spots, street, tarp } from "./site";
import { createTarps } from "./tarp";

declare module "../../core/types" {
  interface Game { bookFairBlocked?(x:number,z:number,r:number):boolean }
}

const c=Math.cos(street.heading), s=Math.sin(street.heading);
const pitch=atStreet(1.12,.13);
const points:{x:number,z:number,r:number}[]=[];
function add(u:number,v:number,r:number) {
  const {x,z}=atStreet(u,v);
  points.push({x,z,r});
}
// Follow the counter edges, leaving the gaps between stalls and the
// continuous browsing aisle open. No discs project into the carriageway.
for (const z of spots) {
  for (const v of [-1.12,-.37,.37,1.12]) add(0,z+v,.655);
  for (const v of [-1.36,-.68,0,.68,1.36]) {
    add(3.35,z+v,.445);
    add(4.63,z+v,.337);
  }
  for (const side of [-1,1]) {
    for (const x of [-tarp.half,tarp.half]) add(x,z+side*tarp.reach,.067);
    add(2.72,z+side*1.886,.09);
    add(4.73,z+side*1.8,.182);
  }
}
for (const side of [-1,1]) add(.873*side,spots[2]-.4,.044);
add(crateMarks.blue,crateMarks.z,.392);
add(crateMarks.gold,crateMarks.z,.392);
add(2.273,.93,.35); add(-2.353,9.725,.35);
add(2.443,4.98,.23); add(2.53,14.1,.23); add(-2.317,2.62,.23);
points.push({x:pitch.x,z:pitch.z,r:.315});

function occupied(x:number,z:number,r:number) {
  if (Math.abs(x-808)>11+r || Math.abs(z-949)>7+r) return false;
  for (const p of points) if ((p.x-x)**2+(p.z-z)**2<(p.r+r)**2) return true;
  return false;
}

function pavement(g:Game) {
  const owner={}, list=g.collider.dynamic, discs:typeof list=[];
  let added=false;
  function clear() {
    if (!added) return;
    for (let i=list.length-1;i>=0;i--) if (list[i].owner===owner) list.splice(i,1);
    added=false;
  }
  g.bookFairBlocked=occupied;
  return {
    update(x:number,z:number) {
      clear();
      if (g.mode!=="walk" || Math.abs(x-808)>13 || Math.abs(z-949)>10) return;
      // Only push discs the player can reach shortly. Traffic may have
      // recycled any previous entry, including its coordinates and owner.
      for (let i=0;i<points.length;i++) {
        const p=points[i];
        if ((p.x-x)**2+(p.z-z)**2>3.5**2) continue;
        if (discs[i]?.owner!==owner) discs[i]={...p,owner};
        list.push(discs[i]);
        added=true;
      }
    },
    dispose() {
      clear();
      if (g.bookFairBlocked===occupied) delete g.bookFairBlocked;
    },
  };
}

// Loading never reserves a slot or mounts art. The invitation calls this
// factory from a later, eligible roam tick, even if the pack was cached.
export async function prepareCaller(g:Game,prepareProp?:(mesh:Mesh)=>void) {
  const crowd=await cityCrowd(g), slot=turnoSlot(g,"portrait");
  return () => {
    if (crowd.mesh.getVisibleAt(slot) || g.bookFairBlocked ||
        occupied(g.focus.x,g.focus.z,g.mode==="walk" ? .36 : 1.3)) return;
    const memo=createMemo(g,crowd,slot,prepareProp);
    if (!memo) return;
    let books:ReturnType<typeof createBooks>, covers:ReturnType<typeof createTarps>;
    try {
      books=createBooks(g);
      try { covers=createTarps(g); }
      catch (error) { books.dispose(); throw error; }
    } catch (error) { memo.dispose(); throw error; }
    const actor=puller(-1), floor=pavement(g);
    let elapsed=0, angle=0, first=true;
    return {
      inWay:()=>occupied(g.focus.x,g.focus.z,1.15),
      near() {
        const {x,y,z}=g.focus, dx=x-street.x, dz=z-street.z;
        const u=c*dx-s*dz, v=s*dx+c*dz;
        // After the handoff the courier returns to the parked scooter,
        // usually on its traffic side. Include that stretch of this lane.
        const dismount=u>=-9.25 && v>=-4 && v<=11;
        return (u>=-4.5 || dismount) && u<=5.3 && v>=-7.25 && v<=17.5 && Math.abs(y-street.y)<1.55 &&
          g.collider.sweep(x,z,pitch.x,pitch.z,y+1.2)===1;
      },
      update(dt:number) {
        const {x,z}=g.focus;
        floor.update(x,z);
        elapsed+=dt;
        const dx=x-pitch.x, dz=z-pitch.z, far=dx*dx+dz*dz>22**2;
        if (!first && elapsed<(far ? .16 : .041)) return;
        // A wave to the pavement, limited to a comfortable turn. Passing
        // behind him never makes him spin around or chase the camera.
        const u=c*dx-s*dz, v=s*dx+c*dz;
        const turn=Math.max(-1.08,Math.min(1.08,Math.atan2(v,Math.max(1,-u))));
        const calm=reducedMotion();
        angle=first ? turn : angle+(turn-angle)*(1-Math.exp(-elapsed*3.4));
        actor.update(elapsed,0,0,0,tarp.height,"hello",calm);
        books.update(elapsed,true,undefined,0);
        memo.place(pitch.x,pitch.z,pitch.y,street.heading-Math.PI/2+.23+angle,actor.draw);
        elapsed=0; first=false;
      },
      dispose() {
        floor.dispose(); memo.dispose(); covers.dispose(); books.dispose();
      },
    };
  };
}
