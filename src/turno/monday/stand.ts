import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { env } from "../../core/env";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";
import { crops, height, makeExhibitionArt, width } from "./stand-art";

const wood = 0xb66b3e, light = 0xe99d56, dark = 0x673525, rope = 0xffd68b;
const blue = 0x2878ed, navy = 0x13386f, sky = 0x8ccaff, metal = 0xf3b84e;
type Point = [number,number,number];

function peg(k: Kit,x: number,y: number,pigment: boolean,s=1) {
  for (const d of [-1,1]) {
    const shade = pigment ? d<0 ? navy : blue : d<0 ? dark : light;
    k.box(x,y+.029*s,.008+.022*s*d,.046*s,.145*s,.023*s,shade,0,0,.092*d);
  }
  k.box(x-.015*s,y+.03*s,.009+.033*s,.007*s,.134*s,.003*s,pigment ? sky : rope,0,0,.092);
  k.pipe([[x-.028*s,y+.015*s,.008],[x+.028*s,y+.015*s,.008]],.012*s,.012*s,8,metal,CAT.METAL);
  k.box(x,y+.023*s,.01+.035*s,.049*s,.008*s,.004*s,metal,CAT.METAL);
}

function frame() {
  const k = new Kit();
  for (const side of [-1,1]) {
    const x = side*.995;
    k.box(x,.039,-.03,.093,.068,.62,wood)
      .box(x,.999,-.046,.069,1.954,.064,wood)
      .box(x-.024,.999,-.012,.009,1.94,.003,light)
      .box(x,.196,-.009,.071,.22,.013,navy)
      .box(x,.295,.001,.073,.017,.008,metal,CAT.METAL);
    for (const d of [-1,1]) {
      k.box(x,.034,-.03+d*.263,.098,.068,.092,navy);
      k.pipe([[x,.072,-.03+d*.225],[x,.363,-.046]],.022,.022,6,wood);
    }
    for (const y of [1.52,1.716]) {
      for (const d of [-1,0,1]) k.box(x,y+d*.011,-.041,.076,.009,.084,rope);
      k.pipe([[x,y,.001],[x+.029*side,y-.038,.016],[x+.018*side,y-.072,.021]],.004,.003,5,rope);
    }
    for (const y of [.478,1.88]) {
      k.disc(x,y,-.003,.017,10,dark,CAT.METAL).disc(x,y,-.002,.011,8,metal,CAT.METAL);
    }
  }
  k.box(0,.478,-.072,2.093,.063,.047,wood)
    .box(0,.501,-.046,1.914,.007,.004,light)
    .box(0,1.887,-.079,2.093,.081,.043,wood)
    .box(0,1.889,-.036,1.322,.182,.042,navy)
    .box(0,1.973,-.013,1.316,.009,.008,metal)
    .box(0,1.806,-.013,1.316,.009,.008,metal);
  const top: Point[] = [], low: Point[] = [];
  for (let i=-12; i<=12; i++) {
    const f = i/12, x = .995*f;
    top.push([x,1.637+.079*f*f,-.002]);
    low.push([x,1.46+.06*f*f,-.009]);
  }
  k.pipe(top,.005,.005,6,rope).pipe(low,.004,.004,6,rope);
  peg(k,-.39,1.65,false);
  for (const d of [-1,1]) {
    peg(k,.82*d,1.497,d===1,.73);
    peg(k,.58*d,1.478,d===-1,.73);
  }

  // These last triangles enter the same batch only after the curling
  // print lies flat, including the photographer's mark in the margin.
  const open = k.idx.length;
  peg(k,.39,1.65,true);
  k.box(.313,.679,.013,.098,.051,.004,navy)
    .box(.303,.709,.013,.041,.016,.004,navy)
    .disc(.313,.679,.016,.022,14,0xffefca,0)
    .disc(.313,.679,.017,.015,14,navy,0)
    .disc(.346,.691,.017,.005,7,metal,0);
  const geometry = k.geometry();
  geometry.setDrawRange(0,open);
  return {geometry,open};
}

