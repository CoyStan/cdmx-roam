import { CAT, Kit } from "../../world/furniture-models";

const blue = 0x367ff2, ink = 0x163477, sky = 0x83ceff;
type Point = [number, number, number];

function ring(k: Kit, x: number, y: number, z: number, r: number, radius: number, colour: number, metal = false) {
  const circle: Point[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = i*Math.PI/8;
    circle.push([x+r*Math.sin(a),y+r*Math.cos(a),z]);
  }
  k.pipe(circle,radius,radius,6,colour,metal ? CAT.METAL : CAT.PLAIN);
}

// Local origin for all three props is the point pinched by the left hand.
export function brassKey() {
  const k = new Kit(), brass = 0xffbd39, glint = 0xffea94, rim = 0xa05e10;
  // Two strands, one visible knot and a blue tail at the base of the loop.
  k.pipe([[-.012,-.079,0],[-.022,-.039,-.006],[-.016,.006,-.006],[.008,.012,.002],
    [.023,-.028,.004],[.015,-.065,.002],[0,-.078,0],[-.012,-.079,0]],.005,.005,6,blue);
  k.pipe([[-.011,-.078,.004],[-.022,-.058,0],[-.036,-.059,.006]],.004,.005,5,sky);
  k.ball(0,-.075,0,.01,7,4,blue);
  ring(k,0,-.103,0,.025,.007,brass,true);
  ring(k,0,-.103,.006,.026,.0018,glint,true);
  // Short worn brass shaft with three distinct cuts and a raised shoulder.
  k.box(0,-.164,0,.014,.087,.010,brass,CAT.METAL)
    .box(0,-.133,0,.026,.012,.013,brass,CAT.METAL)
    .box(0,-.126,.007,.023,.004,.002,glint,CAT.METAL)
    .box(-.004,-.166,.005,.003,.077,.002,glint)
    .box(.003,-.17,.005,.002,.059,.002,rim);
  for (const [y,w] of [[-.171,.028],[-.184,.018],[-.2,.032]]) {
    k.box(w*.5,y,0,w,.009,.01,brass,CAT.METAL)
     .box((w+.007)*.5,y+.003,.005,w-.006,.002,.002,glint);
  }
  return k;
}

export function canvasRoll() {
  const k = new Kit(), paper = 0xe4ac68, fold = 0xaa6537, linen = 0xffe5af;
  const x = .062, y = -.159;
  k.pipe([[x,y,-.238],[x,y,.238]],.052,.052,14,paper)
    .pipe([[x+.043,y+.03,-.235],[x+.043,y+.03,.235]],.004,.004,5,fold);
  for (const side of [-1,1]) {
    for (const [i,r] of [.052,.044,.036,.027,.019,.012].entries())
      k.disc(x,y,(.238+i*.0011)*side,r,14,i === 5 ? 0x553324 : i%2 ? fold : linen,0,side);
    const z = .133*side;
    k.pipe([[x,y,z-.018],[x,y,z+.018]],.054,.054,14,ink)
      .pipe([[x,y,z-.01],[x,y,z+.01]],.055,.055,14,blue)
      .pipe([[x,y+.051,z],[.022,-.023,.054*side],[0,0,.025*side]],.005,.006,5,blue);
    k.ball(x,y+.052,z,.009,7,4,sky);
  }
  // The maker's seal on a cream band.
  k.pipe([[0,0,-.026],[0,0,.026]],.009,.009,6,ink)
    .pipe([[x,y,-.057],[x,y,.057]],.053,.053,14,linen)
    .ball(x+.052,y,0,.023,9,5,ink)
    .box(x+.074,y,0,.006,.025,.025,sky,0,0,Math.PI/4);
  return k;
}

export function bluePin() {
  const k = new Kit();
  for (const side of [-1,1]) {
    k.box(0,.009*side,.026,.025,.011,.093,side < 0 ? ink : blue,0,0,.099*side)
      .box(0,.015*side,-.009,.027,.006,.016,sky,0,0,.099*side);
  }
  k.pipe([[-.016,0,.023],[.016,0,.023]],.007,.007,7,0xe0c989,CAT.METAL);
  return k;
}
