import { reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import { wetness } from "../sky/wet";
import type { Car, Fleet } from "./fleet";
import { QUAD } from "./quads";

// Tyre spray and disturbed jacaranda blossoms share the vehicle batch.
// In particular, these particles must not consume the traffic RNG or
// create a new mesh, a new listener or a new array per animation frame.
export function createWake(g: Game, fleet: Fleet, blossoms?: (x:number, z:number) => number) {
  const small = g.quality.mobile || g.quality.tier === "low";
  const capacity = small ? 36 : 80;
  const particles = Array.from({length:capacity}, () => ({
    x:0, y:0, z:0, vx:0, vy:0, vz:0, t:0, life:0, radius:0, spin:0, shade:0, wet:false,
  }));
  let seed = 90331, cursor = 0, amount = 0, count = 0, side = 1;
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
  function clear() { cursor = amount = count = 0; }
  function update(dt: number, car: Car | null, slip: number) {
    if (g.mode === "title" || g.firstPerson || reducedMotion() || g.photo) {
      if (count) clear();
      return;
    }
    const {x,y,z} = g.focus, speed = g.speed;
    const walking = !car;
    const bicycle = car && (car.kind.id === "ecobici" || car.kind.spec.motorcycle);
    const damp = wetness.value;
    if (speed > (walking ? 3.9 : 5) && dt>0) {
      const dx = Math.sin(g.heading), dz = Math.cos(g.heading);
      const width = walking ? .17 : !bicycle ? car.kind.width*.42 : .14;
      const rear = car ? car.kind.rear : -.12;
      const cx = x+dx*rear, cz = z+dz*rear;
      const flowers = (blossoms?.(cx,cz) ?? 0)*(1-damp);
      const spray = walking ? 0 : damp*Math.min(1,(speed-5)/17);
      const weight = flowers+spray;
      const slide = Math.min(1,Math.abs(slip)*3);
      const scale = walking ? .65 : bicycle ? 1 : 1.25;
      const rate = (small ? .62 : 1)*scale*weight*(2.1+2.3*slide+2*spray);
      amount += Math.min(12,dt*Math.min(42,speed)*rate);
      while (amount>=1) {
        --amount;
        side = -side;
        const p = particles[cursor];
        cursor = (cursor+1)%capacity;
        if (count<capacity) ++count;
        const along = -.2 + dt*speed*random();
        const edge = side*(width+.18*random());
        const wet = p.wet = spray>0 && random()*weight<spray;
        const kick = Math.min(1,speed/22);
        const lateral = side*(.48 + random()*(.86+kick*1.8+slide));
        const drift = (random()*.27-.06)*speed;
        p.x = cx-dx*along-dz*edge;
        p.y = y+.065;
        p.z = cz-dz*along+dx*edge;
        p.vx = dx*drift-dz*lateral;
        p.vz = dz*drift+dx*lateral;
        p.vy = wet ? .48 + random()*1.25 : (.78+random()*1.55)*(.65+kick+.34*slide);
        p.spin = (random()*2-1)*14;
        p.shade = .57+random()*.43;
        p.life = wet ? .19+.18*random() : .61+.62*random();
        p.t = 0;
        p.radius = (wet ? .27 : .068) * (.78+.64*random());
      }
    }
    if (!count) return;
    const light = 1-.79*fleet.night();
    let visible = 0;
    for (let i=0; i<count; i++) {
      const p = particles[i], t = p.t += dt;
      if (t>=p.life || Math.abs(p.x-x)>60 || Math.abs(p.z-z)>60) continue;
      ++visible;
      const progress = t/p.life;
      const reach = t*(1-progress*.43);
      const px = p.x + p.vx*reach, pz = p.z + p.vz*reach;
      const turn = p.spin*(.4+t);
      const shade = light*p.shade;
      if (p.wet) {
        const r = p.radius*(.43+progress*2.4);
        const opacity = .26*(1-progress), tint = shade*opacity;
        fleet.quads.add(QUAD.SMOKE,px,p.y+t*p.vy,pz,r*1.52,r,turn*.12,
          .51*tint,.66*tint,.78*tint,opacity);
      } else {
        const py = p.y + t*p.vy*(1-progress);
        const opacity = Math.min(.95,(1-progress)*3.8);
        const width = p.radius*(.28+.72*Math.abs(Math.cos(turn)));
        fleet.quads.add(QUAD.PETAL,px,py,pz,width,p.radius*1.7,turn,
          .49*shade*opacity,.245*shade*opacity,.92*shade*opacity,opacity);
      }
    }
    if (!visible) clear();
  }
  return { clear, update };
}
