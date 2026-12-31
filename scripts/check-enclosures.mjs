// Screen every landmark against its other streaming states. A closed cell
// alone is usually a building interior. Keep only components with evidence
// of entry from a different skin, an arrival, or a drop from accessible land.
// These are leads for the directed walker in check-traps.mjs, not proof that
// every free cell can be reached or that a player cannot jump back out.
import { loadCity, SKINS } from "./headless-world.mjs";
import { writeFileSync } from "node:fs";
const [root=process.cwd(),output,filter] = process.argv.slice(2);
const start=Date.now(), log=(...args)=>console.error(((Date.now()-start)/1000).toFixed(1),...args);
const city=await loadCity({root,log}), {world,heroes,sites,entries,boxes}=city;
const result={sites:0,skins:SKINS,cells:0,closed:0,candidates:[]};
const pos={x:0,z:0}, step=.6;
function grid(x0,z0,w,h,skin) {
  city.skins(skin);
  const size=w*h, height=new Float32Array(size), open=new Uint8Array(size), queue=new Int32Array(size);
  let end=0;
  for(let j=0,index=0;j<h;j++) for(let i=0;i<w;i++,index++){
    const x=x0+i*step,z=z0+j*step;
    const y=world.floor(x,z,.15);
    pos.x=x;pos.z=z;
    if(world.resolve(pos,.32,y) && Math.abs(x-pos.x)+Math.abs(z-pos.z)>.005)continue;
    height[index]=y;
    open[index]=1;
    if(i===0||j===0||i===w-1||j===h-1||world.onRoad(x,z)){
      open[index]=2;queue[end++]=index;
    }
  }
  // Work back from a street or the open perimeter. Do not let a high
  // ledge serve as an exit if the step up to it would be too large.
  const offsets=[-w,w,-1,1];
  for(let at=0;at<end;at++){
    const i=queue[at];
    for(const d of offsets){
      const k=i+d;
      if(open[k]===1 && height[i]-height[k]<.621){open[k]=2;queue[end++]=k;}
    }
  }
  result.cells+=size;
  return {skin,open,height};
}
function inspect(s){
  const box=boxes.get(s.id), anchor=heroes.find(o=>s.id===o.id);
  const points=[[s.x,s.z]];
  if(box)points.push([box.min.x,box.min.z],[box.max.x,box.max.z]);
  if(anchor){const {x,z,w,h}=anchor.field;points.push([x,z],[x+w,z+h]);}
  for(const polygon of entries.get(s.id)?.contours??[])for(const ring of polygon)
    for(let i=0;i<ring.length;i+=2)points.push([ring[i],ring[i+1]]);
  const xs=points.map(p=>p[0]).filter(Number.isFinite),zs=points.map(p=>p[1]).filter(Number.isFinite);
  const x0=Math.min(...xs)-8,z0=Math.min(...zs)-8;
  const w=Math.ceil((Math.max(...xs)+8-x0)/step),h=Math.ceil((Math.max(...zs)+8-z0)/step);
  if(!(w*h>0&&w*h<4e7))throw Error(s.id+" "+w+" "+h);
  const states=SKINS.map(skin=>grid(x0,z0,w,h,skin));
  const a=s.approach_point??s,arrival=Math.round((a.z-z0)/step)*w+Math.round((a.x-x0)/step);
  const offsets=[-w,w,-1,1];
  for(const state of states){
    const {skin,open,height}=state;
    for(let i=0;i<open.length;i++)if(open[i]===1){
      const cells=[i];open[i]=3;
      let witness=-1,entry="";
      for(let at=0;at<cells.length;at++){
        const k=cells[at];
        for(const d of offsets){
          const other=k+d;
          if(open[other]===1 && Math.abs(height[k]-height[other])<.621){open[other]=3;cells.push(other);}
          else if(open[other]===2 && height[other]-height[k]>.62){entry="drop";witness=k;}
        }
        if(witness<0)for(const other of states)if(other.open[k]===2){entry=other.skin;witness=k;break;}
        if(k===arrival){entry="arrival";witness=k;}
      }
      result.closed++;
      if(witness>=0)result.candidates.push({site:s.id,skin,entry,area:+(cells.length*step*step).toFixed(2),
        x:+(x0+witness%w*step).toFixed(3),z:+(z0+Math.floor(witness/w)*step).toFixed(3),y:+height[witness].toFixed(3)});
    }
  }
  result.sites++;
  if(result.sites%10===0||filter)log(s.id,result.sites,result.cells,result.candidates.length);
}
for(const s of sites)if(!filter||filter.split(",").includes(s.id))inspect(s);
if(output)writeFileSync(output,JSON.stringify(result));
log("closed",result.closed,"candidates",result.candidates.length,"sites",result.sites,"cells",result.cells);
