// Real player, both shipped bodies and the shadow/colour bone texture.
// Texture decoding and the four-centimetre-per-metre slope are fixtures.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { PerspectiveCamera, Scene, ShaderLib, Texture, TextureLoader, Vector3 } from "three";
import { createServer } from "vite";

globalThis.screen = {width:390,height:844};
globalThis.devicePixelRatio = 1;
globalThis.fetch = async url => new Response(readFileSync("public" + url.split("?")[0]));
TextureLoader.prototype.loadAsync = async () => new Texture();
for (const who of ["chavo","estudiante"]) {
  const mobile = who === "estudiante", motion = {matches:false}, suffix = mobile ? "_half" : "";
  globalThis.matchMedia = query => query.includes("reduced-motion") ? motion : {matches:mobile};
  globalThis.location = { search: "?who="+who+"&q="+(mobile?"low":"high") };
  const files = ["clips.bin",who+".bin",who+".webp",who+"_m"+suffix+".webp",who+"_n"+suffix+".webp"];
  const vite = await createServer({
    configFile:false, cacheDir: join(process.env.TMPDIR || join(homedir(), ".cache"), "vite-self-portrait"),
    define: {__ASSET_HASHES__:JSON.stringify(Object.fromEntries(files.map(f=>["people/"+f,"test"])))},
    optimizeDeps:{noDiscovery:true}, server:{middlewareMode:true,hmr:false,ws:false,watch:null}, logLevel:"error",
  });
  try {
    const load = name => vite.ssrLoadModule("/src/"+name+".ts");
    const {createPlayer} = await load("life/player"), {playerLegs,JOINT} = await load("life/people");
    const {env} = await load("core/env"), floor = x => .15+.04*(x-8);
    const mark = {x:8,z:-3,heading:.71,time:0,wave:true};
    const g = {
      quality:{mobile,tier:mobile?"low":"high"}, camera:new PerspectiveCamera(), scene:new Scene(),
      mode:"walk", heading:-1.1, firstPerson:true, focus:new Vector3(10,0,4),
      input:{lookX:0,lookY:0,x:0,y:0,zoom:0,jump:false}, collider:{floor,resolve(){},sweep:()=>1,dynamic:[]},
      emit(){}, on(){},
    };
    const system = await createPlayer(g, read=>read()), mesh = g.scene.getObjectByName("player");
    const shader = {...ShaderLib.standard,uniforms:{}};
    mesh.material.onBeforeCompile(shader);
    const {uBones,uGaze,uSmile} = shader.uniforms, row = uBones.value.image.data;
    const {body,outfits} = mesh.geometry.userData;
    assert.equal(body.id,who);
    const legs = playerLegs(mesh.geometry,null,null,row);
    const joint = j => {
      const [x,y,z] = body.joints.slice(3*j,3*j+3);
      const at = o => row[o]*x+row[o+1]*y+row[o+2]*z+row[o+3];
      return new Vector3(at(12*j),at(12*j+4),at(12*j+8)).multiplyScalar(body.scale);
    };
    const tick = () => {
      system.update(.05);
      mesh.material.onBeforeRender(null,g.scene,g.camera,mesh.geometry,mesh);
    };
    tick();
    assert(!mesh.material.colorWrite);
    const origin = g.focus.clone(), input = {...g.input}, camera = g.camera.position.clone();
    g.selfPortrait = mark;
    let feet, previous, left = Infinity, right = -Infinity, maxClearance = 0;
    for (let i=0; i<=120; i++) {
      mark.time = i/20;
      mark.wave = mark.time<3.1 || mark.time>4.5;
      env.uTime.value = mark.time+2.36;
      tick();
      assert(mesh.visible && mesh.castShadow && mesh.material.colorWrite && mesh.material.depthWrite);
      assert.deepEqual(mesh.geometry.drawRange,outfits.full.walk);
      assert(row.every(Number.isFinite));
      assert(g.focus.equals(origin) && g.heading===-1.1 && g.camera.position.equals(camera));
      assert.deepEqual(g.input,input);
      assert.equal(uGaze.value.z,0,"blink in photo");
      assert(uSmile.value>0);
      const shoes = [joint(JOINT.footL),joint(JOINT.footR)];
      feet ??= shoes.map(p => p.clone());
      for (const side of [0,1]) {
        assert(shoes[side].distanceTo(feet[side])<.0004,"foot slid");
        const foot = shoes[side].applyQuaternion(mesh.quaternion).add(mesh.position);
        const clearance = legs.sole(side)*body.scale+mesh.position.y-floor(foot.x);
        maxClearance = Math.max(maxClearance,Math.abs(clearance));
        assert(Math.abs(clearance)<.008,who+" shoe clearance "+clearance);
      }
      const wrist = joint(JOINT.foreR+1);
      if (previous) for (const j of [JOINT.armR,JOINT.foreR,JOINT.foreR+1]) {
        // The trace of the relative rotation catches wrist flips even
        // when the wrist joint itself stays on the intended path.
        const start = j*12;
        let trace = 0;
        for (let k=0;k<12;k++) if (k%4!==3) trace+=previous[start+k]*row[start+k];
        const angle = Math.acos(Math.max(-1,Math.min(1,(trace-1)/2)));
        assert(angle<.78,who+" joint "+j+" jumps "+angle+" rad at "+mark.time+" s");
      }
      previous = row.slice();
      if (i>=20 && i<=60) {
        assert(wrist.y>1.38 && wrist.x<-.23 && wrist.x>-.62,"wave covers face or misses frame");
        left = Math.min(left,wrist.x);
        right = Math.max(right,wrist.x);
      }
      if (i===84) assert(wrist.y<1.02,"relaxed hand stayed up");
    }
    assert(right-left>.05,"wave motion");
    motion.matches=true;
    tick();
    const calm = row.slice();
    mark.time+=1.23;
    tick();
    assert.deepEqual(row,calm,"reduced motion should hold the pose");
    g.selfPortrait=undefined;
    tick();
    assert(!mesh.material.colorWrite && !mesh.material.depthWrite);
    assert.equal(uSmile.value,0);
    assert(mesh.position.distanceTo(origin)<.006);
    assert.equal(g.scene.children.filter(o=>o.name==="player").length,1);
    console.log("PASS",who,"portrait and return to first person, sole error (mm)",(maxClearance*1000).toFixed(2));
  } finally { await vite.close(); }
}
