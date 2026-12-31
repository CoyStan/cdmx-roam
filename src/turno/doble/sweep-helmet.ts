import { BufferGeometry, Color, Float32BufferAttribute, Shape, ShapeGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CAT, Kit } from "../../world/furniture-models";
import { ahorita } from "../ahorita";

const amber=0xff970c, ink=0x202024, trim=0x302f34, steel=0xbcb89f, ivory=0xffefc9, teak=0x924525;
const metal=CAT.METAL;
type Point=[number,number,number];

// Match the scooter's colour, cut and webbing. All surfaces, including
// the actual service mark, share the street material and a single draw.
function append(k:Kit,g:BufferGeometry,hex:number,category=0) {
  const {position:p,normal:n}=g.attributes,start=k.pos.length/3;
  const rgb=new Color(hex).toArray().map(v=>Math.round(Math.sqrt(v)*255));
  for(let i=0;i<p.count;i++) {
    k.pos.push(p.getX(i),p.getY(i),p.getZ(i));
    k.nor.push(n.getX(i)*127,n.getY(i)*127,n.getZ(i)*127);
    k.tone.push(rgb[0],rgb[1],rgb[2],category);
  }
  if (g.index) for(const j of g.index.array) k.idx.push(start+j);
  else for(let i=0;i<p.count;i++) k.idx.push(start+i);
  g.dispose();
}
function carrier(k:Kit) {
  // Low folding luggage stool. The rubber feet sit on the plaza and the
  // case clears the paving so it reads in the wide group portrait.
  for (const s of [-1,1]) {
    k.pipe([[s*.19,.022,.196],[s*.19,.394,-.196]],.019,.021,6,teak)
      .pipe([[s*.149,.022,-.196],[s*.149,.394,.196]],.019,.021,6,teak)
      .pipe([[s*.126,.205,0],[s*.216,.205,0]],.018,.018,7,steel,metal)
      .box(s*.19,.015,.196,.047,.03,.048,ink)
      .box(s*.149,.015,-.196,.047,.03,.048,ink)
      .box(0,.089,.126*s,.34,.028,.034,teak);
  }
  k.box(0,.407,0,.456,.024,.43,ink);
  const deck=(y:number,w:number,h:number,d:number,r:number,hex:number,cat=0)=>
    append(k,new RoundedBoxGeometry(w,h,d,1,r).translate(0,y,0),hex,cat);
  deck(.44,.49,.042,.487,.017,ink);
  deck(.625,.498,.347,.466,.038,trim);
  deck(.557,.503,.037,.47,.014,0xe1d4b8,CAT.WARM);
  deck(.786,.515,.067,.483,.022,ink);
  deck(.807,.518,.012,.486,.005,amber);
  deck(.826,.51,.033,.475,.016,0x48454a);
  for(const s of [-1,1]) {
    const x=.181*s;
    k.box(x,.609,.235,.028,.321,.013,ink)
      .box(x,.718,.245,.039,.047,.013,steel,metal)
      .box(x,.718,.254,.023,.028,.006,ink)
      .box(x,.652,.246,.031,.06,.005,trim)
      .box(x,.619,.248,.028,.006,.004,amber)
      .box(.249*s,.66,0,.012,.095,.18,ink)
      .box(.257*s,.66,0,.006,.029,.134,ivory)
      .box(.26*s,.66,.051,.008,.033,.031,amber);
  }
  const logo=new ShapeGeometry(ahorita.map(path=>{
    const shape=new Shape();
    path.forEach(([x,y],i)=> i===0 ? shape.moveTo(x,-y) : shape.lineTo(x,-y));
    return shape;
  }));
  append(k,logo.translate(-15,16,0).scale(.0085,.0085,1).translate(0,.673,.235),0xffbf00,CAT.WARM);
}

