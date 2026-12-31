// CPU site survey using the actual tile rings, kerbs, road graph, furnishings
// and route tangents. The tree test treats leaf cards as fully opaque.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Raycaster, Scene, Vector3 } from "three";

const src = new URL("../src/", import.meta.url);
const read = name => readFileSync(new URL("../public/"+name, import.meta.url));
const hooks = registerHooks({
  resolve(id, ctx, next) {
    if (ctx.parentURL?.startsWith(src.href) && id.startsWith(".") && !/\.(ts|json)$/.test(id)) id += ".ts";
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.startsWith(src.href) && !url.endsWith("/scripts/region.json")) return next(url, ctx);
    const file = new URL(url), text = readFileSync(file, "utf8");
    const source = url.endsWith("/core/asset.ts") ? "export const asset = path => path"
      : url.endsWith(".json") ? "export default " + text : transformSync(file.pathname, text).code;
    return { format: "module", shortCircuit: true, source };
  },
});
const { World } = await import("../src/world/collide.ts");
const { readPack } = await import("../src/core/pack.ts");
const { loadGraph } = await import("../src/core/graph.ts");
const { Placer, KINDS, STRIDE } = await import("../src/world/furniture-place.ts");
const { drawnModels } = await import("../src/world/furniture-models.ts");
const { romaCanopy } = await import("../src/world/roma-canopy.ts");
const { hash } = await import("../src/world/flora-cover.ts");
const { courses, REUNION } = await import("../src/atajo/course.ts");
const { createLandmarks } = await import("../src/atajo/landmarks.ts");
hooks.deregister();

globalThis.fetch = async name => new Response(read(name));
const requests = [];
globalThis.Image = class {
  set src(url) {
    assert(["roma/taller.webp","roma/esquinas.webp"].includes(url));
    this.path = url;
    assert.equal(read(url).toString("ascii",8,12), "WEBP");
    requests.push(this);
    this.onload();
  }
};
const collider = new World(), graph = await loadGraph(), list = new Map();
const g = { collider, graph, chunks: { list }, mode: "title", focus: new Vector3(),
  camera: new PerspectiveCamera(), scene: new Scene() };
