import { BatchedMesh, Group, Matrix4, Mesh, type Texture } from "three";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial, halos, pools, type Swarm } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";
import { projection } from "./stage-light";
import { foldingRow, stagePoint, stageYaw } from "./stage-points";
import { dial, hub, machine, pointer, spool } from "./stage-projector";
import { brass, ink, outside, type Vec } from "./stage-set";
import { typeplate } from "./stage-type";

export { stageActors, stagePoint, stagePoster, stageScreen, stageSeats, stageYaw } from "./stage-points";

function movingParts(material:ReturnType<typeof furnitureMaterial>,small:boolean) {
  // Both pulleys and the top batten travel up the guide poles together.
  const rod=new Kit().pipe([[-2.84,0,0],[2.84,0,0]],.033,.033,8,ink,CAT.METAL);
  for(const side of [-1,1]) rod.box(side*2.834,0,-.024,.111,.16,.14,brass,CAT.METAL);
  const items=[spool(small),pointer(),rod.geometry()];
  const batch=new BatchedMesh(4,items.reduce((n,g)=>n+g.getAttribute("position").count,0),
    items.reduce((n,g)=>n+g.index!.count,0),material);
  const [reel,needle,batten]=items.map(geometry=>{
    const id=batch.addGeometry(geometry);
    geometry.dispose();
    return id;
  });
  const feed=batch.addInstance(reel),take=batch.addInstance(reel);
  const mark=batch.addInstance(needle),roller=batch.addInstance(batten);
  batch.frustumCulled=batch.perObjectFrustumCulled=batch.sortObjects=false;
  batch.name="Ópera · Carretes, enfoque y listón";
  const m=new Matrix4();
  let angle=0, lastHeight=-1, lastFocus=-1;
  function focus(value:number) {
    if (value===lastFocus) return;
    lastFocus=value;
    batch.setMatrixAt(mark,m.makeRotationZ((.5-value)*2.27).setPosition(0,dial.y,dial.z+.008));
  }
  function spin(dt:number) {
    angle+=dt;
    batch.setMatrixAt(feed,m.makeRotationZ(.44+.93*angle).setPosition(-hub.x,hub.y,hub.z));
    batch.setMatrixAt(take,m.makeRotationZ(.06+1.18*angle).setPosition(hub.x,hub.y,hub.z));
  }
  function lift(y:number) {
    if (y===lastHeight) return;
    lastHeight=y;
    batch.setMatrixAt(roller,m.makeTranslation(0,y,0));
  }
  focus(.5); spin(0);
  return {batch,spin,lift,focus};
}

export function createStage(g:Game,film:Texture) {
  const small=g.quality.mobile || g.quality.tier==="low",origin=stagePoint(0,0,0);
  const stage=new Group(),set=new Group();
  stage.name="Función corrida · Cine Ópera";
  set.position.set(origin.x,origin.y,origin.z);
  set.rotation.y=stageYaw;
  stage.add(set);
  const k=new Kit(),lights:Vec[]=[];
  outside(k,small,lights); machine(k);
  const material=furnitureMaterial(),platform=new Mesh(k.geometry(),material);
  platform.receiveShadow=true;
  platform.castShadow=!small && g.quality.tier==="high";
  platform.name="San Rafael · Velada en la banqueta";
  const motion=movingParts(material,small);
  const print=typeplate(small),cloth=projection(film,small);
  const shade=contactShadows();
  shade.begin();
  for(const s of [-1,1]) {
    shade.put(s*2.84,0,0,0,.66,1.26);
    shade.put(s*3.34,0,2.01,0,.83,.72);
    shade.put(s*.44,0,3.35,0,.96,.9);
  }
  for(const [x,z,yaw] of foldingRow) shade.put(x,0,z,yaw,.83,.76);
  shade.put(0,0,5.56,0,1.85,1.26);
  shade.put(4.95,0,2.76,0,2.31,1.04);
  set.add(platform,print.mesh,cloth.mesh,cloth.shaft,motion.batch,shade.mesh);

  // Furniture swarms take world positions. Share two draws across all
  // the festoon bulbs, the ticket window and the lights on the pavement.
  const glows:Swarm[]=[];
  if (!small) {
    const light=halos(lights.length+1),pool=pools(3);
    for(const a of lights) {
      const {x,y,z}=stagePoint(...a);
      light.push(x,y,z,.51,.82,.46,.15,3);
    }
    const booth=stagePoint(4.95,.94,3.14);
    light.push(booth.x,booth.y,booth.z,.51,.52,.26,.084,3);
    for(const [a,b,w,d] of [[0,1.52,4.3,2.2],[0,4.24,2.95,2.1],[4.95,3.29,1.9,1.28]]) {
      const {x,y,z}=stagePoint(a,.009,b);
      pool.push(x,y,z,stageYaw,w,d,.48,3);
    }
    glows.push(light,pool);
    for(const glow of glows) { glow.end(); stage.add(glow.mesh); }
  }
  for (const part of [stage,set,platform,print.mesh,shade.mesh,motion.batch]) {
    part.updateMatrix(); part.matrixAutoUpdate=false;
  }
  g.scene.add(stage);
  let elapsed=0,dead=false;
  function update(dt:number,open:number,speed:number,calm:boolean) {
    if(dead) return;
    if (!calm && !g.paused) {
      const step=Math.min(.12,Math.max(0,dt));
      elapsed+=step;
      if (speed>0 && step>0) motion.spin(step*speed);
    }
    motion.lift(cloth.pose(Math.min(1,Math.max(0,open)),speed,elapsed));
  }
  update(0,0,0,true);
  return {update,focus(value:number) {
    if (!dead) motion.focus(Math.min(1,Math.max(0,value)));
  },dispose() {
    if (dead) return;
    dead=true; stage.removeFromParent();
    motion.batch.dispose(); platform.geometry.dispose(); material.dispose();
    print.dispose(); cloth.dispose();
    shade.mesh.geometry.dispose(); shade.mesh.material.dispose(); shade.mesh.dispose();
    for (const glow of glows) {
      glow.mesh.geometry.dispose(); glow.mesh.material.dispose();
    }
  }};
}
