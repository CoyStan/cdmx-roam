import { Color } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Kit } from "../../world/furniture-models";

// Local millimetres. A vertex's tone byte identifies its finish (low
// nibble) and the hinge, wheel, slide or lifted paper it belongs to.
const timber=1, enamel=2, metal=3, felt=4, stock=5, print=6, sorts=7, die=8, rubber=9;
const plate=16, lever=32, slide=48, wheel=64, lift=80;
const black=0x12232c, iron=0x20424a, brass=0xce8438, gilt=0xf5bc58, steel=0x94a6a9;
const oak=0x965139, walnut=0x592f25, cherry=0xc54120, ink=0x123d80, milk=0xffedc6;
type Point = [number,number,number];

function casting(k: Kit,x:number,y:number,z:number,w:number,h:number,d:number,r:number,hex:number,finish:number) {
  const box = new RoundedBoxGeometry(w,h,d,1,r);
  const p = box.getAttribute("position"), n = box.getAttribute("normal");
  const tone = new Color(hex).toArray().map(a=>Math.round(Math.sqrt(a)*255));
  for (let i=0;i<p.count;i++) {
    k.idx.push(k.pos.length/3);
    k.pos.push(x+p.getX(i),y+p.getY(i),z+p.getZ(i));
    k.nor.push(127*n.getX(i),127*n.getY(i),127*n.getZ(i));
    k.tone.push(tone[0],tone[1],tone[2],finish);
  }
  box.dispose();
}

function screw(k:Kit,x:number,y:number,z:number,size:number,part=0) {
  k.lathe(x,z,[[size,y],[size,y+.7],[size*.81,y+1.2],[0,y+1.2]],10,gilt,part+metal);
  k.box(x,y+1.27,z,size*1.43,.18,size*.29,walnut,part,Math.sin(x+z)*2);
}

function axleCap(k:Kit,x:number,y:number,z:number,r:number,side:number) {
  const start=k.pos.length;
  k.disc(0,0,0,r,16,brass,metal);
  for (let i=start;i<k.pos.length;i+=3) {
    k.pos[i+2]=z+k.pos[i];
    k.pos[i]=x;
    k.pos[i+1]+=y;
    k.nor[i]=127*side;
    k.nor[i+2]=0;
  }
}

function press(k:Kit) {
  casting(k,0,9,-4,233,14,183,6,black,enamel);
  casting(k,0,15,-4,227,4,175,2,brass,metal);
  casting(k,0,22,-2,219,13,162,5,iron,enamel);
  casting(k,0,29,0,203,6,113,2,black,enamel);
  k.box(0,32.8,0,197,2.6,109,0x336c66,felt);
  casting(k,0,35,0,180,2,100,.78,milk,lift+print);
  for (const side of [-1,1]) {
    axleCap(k,side*77,25,81,4.9,side);
    for (const z of [-43,43]) screw(k,104*side,28.4,z,3.2);
    for (const z of [-26,25]) k.box(94*side,34,z,7,4,19,gilt,metal);
    casting(k,side*98,32,-65,16,25,26,5,iron,enamel);
    screw(k,side*98,44.5,-65,3.6);
    k.box(side*89,38,-57,9,11,26,black,plate+enamel);
  }

  // The downward-facing type, bed, reinforcing ribs and the pressure
  // adjustment screw all swing as one about the same rear axle.
  k.pipe([[-110,36,-65],[113,36,-65]],6,6,16,steel,metal);
  k.pipe([[-88,36,-65],[88,36,-65]],9,9,16,black,plate+enamel);
  for (const x of [-76,-66,-20,20,66,76])
    k.pipe([[x-2,36,-65],[x+2,36,-65]],9.4,9.4,16,brass,plate+metal);
  casting(k,0,47,0,193,15,114,4,black,plate+enamel);
  casting(k,0,40,0,188,6,108,2,gilt,plate+metal);
  k.box(0,36.6,0,181,1,101,brass,plate+die);
  for (const z of [-41,41]) {
    casting(k,0,55,z,181,7,8,2,iron,plate+enamel);
    for (const side of [-1,1]) screw(k,side*84,58.5,z,3.9,plate);
  }
  for (const x of [-60,-10,10,60])
    casting(k,x,55,0,7,9,84,2,iron,plate+enamel);
  k.lathe(0,0,[[27,54],[25,61],[17,64],[0,64]],24,iron,plate+enamel);
  k.lathe(0,0,[[11,64],[11,69],[0,69]],8,gilt,plate+metal,.4);
  screw(k,0,69,0,7,plate);

  // Drop arm with a lacquered wooden grip. A bearing on the operator's
  // side shares the hinge but has a shorter throw than the chase.
  k.pipe([[102,36,-65],[118,36,-65]],13,13,18,brass,lever+metal);
  k.ball(117,36,-65,9,12,8,iron,lever+enamel);
  k.pipe([[110,36,-65],[110,36,-21],[110,36,43]],9,4.8,12,iron,lever+enamel);
  k.pipe([[110,36,-53],[110,36,-46]],9.5,9.5,12,gilt,lever+metal);
  k.pipe([[110,36,37],[110,36,45]],9,9,16,gilt,lever+metal);
  k.pipe([[110,36,44],[110,36,61],[110,36,90]],10,12,18,cherry,lever+enamel);
  k.ball(110,36,90,12,18,10,cherry,lever+enamel);
  for (const z of [51,55,86])
    k.pipe([[110,36,z],[110,36,z+1.8]],12,12,16,brass,lever+metal);

  // Brass register scale. The two blue jaws frame the orange moving index.
  k.box(0,30,65,184,4,15,brass,metal);
  for (let i=-18;i<=18;i++) {
    const long = i%5===0;
    k.box(i*4.8,32.1,62,.72,.3,long?8:4,walnut);
  }
  for (const x of [-84,84]) screw(k,x,32,67,2);
  for (const x of [-6,6]) k.box(x,34,60,5.5,4,8,ink,enamel);
  k.box(0,34,69,13,4,8,0xf0551c,slide+enamel);
  k.box(0,34,63,3.6,4,7,0xff6524,slide+enamel);
  k.box(0,36.2,66,1.1,.4,11,milk,slide);
  k.pipe([[-77,25,81],[77,25,81]],4.9,4.9,12,steel,metal);
  for (const x of [-74,74]) {
    k.box(x,22,78,10,12,18,iron,enamel);
    screw(k,x,28,79,2.8);
  }
  k.pipe([[-15,25,81],[15,25,81]],7.6,7.6,16,brass,slide+metal);
  for (let x=-11;x<=11;x+=3)
    k.pipe([[x-.5,25,81],[x+.5,25,81]],8,8,14,gilt,slide+metal);
}

