import {
  BufferAttribute, BufferGeometry, DataTexture, DoubleSide, DynamicDrawUsage, Group,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, Sphere, SRGBColorSpace, Vector3,
} from "three";

export type Thread="coral"|"azul";
const pi=Math.PI, sin=Math.sin, cos=Math.cos;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const ease=(t:number)=>t*t*(3-2*t);

// Across the roll, then along it. The loops use the patterned half;
// the ends use the plain half, with one embroidered five-point star.
// Use the same cloth at mirror and close-up scale, including its mipmaps.
function weave(tone:Thread) {
  const coral=tone==="coral", dye=coral?0xed3027:0x1945ed, dark=coral?0x88151d:0x102784;
  const ivory=0xfff6d6, gold=0xffbe55, pixels=new Uint8Array(64*256*4);
  for (let y=0;y<256;y++) for (let x=0;x<64;x++) {
    const edge=Math.min(x,63-x);
    let thread=dye;
    if (edge<2) thread=dark;
    else if (edge<4) thread=gold;
    else if (edge===5 && y%7<4) thread=ivory;
    else if (edge>6 && y<128) {
      if (coral) {
        // Staggering makes a row of distinct round dots survive the folds.
        const row=Math.round((y-6)/12);
        const dx=(x-(row%2?41:22))/9.5, dy=(y-6-12*row)/4.8;
        if (dx*dx+dy*dy<1) thread=ivory;
      } else if ((y+x*.22+3)%18<5.8) thread=ivory;
    } else if (y>189 && edge>7) {
      const a=x-31.5,b=(y-216)*1.55;
      const sector=Math.acos(cos(Math.atan2(a,-b)*5))/5;
      // Intersect a radial line with the straight edge of a star point.
      const r=Math.hypot(a,b)*(cos(sector)+3.078*sin(sector));
      if (r<22) thread=r>17 ? gold : ivory;
    }
    const grain=(y%2?.94:1)*(x%4===1?.96:1);
    const i=(y*64+x)*4;
    pixels[i]=(thread>>16)*grain;
    pixels[i+1]=(thread>>8&255)*grain;
    pixels[i+2]=(thread&255)*grain;
    pixels[i+3]=255;
  }
  const map=new DataTexture(pixels,64,256);
  map.colorSpace=SRGBColorSpace;
  map.generateMipmaps=true;
  map.anisotropy=2;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.needsUpdate=true;
  return map;
}
const rolls=new Map<Thread,{map:DataTexture;uses:number}>();

