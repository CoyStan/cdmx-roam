// Focused, offline exercise of the opt-in Xochimilco visit. Pass a directory
// as the first argument to keep JPEGs. No city packs or score service needed.
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { build, createServer } from "vite";
import * as T from "three";
import { bench } from "./bench.mjs";

const dir = process.argv[2];
const entry = "/src/v2/visits/xochimilco.ts", origin = "http://127.0.0.1:4641";
const config = { configFile:false, cacheDir:".cache/vite-xochi-4641", logLevel:"error", publicDir:"public" };
const product = await build({ ...config, build:{ write:false, target:"es2022",
  lib:{ entry:resolve("."+entry), formats:["es"] }, rollupOptions:{ external:["three"] } } });
const js = [product].flat().flatMap(p => p.output).map(f => f.code).join("");
const bytes = gzipSync(js).length;
assert(js.includes("REFORMA") && !js.includes("Estadio Azteca") && !js.includes("estadio_azteca"));
assert(bytes < 30 * 1024);
console.log("Standalone JS gzip (three external)",bytes);

const vite = await createServer({ ...config, appType:"custom",
  server:{ host:"127.0.0.1", port:4641, strictPort:true, hmr:false, watch:null },
  optimizeDeps:{ noDiscovery:true, include:["three"] } });
