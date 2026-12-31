import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, LatheGeometry,
  PlaneGeometry, SphereGeometry, TorusGeometry, Vector2,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// One batch in tabletop coordinates, measured in millimetres from the tile.
// Only the reflector has a moving local frame. The two blue clothespins in
// the back are the same kind Inés uses to hang the proof in the plaza.
const matte = 0, wood = 1, textile = 2, paper = 3, glaze = 4, pottery = 5;
const slip = 6, metal = 7, varnish = 8, bristles = 9, reflector = 10;
const ivory = 0xffefcf, ink = 0x12367e, bronze = 0xba6b35, brass = 0xffbe60;
export const tileAngle = -.045;
export const slide = 124;

export function makeProps() {
  const positions: number[] = [], normals: number[] = [], tones: number[] = [], indices: number[] = [];
  const color = new Color();
  function add(geom: BufferGeometry, hex: number, material = matte) {
    const base = positions.length/3;
    color.setHex(hex);
    const p = geom.getAttribute("position"), n = geom.getAttribute("normal");
    for (let i=0; i<p.count; i++) {
      positions.push(p.getX(i),p.getY(i),p.getZ(i));
      normals.push(n.getX(i),n.getY(i),n.getZ(i));
      tones.push(color.r,color.g,color.b,material);
    }
    const index = geom.index;
    for (let i=0; i<(index?.count ?? p.count); i++) indices.push(base+(index ? index.getX(i) : i));
    geom.dispose();
  }

  const table = new PlaneGeometry(2700,2700).rotateX(-Math.PI/2);
  add(table,0xa75e3c,wood);
  const fabric = new PlaneGeometry(430,2050,64,1).rotateX(-Math.PI/2);
  const p = fabric.getAttribute("position");
  for (let i=0; i<p.count; i++) {
    const x = p.getX(i);
    p.setY(i,1.7 + 1.12*Math.sin(.07*x) + .48*Math.cos(.16*x));
  }
  fabric.computeVertexNormals();
  add(fabric.rotateY(.24).translate(-308,0,0),0xc44f25,textile);
  add(new BoxGeometry(257,1.5,256).rotateY(-.075).translate(-1,3.47,-1),0xc8894e,paper);
  add(new BoxGeometry(262,1,265).rotateY(.049).translate(0,4.72,-1),0xffedc7,paper);
  add(new RoundedBoxGeometry(228,16,228,3,4.5).rotateY(tileAngle).translate(0,13.23,0),ivory,glaze);

  function pin(x: number,z: number,turn: number) {
    for (const side of [-1,1]) {
      add(new BoxGeometry(12,5.7,53).rotateX(.12*side).translate(0,11+side*4.3,-3)
        .rotateY(turn).translate(x,0,z),side>0 ? 0x2677cd : 0x134d93,varnish);
      add(new BoxGeometry(2,1.7,14).translate(4*side,17.2,3).rotateY(turn).translate(x,0,z),0xe9c297,metal);
    }
    add(new CylinderGeometry(4.25,4.25,13,12).rotateZ(Math.PI/2).rotateY(turn).translate(x,11,z),0xd19e5d,metal);
  }
  pin(-86,-147,.26); pin(93,-150,-.24);

  // Turned earthenware pots. The inner wall, meniscus and rolled lip are
  // separate surfaces, so a sideways bounce lights only one side of each.
  function vessel(x: number,z: number,size: number,paint: number) {
    const profile = [[13,0],[16,0],[25,6],[29,14],[31,26],[30,37],[28,44],[25,45],[24,44],[26,38],[27,26]];
    add(new LatheGeometry(profile.map(([r,h])=>new Vector2(r,h)),36)
      .scale(size,size,size).translate(x,0,z),ivory,pottery);
    for (const y of [40,45]) {
      add(new TorusGeometry((y===45 ? 26 : 29)*size,1.17*size,6,36)
        .rotateX(-Math.PI/2).translate(x,y*size,z),paint,pottery);
    }
    add(new CylinderGeometry(26.35*size,26*size,3,36).translate(x,35*size,z),paint,slip);
  }
  vessel(165,-65,1,ink);
  vessel(218,-116,.79,0xd83b20);
  vessel(243,-20,.84,0x007563);

  function brush(x:number,z:number,angle:number,scale:number,handle:number,paint:number) {
    function piece(r1:number,r2:number,a:number,b:number,hex:number,style:number) {
      const m = new CylinderGeometry(r2,r1,b-a,12).rotateX(Math.PI/2).translate(0,0,(a+b)/2);
      add(m.scale(scale,scale,scale).rotateY(angle).translate(x,5.6*scale,z),hex,style);
    }
    piece(.4,3.95,-102,-85,paint,bristles);
    piece(3.95,4.35,-85,-79,0x864124,bristles);
    piece(4.4,4.8,-79,-52,bronze,metal);
    for (const at of [-78,-60,-56]) piece(5,5,at,at+1.2,brass,metal);
    piece(5.1,5.4,-52,-26,handle,varnish);
    piece(5.4,3,-26,99,handle,varnish);
    piece(3,2.1,99,108,paint,varnish);
    piece(5.55,5.55,-34,-31,ivory,matte);
  }
  brush(165,57,.2,.885,0xe47d28,ink);
  brush(195,59,.32,1,0x173f45,0x057c72);
  brush(-21,-206,Math.PI*.49,1.15,0x2d588f,0x15447a);
  brush(-34,-233,Math.PI*.53,.88,0x992c1f,0xd24b21);

  // Brass rim of a roll of paper tape. A torn tail lies across the runner.
  const tape = [[33,3],[49,3],[49,27],[48,28],[33,28],[32,27],[32,3]];
  add(new LatheGeometry(tape.map(([r,h])=>new Vector2(r,h)),44)
    .translate(-214,0,8),0xffcf77,paper);
  add(new TorusGeometry(34,1,5,44).rotateX(-Math.PI/2).translate(-214,28,8),bronze,metal);
  add(new BoxGeometry(22,1,79).rotateY(.04).translate(-175,3.3,59),0xf4cc84,paper);

  // Small irregular tests of cobalt and copper oxide on a spare scrap.
  add(new BoxGeometry(184,2,108).rotateY(.16).translate(-10,2,-328),0xf1d5ad,paper);
  const swatches = [0x143680,0x2e7486,0x298774,0xfabc29,0xdb4111];
  for (const [i,hex] of swatches.entries()) {
    add(new BoxGeometry(26,1.4,48).rotateY(.16).translate(-71+i*32,4,-322-i*5.3),hex,matte);
  }
  for (let i=0; i<9; i++) {
    const r = 1.2+1.4*Math.cos(i)**2;
    add(new SphereGeometry(1,8,5).scale(r*1.16,r*.44,r*.94)
      .translate(168+Math.sin(i*8)*26,.2,-106-i*6),i%4 ? ink : 0x8a3722,slip);
  }

  // Folded white card attached to a shallow brass rail. Geometry tagged
  // with reflector travels with the drag, including the real brass rivets.
  add(new BoxGeometry(450,9,19).translate(0,6,191),0x844a2e,metal);
  add(new BoxGeometry(450,1,3).translate(0,11,187),brass,metal);
  add(new BoxGeometry(157,4,53).rotateX(.51).translate(0,29,178),0x73523a,reflector+matte);
  add(new BoxGeometry(154,1.5,51).rotateX(.51).translate(0,31.6,179),0xfff6e4,reflector+paper);
  add(new RoundedBoxGeometry(144,11,15,1,2).translate(0,18,202),0x286574,reflector+varnish);
  for (const x of [-58,58]) {
    add(new CylinderGeometry(4.4,4.4,3,12).translate(x,24,202),brass,reflector+metal);
    add(new BoxGeometry(6,.25,1).rotateY(.64).translate(x,25.6,202),0x6d3d26,reflector+matte);
  }
  add(new BoxGeometry(28,18,74).translate(0,11,243),0xa96037,reflector+varnish);
  add(new BoxGeometry(30,19,9).translate(0,11,267),brass,reflector+metal);

  const result = new BufferGeometry();
  result.setAttribute("position",new Float32BufferAttribute(positions,3));
  result.setAttribute("normal",new Float32BufferAttribute(normals,3));
  result.setAttribute("aTone",new Float32BufferAttribute(tones,4));
  result.setIndex(indices);
  result.computeBoundingSphere();
  return result;
}