function handwheel(k: Kit) {
  const ring:Point[] = [];
  const x=-147,z=-81;
  k.box(-119,9,z,76,11,39,black,enamel);
  k.lathe(x,z,[[17,13],[14,18],[9,19],[9,44],[0,44]],16,iron,enamel);
  for (let i=0;i<=36;i++) {
    const phase=i*Math.PI/18;
    const p: Point = [x+43*Math.cos(phase),44,z+43*Math.sin(phase)];
    if (i%6===0 && i<36) k.pipe([[x,44,z],p],4.6,2.9,9,iron,wheel+enamel);
    ring.push(p);
  }
  k.pipe(ring,6.5,6.5,10,black,wheel+enamel);
  k.lathe(x,z,[[12,39],[11,50],[9,52],[0,52]],16,brass,wheel+metal);
  screw(k,x,52,z,6,wheel);
  k.lathe(x,z+43,[[4,45],[4,58],[0,59]],10,gilt,wheel+metal);
  k.ball(x,59,z+43,7.5,12,7,cherry,wheel+enamel);
}

function workbench(k: Kit) {
  k.box(0,-8,0,3800,16,4200,0x925235,timber);
  k.box(-4,1,0,344,2,280,0x174e48,felt);
  for (const s of [-1,1])
    k.box(-4,2.1,132*s,340,.26,1.3,0xc7a278);

  // Metal sorts inside a five-by-five oak case, at slightly different
  // heights from years of rummaging for vowels.
  k.box(-236,6,15,155,10,153,walnut,timber);
  for (let n=0;n<=5;n++) {
    k.box(-236,15,-60+30*n,155,15,3,oak,timber);
    k.box(-311+30*n,15,15,3,15,149,oak,timber);
  }
  for (let i=0;i<25;i++) {
    if (i===4 || i===16 || i===22) continue;
    const x=-296+30*(i%5),z=-45+30*Math.floor(i/5),y=21+3.2*Math.sin(19*i);
    k.box(x,y-4,z,23,15,23,0x362d2c);
    k.box(x,y+3.6,z,21,1.3,21,steel,sorts);
  }
  k.box(-236,16,96,41,9,6,brass,metal);

  // Cut card stock, two layers of wool packing and a rubber brayer.
  for (let i=0;i<12;i++)
    k.box(242,1.6+2.7*i,-81,174,2.7,99,i%3?milk:0xe7bb86,stock,.106+.013*Math.sin(i*96));
  k.box(246,34,-79,178,2,103,0xfff3cd,stock,.04);
  k.box(242,35.3,-78,31,.6,105,0xe1a051,stock,.04);
  for (let i=0;i<3;i++)
    k.box(241,3+5*i,92,189,5,130,i===2?0xb53e25:i===1?0xdaa36a:0x483432,felt,-.15+i*.03);
  for (const d of [-1,1]) {
    const inkColor = d===1 ? 0x173666 : 0xdd5225;
    k.pipe([[186,32,90+d*31],[283,32,90+d*31]],16,16,20,inkColor,rubber);
    for (const x of [183,283]) {
      k.pipe([[x,32,90+d*31],[x+5,32,90+d*31]],16.2,16.2,20,iron,enamel);
      axleCap(k,x===183?183:288,32,90+d*31,16.2,x===183?-1:1);
    }
  }
  for (const x of [181,290])
    k.pipe([[x,32,53],[x,32,128]],4,4,10,gilt,metal);
  k.pipe([[182,33,90],[202,51,90],[270,51,90],[290,33,90]],5,5,10,iron,enamel);
  k.pipe([[235,51,90],[235,51,187]],7,13,14,oak,timber);
  k.ball(235,51,187,13,14,8,walnut,timber);
}

export function pressGeometry() {
  const k = new Kit();
  workbench(k);
  press(k);
  handwheel(k);
  return k.geometry();
}