function mount() {
  const pos:number[] = [], uv:number[] = [], index:number[] = [], paper:number[] = [];
  function sheet(id:keyof typeof crops,x:number,top:number,z:number,w:number,tilt=0) {
    const [u,v,sw,sh] = crops[id], h = w*sh/sw;
    const first = pos.length/3, cols = id === "main" ? 22 : 1, rows = id === "main" ? 27 : 1;
    for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
      const a = i/cols, b = j/rows;
      const px = x + (a-.5)*w + b*h*tilt, py = top-b*h+(a-.5)*w*tilt;
      pos.push(px,py,z);
      uv.push((u+2+a*(sw-4))/width,1-(v+2+b*(sh-4))/height);
      // Each photograph catches its own band of sky, independent of atlas
      // placement. The painted name plate above them is matte.
      const glint = id === "header" ? 4 : a-.51*b-(id === "left" ? .12 : .39);
      paper.push(id === "main" ? Math.max(0,(px+py-1.739)*Math.SQRT1_2) : 0,glint);
      if (i && j) {
        const n = first+j*(cols+1)+i;
        index.push(n-cols-2,n-1,n,n-cols-2,n,n-cols-1);
      }
    }
  }
  sheet("main",0,1.67,.008,.84);
  sheet("left",-.70,1.503,.002,.424,-.038);
  sheet("right",.70,1.503,.002,.424,.038);
  sheet("header",0,1.963,-.011,1.294);
  const geo = new BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute("position",new Float32BufferAttribute(pos,3));
  geo.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geo.setAttribute("aPaper",new Float32BufferAttribute(paper,2));
  return geo;
}

/** A freestanding exhibition. Local +Z faces the photographer. The top
 * right jaw meets the cord at (+.39,1.65) when the player clips it. */
export function createDisplay(g: Game,x:number,y:number,z:number,heading:number) {
  const art = makeExhibitionArt(g.quality.mobile || g.quality.tier==="low");
  const stand = new Group();
  stand.name = "Inés · Azulejos de Coyoacán";
  stand.position.set(x,y,z);
  stand.rotation.y = heading;
  const { geometry,open } = frame();
  const woodwork = new Mesh(geometry,furnitureMaterial());
  woodwork.receiveShadow = true;
  woodwork.castShadow = true;
  const shade = contactShadows();
  shade.begin();
  for (const d of [-1,1]) shade.put(.995*d,0,-.03,0,.27,.95);
  const bend = {value:9.2};
  const paper = new Mesh(mount(),new ShaderMaterial({
    side: DoubleSide,
    uniforms:{ uRoll:bend, uAtlas:{value:art.map}, uNight:env.uNight },
    vertexShader: /* glsl */ `
      attribute vec2 aPaper;
      uniform float uRoll;
      varying vec2 vUv;
      varying float vAngle,vGlint;
      void main() {
        vec3 p=position;
        vUv=uv;
        vAngle=uRoll*aPaper.x;
        // Develop the corner as a cylinder about a 45 degree fold. Its
        // arc length stays constant as the upper edge rolls forward.
        if (uRoll>.001 && aPaper.x>0.) {
          float advance=sin(vAngle)/uRoll;
          p.xy-=vec2(.707107*(aPaper.x-advance));
          p.z+=(1.-cos(vAngle))/uRoll;
        }
        vec4 view=modelViewMatrix*vec4(p,1.);
        vec3 eye=normalize(-view.xyz);
        vGlint=aPaper.y+.61*dot(eye,modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uNight;
      varying vec2 vUv;
      varying float vAngle,vGlint;
      void main() {
        vec3 front=texture2D(uAtlas,vUv).rgb;
        vec3 color=gl_FrontFacing ? front : vec3(.88,.73,.54);
        float curved=abs(cos(vAngle));
        float gloss=1.-smoothstep(.0,.17,abs(vGlint));
        color*=mix(.48,1.12,curved)*(1.-uNight*.43);
        color+=vec3(.042,.053,.072)*(gloss+1.85*pow(max(0.,sin(3.1*vAngle)),8.));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  stand.add(woodwork,paper,shade.mesh);
  g.scene.add(stand);
  const count = geometry.index!.count;
  let age = 0, hold = 0, dead = false;
  return {
    update(dt:number,attached:boolean) {
      if (dead) return;
      const still = reducedMotion();
      age += dt;
      hold = attached ? still ? 1 : Math.min(1,hold+dt/.24) : 0;
      const gust = still ? 9.7 : 8.8+1.76*Math.sin(age*4.2)+.76*Math.sin(age*7.8);
      bend.value = gust*(1-hold*hold*(3-2*hold));
      geometry.setDrawRange(0,hold===1 ? count : open);
    },
    dispose() {
      if (dead) return;
      dead = true;
      stand.removeFromParent();
      geometry.dispose(); woodwork.material.dispose();
      paper.geometry.dispose(); paper.material.dispose(); art.dispose();
      shade.mesh.dispose(); shade.mesh.geometry.dispose(); shade.mesh.material.dispose();
    },
  };
}
