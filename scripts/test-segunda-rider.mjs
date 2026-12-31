// Replay the delivery line on its real tiles, then repeat manoeuvres on a
// flat surface. Use the game driving loop and both shipped skinned bodies.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";
import { Color, DataTexture, Euler, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3 } from "three";

const src = new URL("../src/", import.meta.url);
const load = id => import(new URL(id+".ts",src));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id))
      id += existsSync(new URL(id+".ts",ctx.parentURL)) ? ".ts" : "/index.ts";
    return next(id,ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url,ctx);
    const file = new URL(url), text = readFileSync(file,"utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default "+text : transformSync(file.pathname,text).code;
    return { format:"module", shortCircuit:true, source };
  }
});
const motion = { matches:false };
globalThis.matchMedia = () => motion;
globalThis.fetch = async path => new Response(readFileSync(new URL("../public/"+path,import.meta.url)));
const { Clips, JOINT, JOINTS, newPose, poseTexture, playerLegs, loadBodies } = await load("life/people");
const { equipPlayer } = await load("life/player-kit");
const { MOTO } = await load("life/moto");
const { createRider } = await load("life/rider");
const { Car, motoRiders } = await load("drive/fleet");
const { createDriving } = await load("drive/driving");
const { vehicleOf } = await load("drive/catalog");
(await load("v2/vehicles/extra_drivable_vehicles")).registerExtraDrivableVehicles();
const { MOTO_START, DROP_OFF } = await load("turno/route");
const { createCourse, totalMetres } = await load("turno/course");
const { approachSpeed } = await load("turno/vocho");
const { World } = await load("world/collide");
const { readTile } = await load("world/terrain");
hooks.deregister();

const clips = await Clips.load(), city = new World();
for (const cx of [1,2]) for (const cz of [1,2]) city.add(await readTile({cx,cz,size:512}));
const flat = { dynamic:[], floor:()=>0, sweep:()=>1, resolve:()=>false };
const { spec,id } = vehicleOf("moto");
const kind = { id, spec, length:spec.length, width:spec.width, height:spec.height,
  front:spec.axles.front, rear:spec.axles.rear, nose:1.05, tail:-1.05, discs:[{ z:0, r:.425 }],
  head:[[.044,1.071,.645]], exhaust:[-.201,.278,-.87] };

