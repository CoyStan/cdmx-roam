// Real cabin geometry and gauges. Only the two-dimensional print surface
// stands in for the browser. No renderer or timing fixtures.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";
import { PerspectiveCamera, Raycaster, Scene, Vector3 } from "three";

const src = new URL("../src/",import.meta.url);
const hooks = registerHooks({
  resolve(id,ctx,next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !id.endsWith(".ts") && !id.endsWith(".json")) id += ".ts";
    return next(id,ctx);
  },
  load(url,ctx,next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url,ctx);
    const file = new URL(url);
    const text = readFileSync(file,"utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = name => name"
      : url.endsWith(".json") ? "export default "+text : transformSync(file.pathname,text).code;
    return { format: "module", shortCircuit: true, source };
  }
});
const { createCockpit } = await import("../src/drive/cockpit.ts");
const { createChase } = await import("../src/drive/chase.ts");
const { createBody, advance, STEP } = await import("../src/drive/body.ts");
const { filterControls } = await import("../src/drive/response.ts");
const { vehicleOf } = await import("../src/drive/catalog.ts");
let sheets = 0;
globalThis.document = {
  createElement(tag) {
    assert.equal(tag,"canvas");
    sheets++;
    const c = { fillText(){}, fillRect(){}, save(){}, restore(){}, rotate(){}, translate(){},
      beginPath(){}, arc(){}, fill(){}, stroke(){}, lineTo(){}, moveTo(){} };
    return { getContext: () => c };
  },
};

const g = { scene:new Scene(), mode:"drive", firstPerson:true, vehicle:"deportivo" };
const d = { rpm:.02, gear:1, speedKmh:0 };
const cockpit = createCockpit(g,d);
const car = { state:"player", kind:{id:g.vehicle,spec:{idle:950,red:7600}}, speed:0, steer:0,
  heading:0, pitch:0, roll:0, x:0, y:0, z:0, heave:0 };
function tick(override=false) {
  const point = cockpit.eye(car);
  cockpit.paint(1/60,override);
  g.scene.updateMatrixWorld(true);
  return point;
}
// Let the actual lazy load settle before testing geometry.
const waiting = tick();
const { createInterior, interiorEye } = await import("../src/drive/interior.ts");
await new Promise(resolve=>setImmediate(resolve));
hooks.deregister();

test("the seat has a full bulkhead at both front tyres",()=>{
  assert(waiting[2]>1, "Fallback must be above the bonnet while loading");
  const eye = new Vector3(...tick()), [root] = g.scene.children;
  assert.equal(root.name,"Deportivo · interior");
  assert.equal(root.children.length,3);
  assert.equal(sheets,1);
  const ray = new Raycaster();
  ray.near=.25;
  for (const side of [-1,1]) for (const across of [.70,.82,.94]) {
    for (const z of [1.10,1.4,1.7]) for (const y of [.19,.34,.58,.68]) {
      const vector = new Vector3(across*side,y,z).sub(eye);
      ray.far=vector.length();
      ray.set(eye,vector.normalize());
      assert(ray.intersectObject(root,true).length>0, "Open wheel well "+[side,across,y,z]);
    }
  }
  const road = new Vector3(.35,0,16).sub(eye);
  ray.far=road.length();ray.set(eye,road.normalize());
  assert.equal(ray.intersectObject(root,true).length,0,"Instrument hood obscures the road");
});

test("wheel and speed follow the car, rev needle and gear follow drive, no canvas uploads",()=>{
  const [root] = g.scene.children, [,wheel,meter]=root.children;
  const {uv,position}=meter.geometry.attributes, before=position.array.slice(-12);
  const texture=meter.material.map, version=texture.version;
  const glyph=i=>Math.round(uv.getX(4+i*4)*512/40);
  const read=()=>[0,1,2,3].map(glyph);
  assert.deepEqual(read(),[1,11,11,0]);
  Object.assign(d,{speedKmh:127.8,gear:4,rpm:.84});
  car.steer=.25;
  tick();
  assert.deepEqual(read(),[4,1,2,8]);
  assert(Math.abs(wheel.rotation.z)>.5);
  assert.notDeepEqual(position.array.slice(-12),before);
  const last=position.version;
  for (let i=0; i<200; i++) tick();
  assert.equal(position.version,last);
  assert.equal(version,texture.version);
  assert.equal(sheets,1);
  Object.assign(d,{speedKmh:9.2,gear:-1,rpm:.14});
  tick();
  assert.deepEqual(read(),[10,11,11,9]);
});

test("tour, portrait and camera changes hide the fittings and release them once",()=>{
  const [root]=g.scene.children;
  for(const flag of ["photo","selfPortrait","portraitSpace"]) {
    g[flag]=true;tick();assert(!root.visible);
    g[flag]=false;tick();assert(root.visible);
  }
  tick(true);assert(!root.visible);
  const resources=new Set(root.children.flatMap(m=>[m.geometry,m.material]));
  resources.add(root.children[2].material.map);
  let released=0;
  for(const obj of resources) obj.addEventListener("dispose",()=>released++);
  g.firstPerson=false;cockpit.paint(1.5,false);
  assert(!root.visible);
  g.firstPerson=true;tick();assert(root.visible);
  for(const id of ["taxi_rosa","vocho_clasico","deportivo"]) {
    car.kind.id=g.vehicle=id;
    tick();
    assert.equal(g.scene.children.length,1);
    assert(g.scene.children[0].visible);
    assert.equal(released,resources.size);
  }
  car.kind.id=g.vehicle="moto";
  assert.equal(tick(),undefined);
  cockpit.paint(3.1,false);
  assert.equal(g.scene.children.length,0);
  cockpit.dispose();
  assert.equal(released,resources.size);
});

