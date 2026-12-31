import {
  AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, Object3D,
  ShaderMaterial, ShapeUtils, Sphere, Uint8BufferAttribute, Vector2, Vector3, type Texture,
} from "three";
import { env } from "../../core/env";
import { CAT, Kit } from "../../world/furniture-models";
import { crops } from "./theatre-print";

export type XY = [number,number];
export type Point = [number,number,number];
export const cream = 0xffefbf, gold = 0xffbd47, brass = 0xb57239, red = 0xe13635, ink = 0x172139;
export const blue = 0x1951b9, cyan = 0x59c8e6, jade = 0x1f998d, cherry = 0x991935;
export const mix = (a:number,b:number,t:number) => a+(b-a)*t;
export function smooth(t:number) {
  t = Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}

// The cloth, toys and case share one vertex layout. A rigid part has one
// pivot, in its parent's frame, so paper wings and fingers can hinge without
// per-frame vertex uploads or a separate mesh per fold.
export class Rig extends Kit {
  private readonly frame = new Object3D();
  private readonly parts = [this.frame];
  private readonly skin:number[] = [];
  private readonly uv:number[] = [];
  private readonly bulbs:Point[] = [];

  hinge(parent = this.frame) {
    const node = new Object3D();
    this.parts.push(node);
    parent.add(node);
    return node;
  }

  mount(node:Object3D, draw:()=>void) {
    const first = this.pos.length/3, id = this.parts.indexOf(node);
    draw();
    for (let i=first; i<this.pos.length/3; i++) this.skin[i] ??= id;
  }

  // Flat printed pieces, with the same gamma-two inks as the model kit.
  face(hex:number,a:Point,b:Point,c:Point,d?:Point) {
    const first = this.pos.length/3;
    const n = new Vector3().fromArray(b).sub(new Vector3().fromArray(a))
      .cross(new Vector3().fromArray(c).sub(new Vector3().fromArray(a))).setLength(127);
    for (const p of d ? [a,b,c,d] : [a,b,c]) {
      this.pos.push(...p); this.nor.push(n.x,n.y,n.z);
      this.tone.push(hex>>16,(hex>>8)&255,hex&255,0);
    }
    this.idx.push(first,first+1,first+2);
    if (d) this.idx.push(first,first+2,first+3);
  }

  cut(hex:number,z:number,outline:XY[]) {
    const first = this.pos.length/3;
    for (const [x,y] of outline) {
      this.pos.push(x,y,z); this.nor.push(0,0,127);
      this.tone.push(hex>>16,(hex>>8)&255,hex&255,0);
    }
    for (const [a,b,c] of ShapeUtils.triangulateShape(outline.map(([x,y])=>new Vector2(x,y)),[]))
      this.idx.push(first+a,first+b,first+c);
  }

  print(name:keyof typeof crops,x:number,y:number,z:number,w:number,h:number,tilt=0) {
    const [u,v,sw,sh] = crops[name], c = Math.cos(tilt), s = Math.sin(tilt), n = this.pos.length/3;
    for (const [a,b] of [[0,0],[1,0],[1,1],[0,1]]) {
      const dx = w*(a-.5), dy = h*(.5-b), i = this.pos.length/3;
      this.pos.push(x+c*dx-s*dy,y+s*dx+c*dy,z);
      this.nor.push(0,0,127); this.tone.push(255,255,255,0);
      this.uv[i*2]=(u+2+a*(sw-4))/1024;
      this.uv[i*2+1]=1-(v+2+b*(sh-4))/1024;
    }
    this.idx.push(n,n+1,n+2,n,n+2,n+3);
  }

  spark(x:number,y:number,z:number,r:number,hex=gold) {
    this.cut(hex,z,[[x,y+r],[x+r*.19,y+r*.22],[x+r*.81,y],[x+r*.19,y-r*.22],
      [x,y-r],[x-r*.19,y-r*.22],[x-r*.81,y],[x-r*.19,y+r*.22]]);
  }

  lamp(x:number,y:number,z:number) {
    this.disc(x,y,z,.023,9,brass,CAT.GOLD).ball(x,y,z+.008,.015,6,4,0xffe596,CAT.GLOBE);
    this.bulbs.push([x,y,z+.026]);
  }

