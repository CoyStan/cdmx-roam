// node scripts/test-mono-ribbon.mjs — no WebGL, browser or DOM.
import assert from "node:assert/strict";
import { DoubleSide, Raycaster, Vector3 } from "three";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";
const source=new URL("../src/turno/mono/ribbon.ts",import.meta.url);
const hooks=registerHooks({
  load(url,ctx,next) {
    if(url!==source.href) return next(url,ctx);
    return {format:"module",source:transformSync(source.pathname,readFileSync(source,"utf8")).code,shortCircuit:true};
  }
});
const {makeRibbon}=await import(source.href);
hooks.deregister();

// Project at 38 px/metre. Compare the two ears in luma, using a box
// filter to approximate a mip three levels down. Exclude the knot/star.
function pattern(mesh){
 const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1)),out=new Map(),tex=mesh.material.map.image;
 const hits=[];
 for(let row=0;row<14;row++)for(let col=-19;col<19;col++){
    if(Math.abs(col)<4)continue;
    ray.ray.origin.set((col+.5)/38,(row+.5)/38,1);
    hits.length=0;ray.intersectObject(mesh,false,hits);if(!hits.length)continue;
    const {uv}=hits[0];
    const i=Math.floor(uv.x*tex.width/8)*8,j=Math.floor(uv.y*tex.height/8)*8;
    let light=0;
    for(let dx=0;dx<8;dx++)for(let dy=0;dy<8;dy++) {
      const k=4*((j+dy)*tex.width+i+dx);
      light+=.2126*tex.data[k]+.7152*tex.data[k+1]+.0722*tex.data[k+2];
    }
    out.set(row*38+col+19,light/64);
 }return out;
}

function compare(a,b) {
  let total=0,count=0;
  for(const [k,value] of a) if(b.has(k)) {total+=Math.abs(value-b.get(k));count++;}
  assert(count>200,"loop silhouette");
  return total/count;
}
const patterns=[];
for(const tone of ["coral","azul"]) {
  const large=makeRibbon(tone),small=makeRibbon(tone,true);
  const map=large.root.children[0].material.map;
  assert.equal(map,small.root.children[0].material.map);
  let freed=0;
  map.addEventListener("dispose",()=>freed++);
  const faces=[];
  for(const bow of [large,small]) {
    const [mesh]=bow.root.children, g=mesh.geometry;
    assert.equal(bow.root.children.length,1);
    assert.equal(mesh.material.side,DoubleSide);
    assert(g.index.count/3<=(bow===large?1800:500));
    const p=g.getAttribute("position"), normal=g.getAttribute("normal");
    const still=p.array.slice();
    const box=(l,r,t,time=0,calm=true)=>{
      bow.pose(l,r,t,time,calm);
      g.computeBoundingBox();
      for(const a of [p,normal])assert(a.array.every(Number.isFinite));
      for(let i=0;i<p.count;i++)
        assert(g.boundingSphere.containsPoint(new Vector3().fromBufferAttribute(p,i)));
      return g.boundingBox.clone();
    };
    const loose=box(0,0,0),left=box(1,0,0),right=box(0,1,0);
    assert(loose.min.y<-.80 && loose.max.x<.34 && loose.min.x>-.34);
    assert(left.min.x<-.49 && left.max.x<.34);
    assert(right.min.x>-.34 && right.max.x>.49);
    const open=box(1,1,0),tied=box(1,1,1);
    assert(tied.min.y>open.min.y+.04 && tied.max.y>open.max.y);
    assert.equal(tied.max.x-tied.min.x,1);
    assert(tied.min.z<-.12 && tied.max.z>.12);
    for(let t=0;t<1;t+=.125)box(t,1-t,t,2*t,false);
    box(1,1,1,0,false);
    assert.notDeepEqual(p.array,still);
    box(1,1,1,0,true);
    assert.deepEqual(p.array,still);
    const revision=p.version;
    box(1,1,1,16,true);
    assert.equal(p.version,revision,"no uploads on held still frames");
    const face=pattern(mesh);
    for(const side of [false,true])
      assert([...face].filter(([k,v])=>(k%38>=19)===side && v>130).length>16,"visible ivory thread on both ears");
    faces.push(face);
    let releases=0;
    for(const obj of [mesh.material,g])obj.addEventListener("dispose",()=>releases++);
    bow.dispose();bow.dispose();
    assert.equal(releases,2);
    assert.equal(freed,bow===large?0:1,"sibling bows retain their weave");
  }
  assert(compare(...faces)<8,"miniature must show the same pattern");
  patterns.push(faces);
}
for(const i of [0,1]) {
  const delta=compare(patterns[0][i],patterns[1][i]);
  assert(delta>25,"the pattern must distinguish the two cabs in grayscale");
  console.log(i?"Mirror":"Hero","38px luma difference",delta.toFixed(1));
}
