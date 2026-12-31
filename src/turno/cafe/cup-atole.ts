import {
  BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Sphere, Vector3,
} from "three";
import { reducedMotion } from "../../core/camera/boom";
import { dress } from "../../core/env";
import { wettedRadius } from "./cup-clay";

// Heights (mm) measured from the volume of the inner profile, every tenth
// of a jug, with finer samples on the first pour into the rounded base.
const levels=[12.8,27.14,37.08,46.15,54.91,63.65,72.63,82.15,92.47,103.33,114];
export function level(t:number) {
  if (t<.01) return 12.8+260*t;
  if (t<.05) return 15.4+148.75*(t-.01);
  if (t<.1) return 21.35+115.8*(t-.05);
  const j=Math.min(9,Math.floor(t*10));
  return levels[j]+(levels[j+1]-levels[j])*(t*10-j);
}

// The swirl of canela, tiny bubbles beside the rim and creamy traces
// of the spoon follow the meniscus. No second canvas upload on first pour.
const cinnamon=/* glsl */`
{
  float r=length(vAtole);
  float w=atan(vAtole.y,vAtole.x+.00001)+7.75*r;
  float froth=.5+.5*sin(3.*w+.7*sin(5.*w));
  float crema=1.-smoothstep(.015,.075,abs(r-.914-.024*froth));
  float milk=clamp(.71*crema+.24*pow(froth,4.)+.26*(1.-r),0.,1.);
  vec3 maiz=mix(vec3(.77,.41,.138),vec3(1.,.83,.523),milk);
  vec2 cell=21.*vAtole;
  vec3 p=fract(floor(cell).xyx*vec3(.1169,.1031,.13787));
  p+=dot(p,p.yzx+19.19);
  vec3 seed=fract((p.xxy+p.yzz)*p.zyx);
  float size=.028+.164*seed.z*seed.z+.144*crema;
  vec2 d=fract(cell)-.25-.5*seed.xy;
  float aa=max(.015,length(fwidth(cell))*.4);
  float dotMask=(1.-smoothstep(size-aa,size+aa,length(d)))*(1.-smoothstep(.1,.4,aa));
  float bubble=crema*(1.-smoothstep(.4,.93,length(d)/size+.96*d.x));
  vec3 fleck=mix(vec3(.149,.031,.009),vec3(1.,.982,.743),bubble);
  diffuseColor.rgb=mix(maiz,fleck,dotMask*(.29+.56*max(froth,crema)));
  totalEmissiveRadiance+=diffuseColor.rgb*(.075+.34*uNight);
}
`;

function surface(sides:number) {
  const points=[0,0,0],uv=[.5,.5],idx:number[]=[];
  // Concave meniscus catching a narrow highlight just inside the glaze.
  for (const [r,h] of [[.85,0],[.94,.002],[.976,.017],[1,.046]]) {
    const start=points.length/3;
    for (let i=0;i<sides;i++) {
      const a=2*Math.PI*i/sides,x=r*Math.sin(a),z=r*Math.cos(a);
      points.push(x,h,z);uv.push(x*.5+.5,z*.5+.5);
      const j=start+i,k=start+(i+1)%sides;
      if (start===1) idx.push(0,j,k);
      else idx.push(j-sides,j,k,k,k-sides,j-sides);
    }
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(points,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function vapor() {
  const n=18,count=3*(n+1)*3;
  const point=new BufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage);
  const tint=new BufferAttribute(new Float32Array(count*4),4);
  const geo=new BufferGeometry(),index:number[]=[];
  for (let i=0;i<count;i+=3) {
    const j=i/3%(n+1),t=j/n;
    const alpha=.154*Math.sin(t*Math.PI)**.8*(1-t*.57);
    for (let k=0;k<3;k++) tint.setXYZW(i+k,1,.957,.82,k===1?alpha:0);
    if (j) index.push(i-3,i-2,i,i,i-2,i+1,i-2,i-1,i+1,i+1,i-1,i+2);
  }
  geo.setAttribute("position",point);
  geo.setAttribute("color",tint);
  geo.setIndex(index);
  geo.boundingSphere=new Sphere(new Vector3(0,.058,0),.12);
  const material=new MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:DoubleSide});
  material.forceSinglePass=true;
  const mesh=new Mesh(geo,material);
  mesh.name="Vapor de atole";
  let age=1.4;
  function wave() {
    for (let i=0;i<3;i++) {
      const axis=i===0?-.73:i===1?.76:.03;
      for (let j=0;j<=n;j++) {
        const t=j/n,a=age*(1.5+i*.34)-9*t+i*2.85;
        const x=(i-1)*.016+t*.011*Math.sin(a)+.008*t*t;
        const z=i===1?-.011:.009*t*Math.cos(a*.7);
        const w=(.006+.019*t)*(1+.23*Math.sin(a*1.38));
        const y=t*(i===1?.136:.109);
        for (let k=-1;k<=1;k++) point.setXYZ(3*((n+1)*i+j)+k+1,
          x+k*w*Math.cos(axis),y,z+k*w*Math.sin(axis));
      }
    }
    point.needsUpdate=true;
  }
  wave();
  return {mesh,update(dt:number) {
    if (dt>0 && !reducedMotion()) {age+=dt;wave();}
  }};
}

export function serve(small:boolean) {
  const root=new Group();
  const material=dress(new MeshStandardMaterial({roughness:.25}),"atole",shader=>{
    shader.vertexShader="varying vec2 vAtole;\n"+shader.vertexShader
      .replace("#include <uv_vertex>", "vAtole=uv*2.-1.;");
    shader.fragmentShader="varying vec2 vAtole;\n"+shader.fragmentShader
      .replace("#include <emissivemap_fragment>",cinnamon);
  });
  const milk=new Mesh(surface(small?20:64),material);
  milk.name="Atole de canela";
  root.add(milk);
  const steam=small?undefined:vapor();
  if (steam) root.add(steam.mesh);
  let last=-1;
  function update(dt:number,fill:number) {
    if (fill!==last) {
      last=fill;
      const y=level(fill);
      root.position.y=y*.001;
      // The meniscus rises up to 2.5 mm. Near the round base the side
      // opens quickly enough to expose the disk's edge on a shallow pour.
      const wet=Math.max(wettedRadius(y),wettedRadius(Math.min(115,y+2.65)));
      milk.scale.setScalar(wet);
      if (steam) steam.mesh.scale.setScalar(Math.sqrt(fill));
    }
    steam?.update(dt);
  }
  return {root,update,dispose() {
    root.removeFromParent();
    milk.geometry.dispose();material.dispose();
    steam?.mesh.geometry.dispose();steam?.mesh.material.dispose();
  }};
}
