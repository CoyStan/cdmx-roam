// Small hand props share the street batch. Only solve the wrist for the
// handful of nearby people using one, with the same clips as their skin.
import type { Game } from "../../core/types";
import type { Crowd, Role } from "../../life/crowd";
import { JOINTS, newPose, solve } from "../../life/people";
import { Piece, type Batch } from "./batch";

type Walker = {
  on: boolean; x: number; y: number; z: number; heading: number; size: number; width: number;
  who: number; frame: number; role: Role; from: Role; old: number; mix: number;
  chore?: "bag" | "dog" | "sweep"; pet?: {x:number;z:number;angle:number;stride:number};
};
const pose = newPose(), joints = new Float32Array(JOINTS*3), bones = new Float32Array(JOINTS*12);
const draws = new WeakMap<Game, (batch:Batch)=>void>();
export function errands(g: Game, batch: Batch) { draws.get(g)?.(batch); }

export function handProps(models: Map<string,Piece>) {
  models.set("mandado", new Piece().box(0,-.245,0,.16,.28,.31,0x1a9891)
    .box(0,-.22,0,.165,.06,.315,0xffce52)
    .pipe([[0,-.13,-.1],[0,0,0],[0,-.13,.1]],.014,.014,5,0x16413d));
  models.set("escoba",new Piece().box(0,.055,0,.37,.11,.085,0xdbab57)
    .box(0,.125,0,.39,.05,.095,0xe43d30));
  models.set("handle",new Piece().pipe([[0,0,0],[0,1,0]],.016,.016,6,0x9f5528));
  models.set("leash",new Piece().pipe([[0,0,0],[0,1,0]],.011,.011,5,0xc32639));
}

export function carry(g: Game, crowd: Crowd, people: Walker[]) {
  draws.set(g, batch => {
    const shot = g.portraitSpace ?? g.audienceSpace;
    for(const p of people) {
      if(!p.on || !p.chore || (p.x-g.focus.x)**2+(p.z-g.focus.z)**2>32**2) continue;
      // The crowd hides passers-by inside the portrait. Their belongings
      // are in a separate batch, including the full span of a dog's lead.
      if (shot && ((p.x-shot.x)**2+(p.z-shot.z)**2 <= shot.radiusSq ||
          (p.chore === "dog" && p.pet && (p.pet.x-shot.x)**2+(p.pet.z-shot.z)**2 <= shot.radiusSq))) continue;
      const body=crowd.bodies[p.who], prefix=body.woman?"f-":"";
      const clip=(role:Role)=>role==="cook"?role:prefix+role;
      crowd.clips.sample(clip(p.role),p.frame,pose);
      if(p.mix) crowd.clips.sample(clip(p.from),p.old,pose,p.mix*p.mix*(3-2*p.mix));
      solve(body,crowd.clips.parent,pose,bones,0,joints);
      const a=p.heading, s=Math.sin(a), c=Math.cos(a);
      const u=joints[33]*p.size*p.width, v=joints[35]*p.size;
      const hx=p.x+c*u+s*v, hy=p.y+joints[34]*p.size-.04, hz=p.z-s*u+c*v;
      if(p.chore==="bag") {
        batch.put("mandado",hx,hy,hz,a);
        continue;
      }
      const dog=p.chore==="dog", pet=p.pet;
      if(dog && (!pet || batch.count+14>batch.mesh.maxInstanceCount)) continue;
      const arc=.36*Math.sin(p.frame*.19);
      let x=p.x+c*arc+s*.59, z=p.z-s*arc+c*.59, y=p.y+.12;
      if(dog && pet) {
        x=pet.x; z=pet.z; y=g.collider.floor(x,z,p.y)+.34;
        const h=pet.angle, sin=Math.sin(h), cos=Math.cos(h), k=.77, step=Math.sin(pet.stride);
        batch.put("canela",x,y,z,h,k,k,k);
        batch.put("canela.head",x+sin*.15,y,z+cos*.15,h,k,k,k,.1);
        for(const side of [-1,1]) {
          batch.put("canela.ear",x+cos*side*.07+sin*.3,y+.19,z-sin*side*.07+cos*.3,h,k,k,k);
          for(const end of [-1,1]) {
            const dx=side*.07, dz=end*.15;
            batch.put("canela.leg",x+cos*dx+sin*dz,y,z-sin*dx+cos*dz,h,k,.31,k,side*end*.34*step);
          }
        }
        batch.put("canela.tail",x-sin*.22,y+.04,z-cos*.22,h+.4*step,k,k,k);
        x+=sin*.2; z+=cos*.2; y+=.08;
      } else batch.put("escoba",x,p.y,z,a);
      const dx=hx-x, dy=hy-y, dz=hz-z, run=Math.hypot(dx,dz);
      batch.put(dog?"leash":"handle",x,y,z,Math.atan2(dx,dz),1,Math.hypot(run,dy)+(dog?0:.32),1,Math.atan2(run,dy));
    }
  });
}