const placer = new Placer(g, JSON.parse(read("landmarks/landmarks.json")).props);
const props = [], canopy = [], relocated = [], corner = [];
const { meta:{ models }, arrays:tree } = await readPack("flora/trees.bin");
const leaves = new MeshBasicMaterial({ side:DoubleSide });
function addTree(data,i,x,z,collection=canopy) {
  const kind = data.pk[i] === 0 ? data.pr[i]&1 : data.pk[i]+1;
  const group = models.filter(m=>m.group===kind);
  const [v,n,j,count] = group[Math.floor(hash(z,x)*group.length)].levels[0];
  const pos = new Float32Array(n*3), scale = data.ps[i]/100000;
  for (let a=0; a<n; a++) {
    const k = 4*(v+a), y = tree.position[k+1]*scale;
    pos[3*a] = tree.position[k]*scale;
    pos[3*a+1] = Math.max(y,(2.14+.24*y)*tree.off[k+3]*.001);
    pos[3*a+2] = tree.position[k+2]*scale;
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position",new BufferAttribute(pos,3));
  geo.setIndex(new BufferAttribute(tree.index.slice(j,j+count),1));
  geo.computeBoundingBox();
  const plant = new Mesh(geo,leaves);
  plant.rotation.y = data.pr[i]/256*2*Math.PI;
  plant.position.set(x,.14,z);
  plant.updateMatrixWorld();
  collection.push(plant);
}
for (const [cx,cz] of [[1,2],[2,2],[1,3]]) {
  const { arrays: data } = await readPack("world/c_"+cx+"_"+cz+".bin");
  const c = { cx, cz, x: cx*512+256, z: cz*512+256, data };
  list.set(cx+","+cz,c);
  const { pp,pk,pr,ps } = data;
  romaCanopy(c);
  for (const [key,src] of Object.entries({pk,pr,ps})) assert.deepEqual(data[key].subarray(0,pk.length),src);
  for (let i=0; i<pk.length; i++) {
    if (data.pp[i*2]!==pp[i*2] || data.pp[i*2+1]!==pp[i*2+1])
      relocated.push([c.x+data.pp[2*i]/50,c.z+data.pp[2*i+1]/50]);
  }
  collider.add(c);
}
for (const c of list.values()) {
  const b = placer.build(c), d = c.data;
  for (let j=0; j<b.n; j++) {
    const [x,y,z,angle,scale] = b.data.subarray(j*STRIDE,(j+1)*STRIDE);
    props.push({ x,y,z,angle,scale,name:KINDS[b.kind[j]].models });
  }
  for (let i=0; i<d.pk.length; i++) if (d.pk[i]<20) {
    const x = c.x+d.pp[2*i]/50, z = c.z+d.pp[2*i+1]/50;
    props.push({x,z,name:"tree"});
    if (d.pk[i]<=4 && Math.min(Math.hypot(x-1048,z-1280), Math.hypot(x-1350,z-1461))<50) addTree(d,i,x,z);
    if (d.pk[i]<=4 && Math.hypot(x-977,z-1625)<50) addTree(d,i,x,z,corner);
  }
}
assert.equal(relocated.length,5);
for (const [x,z] of relocated) {
  const hit = graph.nearest(x,z);
  assert(!collider.onRoad(x,z) && collider.floor(x,z,.15)===.15);
  assert(hit.distance-hit.edge.half > 1);
  assert(collider.sweep(x,z,x+2*(x-hit.x)/hit.distance,z+2*(z-hit.z)/hit.distance,1)>.999);
  assert.equal(props.filter(p=>Math.hypot(x-p.x,z-p.z)<1).length,1);
  if (z > 1536) {
    assert.equal(hit.edge.name,"Calle Orizaba");
    assert(x < hit.x && hit.distance-hit.edge.half < 1.7, "Stay on the western kerb");
    assert(corner.some(p=>Math.hypot(p.position.x-x,p.position.z-z)<.01) ||
      props.some(p=>p.name==="lamp_modern" && Math.hypot(p.x-x,p.z-z)<.01));
  }
}
// Test the pole, street-facing placard and arm at their actual heights.
const light = drawnModels().lamp_modern[0];
for (const p of props) if (p.name==="lamp_modern" && Math.hypot(p.x-977,p.z-1625)<50) {
  const lamp = new Mesh(light,leaves);
  lamp.position.copy(p);
  lamp.rotation.y = p.angle;
  lamp.updateMatrixWorld();
  corner.push(lamp);
}

const cast = new Raycaster();
function clearView(route, s, lane, point, aspect,eye=2.5,obstacles=canopy) {
  const pose = {};
  route.at(s,lane,pose);
  const fx = Math.sin(pose.heading), fz = Math.cos(pose.heading);
  const back = eye===2.5 ? 7 : 0;
  const x = pose.x-back*fx, z = pose.z-back*fz, dx = point.x-x, dz = point.z-z;
  const across = Math.abs(fx*dz-fz*dx), ahead = fx*dx+fz*dz;
  if (across >= ahead*aspect*Math.tan((aspect<1 ? 74 : 68)*Math.PI/360) ||
      collider.sweep(x,z,point.x,point.z,eye)<.999) return false;
  const origin = new Vector3(x,eye,z);
  cast.set(origin,point.clone().sub(origin).normalize());
  cast.far = point.distanceTo(origin);
  return !cast.intersectObjects(obstacles,false).length;
}

// Check the hanging medallion and shutter against the hand-placed flower
// seller, including the canopy up above a pedestrian's head.
const seller = props.find(p => p.name==="kiosco_flores_cdmx" && Math.hypot(p.x-1051,p.z-1281)<2);
const {meta,arrays} = await readPack("props/props.bin");
const [v,n] = meta.models[seller.name][0];
const flower = [];
for (let i=v; i<v+n; i++) {
  const [x,y,z] = arrays.pos.subarray(3*i,3*i+3);
  flower.push(new Vector3(x,y,z).multiplyScalar(seller.scale/meta.q)
    .applyAxisAngle(new Vector3(0,1,0),seller.angle).add(seller));
}
function garageClearance(root) {
  const local = p => root.worldToLocal(p).applyAxisAngle(new Vector3(0,1,0),root.rotation.y-Math.atan2(1.08,5.02));
  const points = flower.map(p=>local(p.clone()));
  const [X,Y,Z] = ["x","y","z"].map(axis => [Math.min(...points.map(p=>p[axis])),Math.max(...points.map(p=>p[axis]))]);
  const a = root.geometry.attributes.position;
  for (let i=0; i<a.count; i++) {
    const {x,y,z} = local(root.localToWorld(new Vector3().fromBufferAttribute(a,i)));
    assert(x<X[0]-.05 || x>X[1]+.05 || y>Y[1]+.05 || z<Z[0]-.05, "garage intersects flower seller");
  }
}

for (const mobile of [false,true]) {
  g.mode = "title"; g.quality = { mobile, tier:mobile ? "low" : "high" };
  g.camera.position.set(1041,2.6,1291);
  const prepared = [], marks = createLandmarks(g, mesh => prepared.push(mesh));
  const tick = () => { marks.update(1/60); g.scene.updateMatrixWorld(); };
  function arrive(x,z) { g.focus.set(x,.15,z); g.camera.position.set(x,2.6,z); tick(); }
  const before = requests.length;
  assert.equal(g.scene.children.length,0);
  g.mode = "drive"; arrive(892,1324);
  for (let i=0; i<5; i++) tick();
  assert.equal(requests.length,before+1);
  assert.equal(prepared.length,1);
  const [shop] = prepared, [mural] = shop.children;
  arrive(979,1305);
  assert(shop.visible && mural.visible);
  const distant = shop.geometry.drawRange.count;
  arrive(1040,1291);
  assert(shop.geometry.drawRange.count > distant);
  garageClearance(shop);
  const stripe = Array.from({length:21},(_,i)=>mural.localToWorld(
    new Vector3((i/20-.5)*mural.geometry.parameters.width,0,0)));
  const back = mural.getWorldDirection(new Vector3());
  for (const p of stripe) {
    const wall = p.clone().addScaledVector(back,-.45);
    const contact = collider.sweep(p.x,p.z,wall.x,wall.z,p.y)*.45;
    assert(contact>.12 && contact<.19, "paint must stay against the wall");
    assert.equal(collider.floor(p.x,p.z,.15),.15);
  }
  const aspect = mobile ? 390/844 : 16/9;
  const fractions = [-1.65,1.42].map(lane => {
    const { avenue } = courses;
    return stripe.filter(p=>clearView(avenue,avenue.forkS-(mobile ? 36 : 22),lane,p,aspect)).length/stripe.length;
  });
  assert(Math.min(...fractions) > (mobile ? .48 : .88));
  if (!mobile) for (const eye of [1.22,2.5]) for (const lane of [-1.65,1.42]) {
    const { avenue } = courses;
    for (let i=0; i<18; i++) for (const y of [-.25,1.05]) {
      const p = mural.localToWorld(new Vector3((i/17-.5)*7.92,y,0));
      assert(clearView(avenue,avenue.forkS-21,lane,p,aspect,eye),"mural lettering obscured");
    }
  }
  g.mode = "walk"; arrive(1350,1461);
  const kiosk = prepared[1], site = kiosk.position;
  assert(!shop.visible && kiosk.visible && g.tireShopBlocked(site.x,site.z,.3));
  assert.equal(kiosk.castShadow,!mobile);
  const axle = kiosk.localToWorld(new Vector3(0,4.075,0));
  for (const route of Object.values(courses)) {
    for (const distance of [36,45]) assert(clearView(route,route.project(REUNION)-distance,0,axle,aspect));
    for (const eye of [1.22,2.5]) for (let i=0; i<32; i++) {
      const a = i*Math.PI/16;
      const p = kiosk.localToWorld(new Vector3(Math.cos(a)*1.04,4.075+Math.sin(a)*1.04,.44));
      // With no chase setback the wheel starts to exit the narrow portrait frame at 38 m.
      const distance = mobile && eye===1.22 ? 40 : 35;
      assert(clearView(route,route.project(REUNION)-distance,0,p,aspect,eye),"whitewall obscured");
    }
  }
  const discs = collider.dynamic;
  assert.equal(discs.length,8);
  let clearance = Infinity;
  for (const d of discs) {
    for (let j=0; j<16; j++) {
      const x=d.x+d.r*Math.cos(j*Math.PI/8), z=d.z+d.r*Math.sin(j*Math.PI/8);
      assert(!collider.onRoad(x,z) && collider.floor(x,z,.15) === .15);
    }
    for (const p of props) assert(Math.hypot(d.x-p.x,d.z-p.z)>d.r+1.5);
    for (const edge of graph.around(d.x,d.z,18)) {
      const hit = graph.nearest(d.x,d.z,20,e=>e===edge);
      if (hit) clearance = Math.min(clearance,hit.distance-edge.half-d.r);
    }
  }
  assert(clearance>3.1);
  const triangles = prepared.map(mesh=>mesh.geometry.index.count/3);
  assert(triangles[0] < 1600 && triangles[1] < 3400);
  // Simulate traffic overwriting the active prefix every frame.
  const car = { state:"ai" };
  for (let i=0; i<90; i++) {
    discs[0].owner = car; discs.length=1;
    tick(); tick();
    assert.equal(discs.length,9);
    assert.equal(discs[0].owner,car);
  }
  const chunk = list.get("2,2");
  list.delete("2,2"); tick();
  assert(!kiosk.visible && !g.tireShopBlocked(site.x,site.z,.3));
  assert.equal(discs.length,1);
  list.set("2,2",chunk);
  for (let i=0; i<30; i++) { arrive(1044,1292); arrive(1350,1461); }
  assert.equal(prepared.length,2); assert.equal(requests.length,before+1);
  let disposed = 0;
  const resources = [mural.material.map,...[shop,mural,kiosk].flatMap(m=>[m.geometry,m.material])];
  for (const resource of resources) resource.addEventListener("dispose",()=>disposed++);
  marks.dispose(); marks.dispose(); tick();
  assert.equal(disposed,resources.length);
  assert.equal(requests.at(-1).onload,null);
  assert.equal(g.scene.children.length,0); assert.equal(g.tireShopBlocked,undefined);
  assert.equal(discs.length,1); assert.equal(discs.pop().owner,car);
  console.log(mobile ? "mobile" : "desktop", { triangles, kerbClearance:+clearance.toFixed(2),
    muralView:fractions.map(f=>Math.round(f*100)), resources:disposed });
}

// Inspect each face from the road. Both murals use the same file, but
// their UVs and normals must point at the correct side of the junction.
{
  const marks = createLandmarks(g);
  const arrive=(x,z)=>{ g.camera.position.set(x,2.7,z);marks.update(1/60); };
  const start=requests.length;
  g.mode="drive";
  arrive(910,1326); // Still outside the prefetch radius for both.
  assert.equal(requests.length,start);
  let freed=0;
  for(const [index,name,x,z] of [[0,"Nieves La Curva",976,1596],[1,"Ciclos Ángel",573,1726]]) {
    arrive(x,z);
    const panel=g.scene.getObjectByName(name);
    assert(panel?.visible && panel.material.map.image.path==="roma/esquinas.webp");
    if (index===0) {
      // From the southbound lane through the last block of Orizaba.
      const orizaba = { at(d,lane,p) {
        p.heading = .22557;
        p.x = 986.7 - d*Math.sin(p.heading) - lane*Math.cos(p.heading);
        p.z = 1640.02 - d*Math.cos(p.heading) + lane*Math.sin(p.heading);
      } };
      for (const distance of [39,35,21]) for (const eye of [2.5,1.2]) {
        // Top and bottom lettering, ice cream, painted turn arrow.
        const visible = [2.4,1.5,0,-2.55].map(y => {
          let n = 0;
          for (let i=-8; i<=8; i++) {
            const target = panel.localToWorld(new Vector3(i*.26,y,0));
            if (clearView(orizaba,distance,0,target,390/844,eye,corner)) n++;
          }
          return n;
        });
        console.log("Nieves", distance,eye,visible);
        assert(visible[3]>=15, "Painted arrow hidden");
        if (distance<39 || eye===1.2) assert(Math.min(...visible)>=15, "Nieves lettering hidden");
      }
    }
    assert.equal(requests.length,start+1+index);
    assert(panel.getWorldDirection(new Vector3()).dot(g.camera.position.clone().sub(panel.position).normalize())>.8);
    const {offset,repeat}=panel.material.map;
    assert(offset.x>index*.5 && offset.x+repeat.x<(index+1)*.5);
    for(const item of [panel.material.map,panel.geometry,panel.material]) item.addEventListener("dispose",()=>freed++);
    for(let i=0;i<25;i++)arrive(x,z);
    assert.equal(requests.length,start+1+index);
  }
  list.delete("1,3");arrive(573,1726);
  marks.dispose();marks.dispose();
  assert.equal(freed,6);
  assert.equal(g.scene.children.length,0);
}