function helmet(k:Kit) {
  const start=k.pos.length;
  // The same lifted brow and dropped ear panels as the player helmet.
  // When parked, the smoked shield clicks down into the chin guard.
  const surface=(nx:number,ny:number,color:number,kind:number,at:(u:number,v:number)=>Point)=>{
    const xyz:number[]=[],idx:number[]=[];
    for (let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) {
      const n=xyz.length/3;
      xyz.push(...at(i/nx,j/ny));
      if(i<nx && j<ny) idx.push(n,n+1,n+nx+1,n+1,n+nx+2,n+nx+1);
    }
    const geo=new BufferGeometry();
    geo.setAttribute("position",new Float32BufferAttribute(xyz,3));geo.setIndex(idx);
    geo.computeVertexNormals();append(k,geo,color,kind);
  };
  const lip=(a:number)=>{
    const t=Math.max(0,Math.min(1,(Math.cos(a)-.4)/.24));
    return -.101+.139*t*t*(3-2*t);
  };
  const shell=(a:number,y:number,r:number):Point=>[.135*r*Math.sin(a),y,.157*r*Math.cos(a)];
  const tau=Math.PI*2;
  surface(28,9,amber,metal,(u,v)=>{
    const a=tau*u,edge=lip(a),s=Math.max(0,(9*v-2)/7),arc=1.552*s;
    const y=v<2/9?edge+(.048-edge)*v*4.5:.048+.126*Math.sin(arc);
    const radius=Math.cos(arc)*(1-.055*Math.max(0,1-v*4.5)**2);
    return shell(a,y,radius);
  });
  k.ball(0,.174,0,.004,6,3,amber,metal,.05);
  surface(28,1,ink,0,(u,v)=>shell(tau*u,lip(tau*u)-.013+.017*v,.952+.016*v));
  const lower=(u:number,v:number):Point=>{
    const a=(u-.5)*2.46;
    return [.129*Math.sin(a),-.107+v*.055,.167*Math.cos(a)];
  };
  surface(16,1,amber,metal,lower);
  surface(16,1,ink,0,(u,v)=>lower(u,-.14+.18*v));
  surface(16,1,ink,0,(u,v)=>lower(u,.97+.13*v));
  const visor=(u:number,v:number,lift=0):Point=>{
    const a=(u-.5)*2.79,bulge=1+.039*Math.sin(v*Math.PI)+lift;
    return [.141*bulge*Math.sin(a),-.055+.095*v+.016*Math.sin(a)**2,.167*bulge*Math.cos(a)];
  };
  surface(20,4,0x183445,CAT.GLASS,visor);
  surface(20,1,ink,0,(u,v)=>visor(u,.954+.084*v,.007));
  surface(20,1,ink,0,(u,v)=>visor(u,.067*v,.007));
  // Reflected ribbon of sky, two highlights and the shield hinges.
  surface(20,1,0x538191,CAT.GLASS,(u,v)=>visor(u,.72+u*.078+v*.132,.007));
  surface(4,1,0xe5e2cc,CAT.GLASS,(u,v)=>visor(.21+u*.092+v*.025,.5+v*.295,.012));
  surface(4,1,0x92b6b7,CAT.GLASS,(u,v)=>visor(.317+u*.022+v*.032,.45+v*.33,.012));
  for (const s of [-1,1]) {
    k.pipe([[s*.13,.01,.03],[s*.145,.01,.03]],.022,.022,12,ink)
      .pipe([[s*.145,.01,.03],[s*.149,.01,.03]],.02,.012,10,steel,metal)
      .box(s*.149,.01,.03,.003,.011,.008,ink)
      .box(s*.012,-.077,.166,.015,.005,.007,ink);
  }
  k.box(0,.057,.155,.043,.012,.008,ink,0,0,-.14)
    .box(0,.058,.16,.025,.004,.004,steel,metal);
  // Sit on the black rubber ring. Turn slightly towards the courier,
  // so the visor and a hinge both read in the left-hand exposure.
  const c=Math.cos(.61),s=Math.sin(.61);
  for (let i=start;i<k.pos.length;i+=3) {
    const x=k.pos[i],z=k.pos[i+2],nx=k.nor[i],nz=k.nor[i+2];
    k.pos[i]=c*x+s*z; k.pos[i+1]+=.9575; k.pos[i+2]=c*z-s*x;
    k.nor[i]=c*nx+s*nz;k.nor[i+2]=c*nz-s*nx;
  }
  // Unfastened chin strap and its red snap left on the lid.
  k.pipe([[-.096,.862,.035],[-.163,.85,.064],[-.201,.847,.118]],.009,.007,5,ink)
    .box(-.204,.85,.12,.026,.013,.032,0xd4361b,0,-.3);
}

export function deliveryGear() {
  const k=new Kit();
  carrier(k);helmet(k);
  return k.geometry();
}
