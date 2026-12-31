// Node 22. Exercise the actual café meshes without WebGL, a DOM or a Vite server.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { Box3, Raycaster, Scene, SRGBColorSpace, Vector3 } from "three";
import { transformSync } from "rolldown/utils";

const src=new URL("../src/",import.meta.url);
const hooks=registerHooks({
  resolve(path,ctx,next) {
    if (!ctx.parentURL?.startsWith(src.href) || !path.startsWith(".")) return next(path,ctx);
    return {url:new URL(path.endsWith(".json")?path:path+".ts",ctx.parentURL).href,shortCircuit:true};
  },
  load(url,ctx,next) {
    if (!url.startsWith(src.href)) return next(url,ctx);
    const file=new URL(url),text=readFileSync(file,"utf8");
    const source=url.endsWith(".json")?"export default "+text:transformSync(file.pathname,text).code;
    return {format:"module",shortCircuit:true,source};
  },
});
const {createCup}=await import("../src/turno/cafe/cup.ts");
const {createPour}=await import("../src/turno/cafe/pour.ts");
const {onPeg}=await import("../src/turno/cafe/rack.ts");
const {CAFE_HOOKS}=await import("../src/turno/cafe/site.ts");
hooks.deregister();

function release(scene,...items) {
  const counts=new Map();
  scene.traverse(m=>{
    if (!m.isMesh) return;
    for (const r of [m.geometry,m.material,m.material.map]) if (r && !counts.has(r)) {
      counts.set(r,0);
      r.addEventListener("dispose",()=>counts.set(r,counts.get(r)+1));
    }
  });
  for (const item of items) {item.dispose();item.dispose();}
  assert.equal(scene.children.length,0);
  for (const [r,count] of counts) assert.equal(count,1,"release "+(r.name||r.type)+" once");
}

for (const tier of ["high","low"]) {
  const g={quality:{tier,mobile:tier==="low"}};
  await test(tier+" · paint rays follow the glaze and the hook fits both cups",()=>{
    for (const small of [false,true]) {
      const scene=new Scene(),art={width:small?512:1024,height:small?192:384};
      const cup=createCup(g,art,small),map=cup.paint.material.map,version=map.version;
      scene.add(cup.root);
      assert.equal(map.image,art);
      assert(map.flipY && map.colorSpace===SRGBColorSpace);
      cup.refresh();assert(map.version>version);
      const bounds=new Box3().setFromObject(cup.root);
      assert(bounds.min.y===0 && Math.abs(bounds.max.y-.125)<.001);
      for (const u of [.32,.43,.5,.61,.68]) for (const v of [.08,.5,.92]) {
        const a=(u-.5)*2*Math.PI,x=Math.sin(a),z=Math.cos(a);
        const ray=new Raycaster(new Vector3(.33*x,.014+.097*v,.33*z),new Vector3(-x,0,-z));
        const [hit]=ray.intersectObject(cup.paint);
        assert(hit && Math.abs(hit.uv.x-u)<.002 && Math.abs(hit.uv.y-v)<.008,"paint orientation");
      }
      const hook=small?"window":"counter",peg=CAFE_HOOKS[hook];
      onPeg(cup,hook);cup.root.updateMatrixWorld(true);
      assert(cup.handle.clone().applyMatrix4(cup.root.matrixWorld).distanceTo(peg)<1e-7);
      // 24 mm brass shaft. Rays on its circumference must see daylight,
      // then hit the loop immediately above it.
      const probe=new Raycaster(new Vector3(),new Vector3(0,0,-1));
      const hits=(x,y)=>{
        probe.ray.origin.set(peg.x+x,peg.y-.012+y,peg.z+.16);
        return probe.intersectObject(cup.root,true).length;
      };
      for (let i=0;i<20;i++) assert(!hits(.012*Math.sin(i*Math.PI/10),.012*Math.cos(i*Math.PI/10)));
      assert(hits(0,.014),"handle rests on peg");
      release(scene,cup);
      assert(art.width&&art.height,"the caller still owns the canvas");
    }
  });

  await test(tier+" · a continuous pour lands inside the rising surface and reverses cleanly",()=>{
    const scene=new Scene(),cup=createCup(g,{width:1024,height:384}),pour=createPour(g);
    scene.add(cup.root,pour.root);
    const jug=pour.root.getObjectByName("Jarra de peltre"),bounds=new Box3();
    const liquid=pour.root.getObjectByName("Hilo de atole").geometry;
    const p=liquid.getAttribute("position"),top=new Raycaster(new Vector3(0,.3,0),new Vector3(0,-1,0));
    let last=0;
    for (let i=0;i<=240;i++) {
      const t=i/240,fill=pour.sample(t),version=p.version;
      assert(fill>=last && fill<=1 && fill-last<.011,"monotonic, continuous volume");
      assert.equal(pour.sample(t),fill);assert.equal(p.version,version,"no upload while held");
      if (t<.19) assert.equal(fill,0);
      if (t>.87) assert.equal(fill,1);
      if (i%12===0 && t<1) {
        bounds.setFromObject(jug,true);
        assert(bounds.min.y>.08,"the pitcher clears the table");
        if (t>.22 && t<.8) assert(jug.rotation.z>.7 && bounds.min.x<.05,"spout above the cup");
      }
      last=fill;
      cup.update(1/96,fill);
      if (t<.23 || t>.8) continue;
      cup.root.updateMatrixWorld(true);
      const [surface]=top.intersectObject(cup.root.getObjectByName("Atole de canela"));
      let mouth=false,impact=false;
      for (let k=0;k<liquid.drawRange.count;k++) {
        const j=liquid.index.getX(k),x=p.getX(j),y=p.getY(j),z=p.getZ(j);
        assert(Number.isFinite(x+y+z));
        if (y>.112 && y<.129) {
          assert(Math.hypot(x,z)<.045,"the thread clears the rolled rim");
          mouth=true;
        }
        if (Math.abs(y-surface.point.y)<.0002 && Math.hypot(x,z)<.019) impact=true;
      }
      assert(mouth && impact,"the jet reaches the actual cup surface");
    }
    assert(!pour.root.visible);
    cup.root.updateMatrixWorld(true);
    assert(Math.abs(top.intersectObject(cup.root.getObjectByName("Atole de canela"))[0].point.y-.114)<.0001);
    const middle=pour.sample(.5),still=p.array.slice();
    assert(middle>.43 && middle<.5);
    assert.equal(pour.sample(0),0);cup.update(0,0);
    assert(pour.root.visible && !cup.root.getObjectByName("Atole de canela").parent.visible);
    assert.equal(pour.sample(.5),middle);assert.deepEqual(p.array,still);
    release(scene,cup,pour);
  });
}
