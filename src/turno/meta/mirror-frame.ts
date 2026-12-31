import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, type Texture } from "three";

// The rounded trapezoid has a rolled chrome edge, a rubber seal and a
// recessed glass face. All dimensions here are in units of glass height.
export const glassAspect = 2.5;
export const rim = .062;
const steps = 7, count = 4*(steps+1);

function contour(i: number, offset: number) {
  const corner = Math.floor(i/(steps+1));
  const angle = (corner + i%(steps+1)/steps)*Math.PI/2, r = .165 + offset;
  const y = (corner<2 ? .335 : -.335)+r*Math.sin(angle);
  const x = ((corner===0 || corner===3 ? 1 : -1)*(glassAspect/2-.165) + r*Math.cos(angle))*(1+.043*y);
  return {x,y};
}

function shell() {
  const pos: number[] = [], rgb: number[] = [], idx: number[] = [];
  const paint = new Color();
  function vertex(x: number, y: number, z: number, hex: number, shine = 1) {
    pos.push(x,y,z);
    paint.setHex(hex).multiplyScalar(shine);
    rgb.push(paint.r,paint.g,paint.b);
  }
  // Alternate the bright and dark bevels of the rolled metal. The edge
  // still reads at night against a lit facade or a black patch of sky.
  function ring(offset: number, z: number, color: number, polish = 0) {
    const start = pos.length/3;
    for (let i=0; i<count; i++) {
      const {x,y} = contour(i,offset), j = (i+1)%count;
      const shine = .54+.45*Math.sin(6*y+2*x)+.62*Math.max(0,y);
      vertex(x,y,z,color,1+polish*(shine-1));
      if (start) idx.push(start-count+i,start+i,start+j, start-count+i,start+j,start-count+j);
    }
  }
  ring(-.004,.003,0x26343a);
  ring(.012,.012,0x151920);
  ring(.025,.017,0x899699,.62);
  ring(.035,.016,0xffedd3,.35);
  ring(.046,.009,0xa2bfc4,.86);
  ring(.049,.006,0x403c37);
  ring(rim,-.024,0x101a27);
  function strip(bottom: number, top: number, x: number, width: number, z: number, color: number) {
    const i = pos.length/3;
    for (const y of [bottom,top]) {
      const at = x+.035*(y-.5);
      vertex(at-width/2,y,z,color,.8);
      vertex(at+width/2,y,z,color);
    }
    idx.push(i,i+1,i+2, i+2,i+1,i+3);
  }
  strip(.52,2.7,0,.09,-.06,0x17232f);
  strip(.52,2.7,-.022,.014,-.055,0xa2927d);
  strip(.526,.629,0,.168,-.039,0x2d363f);
  strip(.59,.611,0,.164,-.034,0x88959a);
  strip(-.63,-.526,.033,.195,-.032,0x17232f);
  strip(-.615,-.6,.033,.127,-.024,0x94785e);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(pos,3));
  geometry.setAttribute("color",new Float32BufferAttribute(rgb,3));
  geometry.setIndex(idx);
  return new Mesh(geometry,new MeshBasicMaterial({vertexColors:true}));
}

export function mirrorFrame(map: Texture) {
  const root = new Group(), bezel = shell();
  const pos = [0,0,0], uv = [.5,.5], tint = [1,1,1], idx: number[] = [];
  for (let i=0; i<count; i++) {
    const {x,y} = contour(i,0);
    pos.push(x,y,0);
    // Flip the reverse lens horizontally once, just as in a real mirror.
    uv.push(.5-x/(glassAspect*1.024),y+.5);
    tint.push(.79,.88,.92);
    idx.push(0,i+1,1+(i+1)%count);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute(pos,3));
  geometry.setAttribute("uv",new Float32BufferAttribute(uv,2));
  geometry.setAttribute("color",new Float32BufferAttribute(tint,3));
  geometry.setIndex(idx);
  const glass = new Mesh(geometry,new MeshBasicMaterial({map,vertexColors:true}));
  root.name = "Foto de llegada · retrovisor";
  root.add(bezel,glass);
  return { root, glass, dispose() {
    root.removeFromParent();
    for (const mesh of [bezel,glass]) { mesh.geometry.dispose(); mesh.material.dispose(); }
  }};
}
