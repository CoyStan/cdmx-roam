import { AdditiveBlending, BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial } from "three";
import { env } from "../../core/env";

/** Small pools of lamplight batched into a single transparent draw. No
 * changes to the city's light list or to its shadow pass when going in. */
export function createLamps() {
  const c=document.createElement("canvas");
  c.width=c.height=96;
  const ctx=c.getContext("2d")!;
  const fade=ctx.createRadialGradient(48,48,0,48,48,48);
  for (const [stop,alpha] of [[0,.96],[.2,.71],[.5,.23],[.76,.062],[1,0]])
    fade.addColorStop(stop,"rgba(255,255,255,"+alpha+")");
  ctx.fillStyle=fade; ctx.fillRect(0,0,96,96);
  const pos:number[]=[],uv:number[]=[],indices:number[]=[];
  const patch=(x:number,y:number,z:number,w:number,h:number,isFloor=false,back=false)=>{
    const n=pos.length/3;
    for (const u of [-1,1]) for (const v of [-1,1]) {
      pos.push(x+u*w/2*(back?-1:1),y+(isFloor?0:v*h/2),z-(isFloor?v*h/2:0));
      uv.push((u+1)/2,(v+1)/2);
    }
    indices.push(n,n+2,n+1,n+2,n+3,n+1);
  };
  patch(10.37,.96,-4.105,1.62,1.5);
  patch(10.37,.533,-3.51,.48,.45,true);
  patch(6.58,1.08,-.448,1.42,1.58,false,true);
  patch(6.71,.78,-.91,.88,.57,true);
  const geo=new BufferGeometry(),map=new CanvasTexture(c);
  geo.setAttribute("position",new Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const mat=new MeshBasicMaterial({map,transparent:true,blending:AdditiveBlending,depthWrite:false,color:0xffad47,toneMapped:false});
  const mesh=new Mesh(geo,mat);
  mesh.renderOrder=2;
  return {
    mesh,
    update(dim:number) { mat.opacity=(.33+env.uNight.value*.56)*(1-.82*dim); },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); map.dispose(); c.width=c.height=0; },
  };
}