// The knot sits on the origin, camera on +Z. Only the two folds, the
// returning lengths and the wrap are exposed. Their ends meet inside it.
export function makeRibbon(tone:Thread,small=false) {
  const root=new Group(), geometry=new BufferGeometry();
  const roll=rolls.get(tone)??{map:weave(tone),uses:0};
  rolls.set(tone,roll);roll.uses++;
  const material=new MeshStandardMaterial({
    side:DoubleSide,map:roll.map,vertexColors:true,roughness:.79,
    emissiveMap:roll.map,emissive:0xffffff,emissiveIntensity:.21,
  });
  const bow=new Mesh(geometry,material);
  bow.name="El moñito · "+tone;
  root.add(bow);

  const across=small?4:8, loop=small?14:26, tail=small?10:18, band=small?12:20;
  const count=(across+1)*(2*(loop+tail)+band+5);
  const points=new BufferAttribute(new Float32Array(3*count),3).setUsage(DynamicDrawUsage);
  const uv=new BufferAttribute(new Float32Array(2*count),2);
  const color=new BufferAttribute(new Uint8Array(3*count),3,true);
  const index:number[]=[];
  let n=0;
  // Dark backing folds under a bright outer face. The shallow grooves
  // nearest the knot are compressed across the width of the ribbon.
  function patch(rows:number,start:number,end:number,kind:"loop"|"tail"|"knot") {
    for (let i=0;i<=rows;i++) {
      const t=i/rows;
      for (let j=0;j<=across;j++,n++) {
        const u=j/across,w=u*2-1;
        uv.setXY(n,(.5+u*63)/64,(start+(end-start)*t)/256);
        const light=kind==="loop" ? (.66+.34*sin(2*pi*t))*(.65+.35*sin(pi*t)) :
          kind==="tail" ? .97-.5*(1-t)**5 : .97;
        const shade=light*(.9+.09*cos(w*2*pi));
        color.setXYZ(n,shade,shade,shade);
        if (i && j) {
          const k=n-across-2;
          index.push(k,k+1,n,k,n,n-1);
        }
      }
    }
  }
  patch(loop,3,125,"loop");patch(loop,3,125,"loop");
  patch(tail,134,188,"tail");patch(tail,134,249,"tail");
  patch(band,134,188,"knot");
  geometry.setAttribute("position",points);
  geometry.setAttribute("normal",new BufferAttribute(new Float32Array(3*count),3).setUsage(DynamicDrawUsage));
  geometry.setAttribute("color",color);
  geometry.setAttribute("uv",uv);
  geometry.setIndex(index);
  geometry.boundingSphere=new Sphere(new Vector3(0,-.22,0),.8);

  function tie(l:number,r:number,pull:number) {
    n=0;
    // Each ear bends through depth and curls all the way back into
    // the knot. Lift the outer fold as that side feeds out of the tail.
    for (let side=-1;side<=1;side+=2) {
      const opened=side<0?l:r;
      const reach=.218+.242*opened;
      const lift=-.087+.187*opened+.046*pull-.018*side;
      for (let i=0;i<=loop;i++) {
        const a=pi*i/loop,s=sin(a),c=cos(a),front=2*s*c;
        const span=(.046-.013*pull)+s*(.065+.045*opened);
        const x=.018+reach*s;
        const y=s*lift+.065*front;
        const z=.122*front+.023*c+.012*s;
        for (let j=0;j<=across;j++) {
          const w=2*j/across-1;
          const pleat=(.019-.013*s)*cos(2*pi*w)*c;
          points.setXYZ(n++,side*(x+(.069-.047*opened)*w*s),
            y+span*w,z+.038*w*s*c+.015*(1-w*w)*c+pleat);
        }
      }
    }
    for (let side=-1;side<=1;side+=2) {
      const opened=side<0?l:r, loose=1-opened;
      const length=.503+.029*side+.21*loose+.053*(1-pull);
      for (let i=0;i<=tail;i++) {
        const t=i/tail,s=sin(t*pi),sweep=sin(2*pi*t+.48*side);
        const x=.02+t*(.26-.08*loose+.028*side)+(.048-.011*side)*sweep*s;
        const y=-.021-length*t;
        const z=-.047+.063*t*sweep;
        const span=.058+.038*sin(t*1.95);
        for (let j=0;j<=across;j++) {
          const w=2*j/across-1;
          // Ease the centre of the V back over several rows so the
          // cut edge never doubles over the previous strip of fabric.
          const cut=.064*clamp((t-.83)/.17)*(1-Math.abs(w));
          points.setXYZ(n++,side*(x+span*w-.43*cut),
            y+(.017+.018*t)*w+cut,z+.039*w*sin(4*t+side)+.014*(1-w*w));
        }
      }
    }
    // A slightly twisted, barrel-shaped wrap. The seam is tucked at the back.
    for (let i=0;i<=band;i++) {
      const a=pi*(2*i/band-1),c=cos(a),s=sin(a);
      for (let j=0;j<=across;j++) {
        const w=2*j/across-1;
        points.setXYZ(n++,(.111-.032*pull+.009*c)*w+.021*s,
          (.131-.027*pull)*s-.012*w,
          .018+(.142-.022*pull+.018*(1-w*w))*c);
      }
    }
    geometry.computeVertexNormals();
  }
  // A breeze flexes entire rows, leaving the pleats and their lighting
  // unchanged. Keep the rest pose only for bows that actually move.
  let lastLeft=-1,lastRight=-1,lastTight=-1,lastTime=-1,dead=false;
  let rest:Float32Array|undefined;
  function pose(left:number,right:number,tight:number,time:number,still=false) {
    const l=ease(clamp(left)),r=ease(clamp(right)),pull=ease(clamp(tight));
    const changed=l!==lastLeft || r!==lastRight || pull!==lastTight;
    const clock=still?-Infinity:time;
    if (dead || (!changed && lastTime===clock)) return;
    lastLeft=l;lastRight=r;lastTight=pull;lastTime=clock;
    if (changed) tie(l,r,pull);
    if (!still) {
      if (!rest) rest=new Float32Array(points.array);
      else if (changed) rest.set(points.array);
      let k=0;
      for (let side=-1;side<=1;side+=2) {
        const breeze=.009*sin(2.3*time+side);
        for (let i=0;i<=loop;i++) {
          const rise=breeze*sin(pi*i/loop);
          for (let j=0;j<=across;j++,k+=3) points.array[k+1]=rest[k+1]+rise;
        }
      }
      for (let side=-1;side<=1;side+=2) for (let i=0;i<=tail;i++) {
        const t=i/tail,wave=.022*t*t*sin(2.6*time-4*t+.52*side);
        for (let j=0;j<=across;j++,k+=3) {
          points.array[k]=rest[k]+wave;
          points.array[k+2]=rest[k+2]+wave;
        }
      }
    } else if (changed) rest=undefined;
    else if (rest) points.array.set(rest);
    geometry.boundingBox=null;
    points.needsUpdate=true;
  }
  pose(1,1,1,0,true);
  return {
    root,pose,
    dispose() {
      if (dead) return;
      dead=true;
      geometry.dispose();material.dispose();
      if (!--roll.uses) {roll.map.dispose();rolls.delete(tone);}
    },
  };
}
