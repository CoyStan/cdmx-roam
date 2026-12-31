import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three";

// Hand-drawn pavement stamps. White takes the colour of the chalk in
// the vertex buffer. The blue-black edge keeps the arrows legible at noon.
function chalkSheet(small:boolean) {
  const paper=document.createElement("canvas");
  paper.width=paper.height=small?256:512;
  const c=paper.getContext("2d")!, ink="#112e3a";
  if (small) c.scale(.5,.5);
  c.lineJoin=c.lineCap="round";
  function stroke(d:string,width:number) {
    const path=new Path2D(d);
    c.strokeStyle=ink;c.lineWidth=width+8;c.stroke(path);
    c.strokeStyle="#fff";c.lineWidth=width;c.stroke(path);
  }
  function mark(path:string) {
    const outline=new Path2D(path);
    c.strokeStyle=ink;c.lineWidth=9;c.stroke(outline);
    c.fillStyle="#fff";c.fill(outline);
  }
  function badge() {
    stroke("M47 204C-17 136 32 23 122 20Q203 16 231 87M236 123Q240 224 136 235Q106 236 80 222",10);
    stroke("M69 60Q111 18 181 55M189 197Q162 220 120 214",4);
    mark("M220 97l10-25 9 23 14 7-14 6-10 21-9-21-19-7Z");
  }
  function camera() {
    stroke("M68 101h31l11-17h38l10 17h33v75H68Z",10);
    stroke("M151 138a24 24 0 1 1-48 0 24 24 0 1 1 48 0M85 87h8M170 119h5",9);
    stroke("M117 136l6-6",5);
  }
  c.save();c.translate(128,128);c.rotate(-.078);c.translate(-128,-128);
  badge();
  stroke("M80 163Q59 123 91 92C133 54 187 94 179 120L131 121Q130 144 174 145L183 165Q172 178 95 176Z",11);
  stroke("M102 135a10 10 0 1 1 0 .1M85 117Q87 103 109 94",7);
  c.restore();
  c.save();c.translate(256,0);badge();camera();c.restore();
  c.save();c.translate(0,256);
  mark("M14 101L55 29Q64 15 73 29L114 101L64 71Z");
  c.restore();
  // Bent arrow bends clockwise, north to east. Reuse it rotated through
  // ninety degrees on the far side of the row.
  c.save();c.translate(128,256);
  mark("M13 114Q13 39 67 39L62 13L117 51L63 88L67 62Q37 60 31 114Z");
  c.restore();
  c.save();c.translate(256,256);
  camera();
  stroke("M35 92V56H76M181 56H221V92M35 160V199H76M181 199H221V160",11);
  c.restore();
  // A dusting of loose pigment. Deterministic so a replay or a quality
  // change does not shift the markings against the photographers' shoes.
  c.globalCompositeOperation="destination-out";
  c.fillStyle="rgba(0,0,0,.34)";
  let seed=701;
  for(let i=0;i<4200;i++) {
    seed=Math.imul(seed,1664525)+1013904223|0;
    c.fillRect(seed&511,(seed>>>11)&511,1+(seed>>>24)%4,1);
  }
  const map=new CanvasTexture(paper);
  map.name="Doble turno · Gis";
  map.colorSpace=SRGBColorSpace;
  map.anisotropy=small?2:4;
  return map;
}

type Stamp={gate:number,step:number};
export function chalk(small:boolean) {
  const map=chalkSheet(small), pat=new BufferGeometry();
  const xyz:number[]=[],uv:number[]=[],idx:number[]=[],trail:Stamp[]=[];
  function tile(u:number,v:number,side:number,turn:number,gate:number,step:number,x:number,y:number,n:number) {
    const top=trail.length*4,s=Math.sin(turn),c=Math.cos(turn);
    trail.push({gate,step});
    for(const [a,b] of [[0,1],[1,1],[1,0],[0,0]]) {
      const right=side*(a-.5), back=side*(.5-b);
      xyz.push(u+right*c+back*s,.012,-v+right*s-back*c);
      uv.push((x+2+(n-4)*a)/512,1-(y+2+(n-4)*b)/512);
    }
    idx.push(top,top+1,top+2,top,top+2,top+3);
  }
  const right=Math.PI/2;
  tile(-7,0,1.58,0,-1,0,0,0,256);
  tile(-7,1.18,.81,0,0,0,0,256,128);
  tile(-6.42,2.19,1.35,.046,0,1,128,256,128);
  for(let i=0;i<4;i++) tile(-5.09+1.18*i,2.65,.82,right+(i%2?.016:-.018),1,i,0,256,128);
  tile(0,2.65,1.61,0,1,4,256,256,256);
  for(let i=0;i<4;i++) tile(1.55+1.18*i,2.65,.82,right+(i%2?-.018:.016),2,i,0,256,128);
  tile(6.42,2.19,1.35,right-.046,3,0,128,256,128);
  tile(7,1.18,.81,Math.PI,3,1,0,256,128);
  tile(7,0,1.58,0,3,2,256,0,256);
  const color=new Float32BufferAttribute(new Float32Array(trail.length*16),4);
  pat.setAttribute("position",new Float32BufferAttribute(xyz,3));
  pat.setAttribute("uv",new Float32BufferAttribute(uv,2));
  pat.setAttribute("color",color);pat.setIndex(idx);
  const mat=new MeshBasicMaterial({map,vertexColors:true,transparent:true,toneMapped:false,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const mesh=new Mesh(pat,mat);
  mesh.name="Doble turno · Marcas del barrido";
  mesh.renderOrder=1;
  let previous=-2,clock=0;
  return {mesh,update(dt:number,dash:boolean,gate:number,calm:boolean) {
    const active=dash?gate:-1;
    // No motion or uploads between steps in reduced-motion mode.
    if (active===previous && (calm || !dash)) return;
    if (active!==previous) {previous=active;clock=0;}
    else clock+=dt;
    for(let i=0;i<trail.length;i++) {
      const item=trail[i], on=item.gate===active, done=item.gate<active;
      const glow=calm || !dash ? 1 : .5+.5*Math.cos(clock*5.5-item.step*1.3);
      const alpha=!dash ? item.gate===-1 || i===trail.length-1 ? .89 : 0
        : on ? .96 : done ? .23 : .67;
      const r=on?1.44:done?.57:1,g=on?.51+.31*glow:.96,b=on?.035:done?.74:.89;
      for(let k=i*4;k<i*4+4;k++) color.setXYZW(k,r,g,b,alpha);
    }
    color.needsUpdate=true;
  },dispose() {
    mesh.removeFromParent();
    mat.dispose();pat.dispose();map.dispose();
    map.image.width=map.image.height=0;
  }};
}