  finish(map:Texture, airEnd:number, handStart:number) {
    const geo = this.geometry(), count = this.pos.length/3;
    const uv = new Float32Array(count*2);
    for (let i=0;i<uv.length;i++) uv[i] = this.uv[i] ?? -1;
    geo.setAttribute("uv",new Float32BufferAttribute(uv,2));
    geo.setAttribute("aPivot",new Uint8BufferAttribute(Uint8Array.from({length:count},(_,i)=>this.skin[i]??0),1));
    geo.boundingSphere = new Sphere(new Vector3(0,1,0),1.7);
    const uniforms = { uNight:env.uNight, uPrint:{value:map}, uPose:{value:this.parts.map(node=>node.matrixWorld)} };
    const vertexShader = /* glsl */ `
      uniform mat4 uPose[${this.parts.length}];
      attribute vec4 tone;
      attribute float aPivot;
      varying vec4 vInk;
      varying vec2 vUv;
      varying vec3 vNormal, vLocal;
      void main(){
        mat4 m=uPose[int(aPivot)];
        vec3 p=(m*vec4(position,1.)).xyz;
        vInk=vec4(tone.rgb*tone.rgb,tone.a*255.);
        vNormal=mat3(m)*normal;
        vUv=uv;
        #ifdef CAST_PAPER
          if(aPivot<.5) {gl_Position=vec4(-3.,0.,0.,1.);return;}
          // A small lamp just above the operator projects cut-paper
          // silhouettes onto the painted back, away from the main light.
          p.xy+=vec2(.16,-.22)*(p.z+.18);
          vec2 st=(p.xy-vec2(0.,1.33))/vec2(1.74,.90)+.5;
          vUv=(vec2(6.,502.)+st*vec2(1012.,516.))/1024.;
        #endif
        vLocal=p;
        #ifdef CAST_PAPER
          p.z=-.178;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`;
    const fragmentShader = /* glsl */ `
      uniform sampler2D uPrint;
      uniform float uNight;
      varying vec4 vInk;
      varying vec2 vUv;
      varying vec3 vNormal, vLocal;
      void main(){
        vec3 col;
        #ifdef CAST_PAPER
          if(vLocal.z<-.16 || abs(vLocal.x)>.85 || abs(vLocal.y-1.33)>.435) discard;
          col=texture2D(uPrint,vUv).rgb*vec3(.42,.46,.62);
        #else
          vec3 n=normalize(vNormal);
          if(n.z<0.) n=-n;
          float diffuse=max(0.,dot(n,vec3(-.34,.68,.65)));
          float glow=1.-smoothstep(.1,1.2,length((vLocal.xy-vec2(0.,1.48))*vec2(.87,1.14)));
          vec3 light=vec3(.45,.48,.56)+vec3(.66,.58,.49)*diffuse;
          light+=vec3(.14,.07,.01)*glow;
          light*=1.-uNight*(.54-.45*glow);
          col=vInk.rgb*light;
          if(vInk.w>11.5 || abs(vInk.w-2.)<.1) {
            float streak=pow(max(0.,dot(n,vec3(-.19,.35,.917))),14.);
            col+=vec3(.41,.32,.18)*streak+vec3(.11,.068,.019);
          }
          if(abs(vInk.w-7.)<.1) col=vec3(1.7,1.15,.45);
          if(vUv.x>=0.) col=texture2D(uPrint,vUv).rgb*(1.-.12*uNight);
        #endif
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`;
    const props = { uniforms,vertexShader,fragmentShader,side:DoubleSide,toneMapped:false } as const;
    const pieces = new Mesh(geo,new ShaderMaterial(props));
    const shadows = new Mesh(geo,new ShaderMaterial({...props,defines:{CAST_PAPER:1}}));
    const lights = bulbHalos(this.bulbs);
    pieces.name = "Beba · teatrino";
    shadows.name = "Beba · sombras de papel";
    const length = geo.index!.count, frame = this.frame;
    return {
      pieces, shadows, lights,
      update:(air:boolean)=>{
        frame.updateMatrixWorld();
        geo.setDrawRange(air ? 0 : airEnd, air ? handStart : length-airEnd);
      },
      dispose() {
        geo.dispose(); pieces.material.dispose(); shadows.material.dispose();
        lights.geometry.dispose(); lights.material.dispose();
      },
    };
  }
}

function bulbHalos(bulbs:Point[]) {
  const pos:number[]=[], uv:number[]=[], index:number[]=[];
  for (const [x,y,z] of bulbs) {
    const n=pos.length/3;
    for (const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      pos.push(x+a*.064,y+b*.064,z);
      uv.push(a,b);
    }
    index.push(n,n+1,n+2,n,n+2,n+3);
  }
  const geo=new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  const mat=new ShaderMaterial({
    transparent:true,depthWrite:false,blending:AdditiveBlending,uniforms:{uNight:env.uNight},
    vertexShader:`varying vec2 v;
      void main(){ v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 v; uniform float uNight;
      void main(){float f=max(0.,1.-length(v));gl_FragColor=vec4(1.,.58,.14,(.25+uNight*.61)*f*f);}`,
  });
  return new Mesh(geo,mat);
}
