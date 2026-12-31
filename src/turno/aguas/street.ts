import { Bookshop, both, blue, cream, gold, ink, pile, red, teal, walnut, wood } from "./books-model";
import { cover, pass, price, sign } from "./books-art";
import { spots } from "./site";

const side = -Math.PI/2;

function plant(k: Bookshop,x:number,z:number) {
  k.lathe(x,z,[[.158,.008],[.208,.318],[.23,.32],[.23,.38],[0,.38]],9,0xb34b31);
  for(let i=0;i<11;i++) {
    const a=i*2.4, r=.27-.014*i, h=.48+i*.044;
    k.pipe([[x,.36,z],[x+r*.64*Math.cos(a),h-.05,z+r*.64*Math.sin(a)],
      [x+r*Math.cos(a),h,z+r*Math.sin(a)]],.059,.002,4,i%3 ? 0x398049 : 0x7eb345);
  }
}

function placard(k: Bookshop,x:number,z:number) {
  for (const s of both) {
    k.box(x,.49,z+s*.162,.695,.929,.042,wood,0,0,-s*.31);
    k.panel(x,.51,z+s*.185,.598,.335,s>0 ? pass : price,s>0 ? 0 : Math.PI,.31);
    for (const dx of [-.279,.279]) k.box(x+dx,.47,z+s*.162,.052,1.01,.063,walnut,0,0,-s*.31);
  }
  k.box(x,.96,z,.777,.048,.088,gold);
}

/** The parallel row recedes against the Balmori. Keep the space over
 * both runners free, including the gaps between the three stalls. */
export function bookStreet(k: Bookshop) {
  spots.forEach((z,i)=>{
    const hue=[red,teal,blue][i];
    const shade=[0x831f19,0x07534e,0x112d73][i];
    for (const s of both) {
      for (const x of [2.72,4.79]) {
        k.box(x,1.23,z+1.886*s,.058,2.46,.058,ink)
         .box(x,.074,z+1.886*s,.159,.148,.16,walnut);
      }
      k.box(3.755,2.426,z+1.886*s,2.15,.064,.063,ink);
      k.box(3.755,2.352,z+s*2.051,2.25,.526,.055,shade)
       .panel(3.755,2.357,z+s*2.083,2.14,.483,sign(i===0 ? 0 : i+1),s>0 ? 0 : Math.PI);
    }
    // A sloped striped market roof with a deeper valance towards the aisle.
    for (let j=0; j<12; j++) {
      const mid=z+(j-5.5)*.34;
      k.box(3.775,2.61,mid,.34,.056,2.56,j%2 ? cream : hue,0,Math.PI/2,-.132)
       .box(2.512,2.372,mid,.06,.193,.34,j%2 ? cream : hue);
    }
    k.box(4.69,1.041,z,.38,2.062,3.682,walnut)
     .box(3.349,.45,z,.66,.9,3.368,shade)
     .box(3.349,.927,z,.792,.062,3.508,wood)
     .box(3.012,.533,z,.027,.052,3.382,cream)
     .panel(2.994,.724,z,1.213,.288,sign(i+1),side);
    for (let j=0;j<4;j++) {
      const level=.996+.308*j;
      k.box(4.505,level,z,.213,.032,3.702,wood);
      for (const s of both) k.panel(4.484,level-.153,z+s*.906,1.784,.263,sign(6),side);
    }
    for (let j=0; j<6; j++) {
      const center=z+(j-2.5)*.515;
      pile(k,3.211,.958,center,i*8+j,3+j%3,1);
      k.box(3.554,1.182,center,.094,.457,.347,walnut)
       .panel(3.504,1.182,center,.333,.438,cover(i*8+7-j),side);
    }
    for (const end of both) {
      k.pipe([[3.15,2.455,z+end*1.24],[3.15,2.206,z+end*1.24]],.013,.013,5,ink)
       .ball(3.15,2.173,z+end*1.24,.072,7,4,gold,1.27);
    }
  });
  // Readers browsing the pavement can see the chalk prices from either end.
  placard(k,2.273,.93);
  placard(k,-2.353,9.725);
  plant(k,2.443,4.98);
  plant(k,2.53,14.1);
  plant(k,-2.317,2.62);
}

/** Folded strips of coloured paper on one cord. The root pivots along
 * that cord so wind moves only the pennants and leaves the frames still. */
export function bunting() {
  const k=new Bookshop();
  k.box(0,0,7.31,.019,.019,13.13,ink);
  for (let i=0; i<28; i++) {
    const z=.999+i*.467;
    const tint=[gold,cream,teal,red][i%4];
    k.box(0,-.134,z,.015,.268,.33,tint)
     .box(0,-.275,z-.122,.014,.085,.086,tint)
     .box(0,-.275,z+.122,.014,.085,.086,tint);
    for (const side of both) {
      k.box(.009*side,-.136,z,.005,.121,.121,side>0 ? ink : [red,blue,cream,gold][i%4],0,0,.785);
    }
  }
  return k.geometry();
}