for (const who of ["chavo","estudiante"]) {
  const { meta:body, geometry } = await loadBodies(who);
  const mesh = new Mesh(equipPlayer(geometry(body.lods[0]),body));
  const pose = newPose(), bones = poseTexture(), self = new DataTexture(new Float32Array(16),4,1);
  const at = new Float32Array(JOINTS*3), row = bones.image.data;
  const legs = playerLegs(mesh.geometry,pose,at,row);
  const input = { x:0,y:0,gas:0,brake:0,handbrake:false,lookX:0,lookY:0,zoom:0 };
  const mobile = body.woman, events = new Map();
  const g = { mode:"walk", scene:new Scene(), focus:new Vector3(), heading:0, speed:0, input,
    camera:new PerspectiveCamera(60,mobile ? 390/844 : 16/9), collider:city, chunks:{list:new Map()},
    quality:{ mobile,tier:mobile ? "low" : "high" }, firstPerson:false, photo:false,
    on(name,fn) { events.set(name,[...(events.get(name)??[]),fn]); },
    emit(name,value) { for (const fn of events.get(name)??[]) fn(value); } };
  const rider = createRider(g,body,clips.parent,mesh,bones,self,pose,at);
  g.on("mode",rider.mode);
  const bike = new Car(kind,0,"player",new Color(),.5);
  // Skip GPU batching, traffic and particles. Invoke the same rider callback.
  const driving = await createDriving(g,{
    kinds:{ moto:kind }, cars:new Set([bike]), add:()=>bike, night:()=>0,
    quads:{ begin(){}, add(){}, end(){} }, commit(dt) { motoRiders.get(g)(bike,dt); }
  },{glide:false});
  const up = new Vector3(0,1,0), q = new Quaternion(), e = new Euler();
  const lean = () => e.setFromQuaternion(q.fromArray(pose,4*JOINT.spine3),"YXZ").x;
  let hand = 0;
  function tick(hz,gas,brake,x) {
    Object.assign(input,{gas,brake,x});
    driving.update(1/hz);
    const bar = Math.max(-MOTO.handleLimit, Math.min(MOTO.handleLimit, bike.steer*MOTO.steeringRatio));
    for (const sign of [-1,1]) {
      const grip = new Vector3(sign*MOTO.gripX,MOTO.gripY,MOTO.gripZ-MOTO.barZ).applyAxisAngle(up,bar);
      grip.z += MOTO.barZ;
      const wrist = new Vector3().fromArray(at,(sign>0 ? 7 : 11)*3).multiplyScalar(body.scale);
      const palm = new Vector3(sign*.012,-.031,body.woman ? .054 : .064).applyAxisAngle(up,bar).add(wrist);
      hand = Math.max(hand,palm.distanceTo(grip));
    }
    assert(hand<.005,who+" lost a grip");
    assert.equal(self.image.data[7],g.firstPerson ? 12 : 4);
    return lean();
  }
  // Measure the actual skinned sole in world space during fork dive and roll.
  function leftSole() {
    const { position,aKind,aJoint,aWeight } = mesh.geometry.attributes;
    const point = new Vector3();
    let floor = Infinity;
    for (let i=0;i<position.count;i++) if (aKind.getX(i)===4 && position.getX(i)>0) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      point.set(0,0,0);
      for (let k=0;k<4;k++) {
        const w = aWeight.getComponent(i,k), j = aJoint.getComponent(i,k)*12;
        const mul = o => w*(row[o]*x+row[o+1]*y+row[o+2]*z+row[o+3]);
        point.x += mul(j); point.y += mul(j+4); point.z += mul(j+8);
      }
      floor = Math.min(floor,mesh.localToWorld(point).y);
    }
    return floor;
  }
  motion.matches = mobile;
  assert(g.mountMoto(MOTO_START));
  const course = createCourse(), hz = mobile ? 30 : 60;
  let distance = 0, banks = 0;
  for (let i=0;i<hz*90;i++) {
    const line = course.update(1/hz,g.focus,g.heading,g.speed,input.x);
    const d = Math.hypot(g.focus.x-DROP_OFF.x,g.focus.z-DROP_OFF.z);
    const x = line.leg<3 && line.turnIn<17 && line.turnIn>1 ? (line.leg ? -1 : 1) : 0;
    g.bikeGuide = line.control;
    if (line.leg===3) g.bikeGuide.speed = approachSpeed(line.control.speed,"parked",d,3,totalMetres-line.s,true);
    tick(hz,1,+(d<10),x);
    if (Math.abs(bike.roll)>.1 && line.leg<3) banks |= 1<<line.leg;
    assert(line.lateral<1 && city.onRoad(bike.x,bike.z));
    if (i%10===0) for (const side of [0,1]) if (side || g.speed>5)
      assert(Math.abs(legs.sole(side)*body.scale-MOTO.footboard)<.006);
    distance = line.s;
    if (d<10 && bike.speed===0) break;
  }
  assert(distance>totalMetres-11 && !bike.speed && banks===7,who+" delivery turns and stop");
  g.bikeGuide = undefined;
  g.collider = flat;

  let reversal = 0, retreat = 0, highest = 0, delay = 0;
  for (const fps of [15,30,60,120]) {
    motion.matches = mobile;
    // At rest, lowering the left hip puts the opposite grip at full reach.
    assert(g.mountMoto(MOTO_START));
    for (const x of [0,1,0,-1]) for (let i=0;i<fps*.25;i++) tick(fps,0,0,x);
    assert(Math.abs(leftSole())<.006);
    assert(g.mountMoto(MOTO_START));
    let last = 0, head = 0;
    for (let i=0;i<fps*1.4;i++) {
      const angle = tick(fps,+(i<.57*fps),0,i<fps ? 1 : -1), z = at[3*JOINT.head+2]*body.scale;
      if (i>=fps) {
        assert(Math.abs(angle-last)*fps<1.8,who+" snapped through lock");
        if (fps===60) {
          reversal = Math.max(reversal,Math.abs(angle-last));
          retreat = Math.max(retreat,Math.abs(z-head));
        }
      }
      last = angle; head = z;
    }
    // Suppress idle breathing so two consecutive replays are comparable.
    motion.matches = true;
    for (const x of [-1,0,1]) {
      let reference;
      for (const overlap of [false,true]) {
        g.firstPerson = overlap;
        assert(g.mountMoto(MOTO_START));
        const trace = [];
        const stopCase = `${who} ${fps} Hz, steer ${x}, ${overlap ? "gas + brake" : "brake"}`;
        let stopped, touch, pulling, braced;
        for (let i=0;i<fps*3.5;i++) {
          const brake = +(i>=1.7*fps);
          trace.push(tick(fps,overlap ? 1 : 1-brake,brake,i>=1.45*fps ? x : 0));
          if (x===0 && Math.abs(bike.speed-12)<.55) {
            if (brake) braced = trace.at(-1); else pulling = trace.at(-1);
          }
          // Match body.ts's longitudinal rest tolerance in m/s. Residual
          // sideways motion can reproject as 2e-19 m/s on the 30 Hz right
          // turn. Exact zero skipped the frame when the shoe touched down.
          const atRest = Math.abs(bike.speed)<1e-6;
          if (stopped===undefined && !(brake && atRest)) continue;
          assert(atRest, stopCase+" moved again while holding the brake");
          const y = leftSole();
          assert(y>-.003 && y<.03, stopCase+" sole height "+y+" m");
          if (stopped===undefined) { stopped = i; highest = Math.max(highest,y); }
          if (touch!==undefined) assert(y<.01, stopCase+" lifted the planted foot");
          else if (y<.01) touch = (i-stopped)/fps;
        }
        assert(bike.speed===0, stopCase+" did not settle to zero");
        assert(touch<.08, stopCase+" foot contact after "+touch+" s");
        if (x===0) assert(pulling-braced>.065,who+" should brace under braking at the same speed");
        delay = Math.max(delay,touch);
        if (!overlap) reference = trace;
        else assert.deepEqual(trace,reference,"held gas cancelled braking posture");
      }
    }
    g.firstPerson = false;
  }
  console.log(who,{ metres:Math.round(distance), gripMm:+(1000*hand).toFixed(2),
    reversalDegrees60:+(reversal*180/Math.PI).toFixed(2), headMm60:+(retreat*1000).toFixed(2),
    stopGapMm:+(highest*1000).toFixed(2), settlesMs:Math.round(delay*1000) });
}