let browser;
try {
  const landmarks = await vite.ssrLoadModule("/src/v2/landmarks/sur_iconos.ts");
  const [site] = landmarks.default.filter(s => s.id === "embarcadero_xochimilco");
  const { group } = site.build(T);
  assert.equal(group.children.length,1);
  const [original] = group.children;
  assert.equal(original.rotation.y,.12);
  const fixed = new landmarks.Model(), hull = new landmarks.Model();
  landmarks.drawLanding(fixed,hull);
  assert.equal(hull.idx.length/3,1392);
  assert.equal(fixed.idx.length/3,12507);
  const positions = original.geometry.attributes.position.array, start = 14476*3;
  assert.deepEqual(positions.slice(start,start+hull.pos.length),new Float32Array(hull.pos));
  assert.deepEqual(new Float32Array([...positions.slice(0,start),...positions.slice(start+hull.pos.length)]),new Float32Array(fixed.pos));

  // Bound every moving triangle throughout the continuous +Z translation.
  // Include scenery added for the visit and expand the drifting flower rafts
  // to cover the vertex shader displacement. Only water is non-solid.
  const { addBanks, dressBoat, makePole } = await vite.ssrLoadModule("/src/v2/visits/xochimilco/scenery.ts");
  addBanks(fixed);
  dressBoat(hull);
  function boxes(geo) {
    const { position, tone } = geo.attributes, idx = geo.index.array, boxes = [], v = new T.Vector3();
    for (let i=0;i<idx.length;i+=3) {
      const surface=tone.array[idx[i]*4+3];
      if (surface===6) continue;
      const b=new T.Box3();
      for (let j=i;j<i+3;j++) b.expandByPoint(v.fromBufferAttribute(position,idx[j]));
      if (surface>=13) b.expandByScalar(.1);
      boxes.push(b);
    }
    return boxes;
  }
  const moving=boxes(hull.geometry()), still=boxes(fixed.geometry()), bounds=new T.Box3();
  for (const box of moving) {
    box.max.z+=6;
    bounds.union(box);
  }
  function gap(a,b) {
    let d=0;
    for (const k of ["x","y","z"]) d+=Math.max(0,a.min[k]-b.max[k],b.min[k]-a.max[k])**2;
    return Math.sqrt(d);
  }
  // XYZ rotation, no yaw. Limit by absolute radial extent at every stroke,
  // then cover the complete translation, including hand lift.
  const pole=makePole();
  pole.computeBoundingBox();
  const len=-pole.boundingBox.min.y;
  assert(len<1.89 && pole.boundingBox.max.y<len);
  const sweptPole=new T.Box3(new T.Vector3(8.32,-.1,-7.25),new T.Vector3(9.36,4,.75));
  let clearance=Infinity, poleGap=Infinity;
  for (const box of still) {
    poleGap=Math.min(poleGap,gap(sweptPole,box));
    if (gap(box,bounds)>=clearance) continue;
    for (const part of moving) clearance=Math.min(clearance,gap(part,box));
  }
  console.log("Continuous sweep (m)",{clearance,poleGap});
  assert(clearance>.027 && poleGap>.5);
  assert(bounds.max.z<10 && bounds.min.z> -8.8);

  // Test both camera stations, including all intermediate azimuths, heights
  // and travel. Each 0.1 rad sector fits in its swept eye box. The on-board
  // camera translates with the boat, so compare it to the boat at rest.
  const seat = new T.Vector3(7.39,2.08,1.94);
  const seatPath = new T.Box3(seat.clone(),seat.clone().add(new T.Vector3(0,0,6)));
  const deck = boxes(hull.geometry());
  let clearanceToEye=Infinity;
  for (const b of deck) clearanceToEye=Math.min(clearanceToEye,b.distanceToPoint(seat));
  for (const b of still) clearanceToEye=Math.min(clearanceToEye,gap(seatPath,b));
  for (let i=-12;i<12;i++) {
    const sector=new T.Box3();
    for (const t of [0,6]) for (const a of [i/10,(i+1)/10]) {
      const r=8.8-t*.4;
      sector.expandByPoint(new T.Vector3(7.4+r*Math.sin(a),2.41,1.35+t+r*Math.cos(a)));
    }
    sector.max.y=5.49;
    for (const b of still) {
      if (b.max.z<4 || b.min.z>15) continue;
      clearanceToEye=Math.min(clearanceToEye,gap(sector,b));
    }
  }
  console.log("Eye clearance (m)",clearanceToEye);
  assert(clearanceToEye>.15);

  const html = `<!doctype html><meta name="viewport" content="width=device-width">
    <link rel="icon" href="data:,"><title>Xochimilco QA</title>
    <div id="ui"><div id="surface" style="position:absolute;inset:0;pointer-events:auto;touch-action:none"></div>
      <div id="host" style="position:absolute;top:0;left:0;right:0;padding:17px 22px;height:62px;font-size:23px;background:linear-gradient(#13212cba,transparent)"></div>
    </div>
    <script type="module">
      import * as T from "three";
      import { env } from "/src/core/env.ts";
      import "/src/ui/style.css";
      const controls = document.querySelector("#surface");
      const r = new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
      r.toneMapping = T.ACESFilmicToneMapping;
      document.body.prepend(r.domElement);
      // Warm the same standard lighting used by the street. Three owns one
      // shared DFG lookup texture even with all scene geometry disposed.
      const street = new T.Scene(), sample = new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
      sample.position.z=-2;
      street.add(sample,new T.HemisphereLight());
      r.render(street,new T.PerspectiveCamera());
      sample.geometry.dispose();sample.material.dispose();
      window.baseline={...r.info.memory,programs:r.info.programs.length};
      for (const event of ["keydown","keyup"]) document.addEventListener(event,e=>window.visit?.key(e));
      window.openVisit = async (lang,time,mobile) => {
        document.querySelector("#host").textContent = lang==="es"?"Embarcadero de Xochimilco":"Xochimilco landing";
        env.uNight.value = time==="noche"?1:time==="dia"?0:.155;
        r.toneMappingExposure = time==="noche"?1.09:time==="dia"?.8:1.02;
        const {createVisit} = await import("${entry}");
        const abort = new AbortController();
        const v = window.visit = createVisit({lang,time,mobile,controls,signal:abort.signal});
        const boat = v.scene.getObjectByName("REFORMA");
        const {scene,camera} = v;
        window.size = () => {r.setSize(innerWidth,innerHeight);v.resize(innerWidth,innerHeight)};
        window.tick = (n=1) => {
          for(let i=0;i<n;i++) {
            env.uTime.value+=1/60;v.update(1/60);
            if(boat.position.z<0||boat.position.z>6||boat.position.x||boat.position.y||boat.rotation.y)throw Error("off track");
          }
          camera.updateMatrixWorld();
          const eye = boat.parent.worldToLocal(camera.position.clone());
          return {z:boat.position.z,eye:eye.toArray(),look:camera.quaternion.toArray(),aspect:camera.aspect};
        };
        window.draw = () => {
          if(!window.__bench.draw) throw Error("disabled GL draws");
          r.render(scene,camera);
          const {calls,triangles}=r.info.render;
          const {geometries,textures}=r.info.memory;
          return {calls,triangles,geometries,textures,programs:r.info.programs.length,error:r.getContext().getError()};
        };
        window.closeVisit = () => {
          const at = boat.position.z;
          abort.abort();v.dispose();v.dispose();
          v.key(new KeyboardEvent("keydown",{code:"KeyW"}));v.update(.1);v.resize(0,0);v.release();
          if(at!==boat.position.z||controls.children.length) throw Error("disposed visit still active");
          const {geometries,textures}=r.info.memory;
          return {geometries,textures,programs:r.info.programs.length};
        };
        size(); tick();
        return scene.userData;
      };
    </script>`;
  await vite.listen();
  const rendered = await vite.transformIndexHtml("/xochi.html",html);
  vite.middlewares.use("/xochi.html",(_,res) => {
    res.setHeader("Content-Type","text/html; charset=utf-8");
    res.end(rendered);
  });
  browser = await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--disable-dev-shm-usage"]});
  const tab = await browser.newPage({ viewport:{width:390,height:844}, hasTouch:true, deviceScaleFactor:1 });
  const errors = [], visits = [];
  tab.on("pageerror",e => errors.push(e.message));
  tab.on("console",m => {
    if (m.type() === "error") errors.push(m.text());
    if (["warning","error"].includes(m.type())) console.log(m.type(),m.text());
  });
  await tab.route("**/*",route=>{
    const url = new URL(route.request().url());
    if (url.origin!==origin || /api|score|fierro/i.test(url.pathname)) { errors.push(url.href); return route.abort(); }
    if (url.pathname.includes("visits")) visits.push(url.pathname);
    return route.continue();
  });
  await tab.addInitScript(bench);
  await tab.goto(origin+"/xochi.html");
  await tab.waitForFunction(()=>window.openVisit!==undefined,null,{timeout:10000});
  assert.equal(tab.url(),origin+"/xochi.html");
  assert.equal(await tab.title(),"Xochimilco QA");
  assert.deepEqual(visits,[]);
  const baseline=await tab.evaluate(()=>window.baseline);
  console.log("Street lighting baseline",baseline);
  const tick = n=>tab.evaluate(n=>tick(n),n);
  const buttons = tab.locator(".xochi-ui button");
  const [back,forward,view] = [0,1,2].map(i=>buttons.nth(i));
  async function open(lang,time,mobile) {
    const meta = await tab.evaluate(args=>openVisit(...args),[lang,time,mobile]);
    assert.equal(meta.lat,19.2478);assert.equal(meta.lon,-99.103);
    assert.equal(await buttons.count(),3);
    assert.equal(await forward.textContent(),lang==="es"?"Avanzar":"Push off");
    assert.equal(await tab.locator("vite-error-overlay").count(),0);
    await tab.evaluate(()=>document.fonts.ready);
  }
  async function close() {
    const counts = await tab.evaluate(()=>closeVisit());
    assert.deepEqual(counts,baseline);
    console.log("Disposed",counts);
  }
  async function snap(name) {
    const state = await tab.evaluate(()=>draw());
    console.log(name,state);
    if (dir) await tab.screenshot({path:resolve(dir,name+".jpg"),type:"jpeg",quality:85});
    assert.deepEqual(errors,[]);
    assert.equal(state.error,0);
    assert(state.triangles > 13899 && state.triangles < 40000);
    assert(state.calls<=3 && state.programs===1 && state.textures===baseline.textures);
    for (const button of [back,forward,view]) {
      const box = await button.boundingBox();
      const {width,height}=tab.viewportSize();
      assert(box.y>62 && box.x>=0 && box.width+box.x<=width && box.height+box.y<=height && box.height>=44);
    }
  }
  async function resize(width,height) {
    await tab.setViewportSize({width,height});
    await tab.evaluate(()=>size());
    assert.equal((await tick(0)).aspect,width/height);
  }
  await open("es","dia",true);
  assert.equal((await tick(1200)).z,0);
  await snap("phone");
  await forward.tap();
  assert((await tick(20)).z>0);
  const cdp = await tab.context().newCDPSession(tab);
  async function touch(button) {
    const {x,y,width,height}=await button.boundingBox();
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2}]});
  }
  const end = (cancel=false) => cdp.send("Input.dispatchTouchEvent",{type:cancel?"touchCancel":"touchEnd",touchPoints:[]});
  await touch(forward);
  await tick(140);
  await snap("leaving");
  await end(true);
  const rest=await tick(300);
  assert(rest.z>1 && rest.z<5);
  assert.equal((await tick(180)).z,rest.z);
  await touch(forward);
  assert.equal((await tick(480)).z,6);
  await end();
  await snap("flowers");
  await view.tap();
  await tick(60);
  await snap("aboard");
  await tab.keyboard.down("ArrowLeft");
  const aboardTurn=await tick(240);
  assert.deepEqual(aboardTurn.eye,(await tick(120)).eye);
  await tab.keyboard.up("ArrowLeft");
  await view.tap();
  const reset=await tick();
  assert(reset.eye[2]>12 && reset.eye[2]<14);
  await touch(back);
  assert.equal((await tick(540)).z,0);
  await end();
  await resize(844,390);
  await close();
  await open("en","atardecer",true);
  await snap("landscape");
  await tab.keyboard.down("w");
  await tick(195);
  await tab.keyboard.up("w");
  await tab.mouse.move(610,200);await tab.mouse.down();await tab.mouse.move(120,160);await tab.mouse.up();
  const turned=await tick(90);
  assert(turned.eye[0]>13 && turned.eye[2]<14);
  await snap("side");
  await tab.keyboard.down("ArrowUp");
  assert.equal((await tick(480)).z,6);
  await tab.keyboard.up("ArrowUp");
  await resize(1220,720);
  await close();
  await open("en","noche",false);
  await snap("night");
  await forward.focus();
  await tab.keyboard.press("Enter");
  assert((await tick(90)).z>0);
  await tab.keyboard.down("w");await tick(60);
  await tab.evaluate(()=>visit.release());
  const released=await tick(420);
  assert(released.z<4 && (await tick(120)).z===released.z);
  await tab.keyboard.up("w");
  await tab.keyboard.down("ArrowDown");
  assert.equal((await tick(420)).z,0);
  await tab.keyboard.up("ArrowDown");
  await tab.keyboard.down("d");
  const edge=await tick(600);
  assert(edge.eye[0]<0 && edge.eye[2]>4.4);
  await tab.keyboard.up("d");
  await close();
  assert.deepEqual(errors,[]);
  console.log("PASS");
} finally {
  await browser?.close();
  await vite.close();
}