function driver(aspect) {
  const {id,spec,topKmh}=vehicleOf("deportivo"), b=createBody();
  const cam=new PerspectiveCamera(70,aspect,.25,90000);
  const town={mode:"drive",firstPerson:true,scene:new Scene(),camera:cam,input:{lookX:0,lookY:0,zoom:0}};
  const c={kind:{id,spec,height:spec.height},y:0};
  const chase=createChase(town,b,{eye:()=>interiorEye(id)});
  function frame(dt=1/60) {
    Object.assign(c,b,{steer:-b.steer});
    town.speed=Math.hypot(b.forward,b.slip);
    cam.fov=chase.update(c,dt,Math.atan2(b.slip,Math.max(1,b.forward)),0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  return {town,cam,c,b,chase,frame,spec,top:topKmh/3.6};
}

test("braking leaves a continuous header above the windscreen and a clear view ahead",()=>{
  const {town,cam,c,b,chase,frame}=driver(16/9);
  const kit=createInterior(town,d), ray=new Raycaster(), forward=new Vector3();
  function aim(target) {
    const delta=target.clone().sub(cam.position);
    ray.far=delta.length()-.0001;
    ray.set(cam.position,delta.normalize());
    // The clipping plane is flat. Its distance along an oblique ray is
    // longer than the near value measured on the optical axis.
    ray.near=cam.near/delta.dot(forward);
  }
  for(const [pitch,roll,speed,steer,yaw] of [
    [0,0,0,0,0], [.06,0,37,0,0], [-.044,0,20,0,0],
    [.03,.04,10,.30,-1.7], [.03,-.04,10,-.30,1.7],
    [0,.04,6,.56,-1.5], [0,-.04,6,-.56,1.5],
  ]) {
    Object.assign(b,{pitch,roll,forward:speed,steer:-steer,yaw});
    chase.reset(0);
    frame();
    kit.update(c);
    town.scene.updateMatrixWorld(true);
    const [dash,wheel,meter]=town.scene.children[0].children;
    cam.getWorldDirection(forward);
    aim(new Vector3(.35,0,9));
    assert.equal(ray.intersectObjects([wheel,dash,meter]).length,0,"Hood blocks road");
    if (!yaw) {
      for(const side of [-1,1]) for(const t of [.1,.3,.5,.7,.9,.98]) {
        const post=new Vector3(.703*side,.919,.742).lerp(new Vector3(.582*side,1.37,.268),t);
        aim(dash.localToWorld(post));
        ray.far=2;
        assert(ray.intersectObject(dash).length,"Pillar gap at "+[pitch,side,t]);
      }
    }
    for(const aspect of [390/844,16/9,844/390]) {
      cam.aspect=aspect;
      frame();
      cam.getWorldDirection(forward);
      if(!yaw && pitch>=0) for(const x of [-.15,0,.15]) for(const y of [.91,.95,.99]) {
        aim(new Vector3(x,y,.9).unproject(cam));
        assert(ray.intersectObject(dash).length,"Open headliner "+[pitch,aspect,x,y]);
      }
      const hub=wheel.localToWorld(new Vector3(0,0,-.036)).project(cam);
      assert(hub.y>-.98 && hub.y<-.65,"Wheel hub out of view");
      const vertex=i=>meter.localToWorld(new Vector3().fromBufferAttribute(meter.geometry.attributes.position,i));
      for(const n of [4,8,12,16]) for(const u of [.1,.5,.9]) for(const v of [.1,.5,.9]) {
        const target=vertex(n).lerp(vertex(n+2),u).lerp(vertex(n+1).lerp(vertex(n+3),u),v);
        aim(target);
        assert.equal(ray.intersectObjects([wheel,dash]).length,0,"Instrument hidden "+[steer,n,u,v]);
        assert(Math.abs(target.project(cam).x)<.94,"Digit outside the windscreen "+[steer,n]);
      }
    }
  }
  kit.dispose();
});

test("portrait driver can see the road reached half a second after committing to a slide",()=>{
  for(const hz of [15,30,60,120]) for(const side of [-1,1]) {
    const {cam,b,frame,spec,top}=driver(390/844);
    const input={throttle:0,brake:0,steer:0,handbrake:false}, path=[], views=[];
    b.vz=b.forward=60/3.6;
    frame();
    let peak=0;
    for(let i=1;i<=180;i++){
      const raw={throttle:+(i>30),brake:0,steer:i<=30?side:i<=42?-side:0,handbrake:i<=30};
      filterControls(input,raw,spec,Math.abs(b.forward),STEP);
      advance(b,spec,top,input);
      path[i]=new Vector3(b.x,0,b.z);
      peak=Math.max(peak,Math.abs(Math.atan2(b.slip,b.forward)));
      if(i%(120/hz)===0 && i<=120) {
        frame(1/hz);
        views.push([i,cam.clone()]);
      }
    }
    assert(peak>.4,"Slide needs a meaningful slip angle");
    for(const [i,view] of views) {
      const ahead=path[i+60].project(view);
      assert(Math.abs(ahead.x)<.78 && ahead.z<1,"Exit lost at "+[hz,side,i,ahead.x]);
    }
  }
});
