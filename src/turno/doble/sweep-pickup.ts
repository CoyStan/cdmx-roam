import { Group, Mesh } from "three";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

const metal=CAT.METAL;
const oak=0xbe7236, mahogany=0x884627, brass=0xc28433, bright=0xffbf48;
const ink=0x182730, red=0xca3323, teal=0x156a66, cream=0xffefc7;

// A folding field stand behind Nico, well off the chalk trail.
export function fieldStand() {
  const k=new Kit();
  for(const s of [-1,1]) {
    k.pipe([[s*.191,.018,.194],[s*.191,.806,-.163]],.021,.023,5,oak)
      .pipe([[s*.157,.018,-.194],[s*.157,.806,.163]],.021,.023,5,mahogany)
      .pipe([[s*.211,.397,0],[s*.134,.397,0]],.024,.024,7,brass,metal)
      .box(s*.191,.015,.194,.048,.03,.052,ink)
      .box(s*.157,.015,-.194,.048,.03,.052,ink)
      .box(s*.176,.66,.126,.032,.281,.023,brass,metal,0,.55)
      .box(0,.105,.149*s,.344,.038,.029,oak);
  }
  k.box(0,.823,0,.518,.078,.384,teal)
    .box(0,.854,0,.523,.014,.391,brass,metal)
    .box(0,.865,0,.486,.008,.357,ink)
    .box(0,.995,-.227,.517,.283,.034,teal,0,-.382)
    .box(0,.998,-.207,.485,.246,.013,brass,metal,0,-.382)
    .box(0,1.001,-.198,.455,.223,.007,0x9cc5c6,CAT.GLASS,0,-.382)
    .box(0,1.083,-.224,.438,.014,.006,cream,CAT.WARM,0,-.382);
  // Film canisters and a little accordion strip of test prints.
  for(const x of [-.148,-.07]) {
    k.lathe(x,.006,[[.034,.865],[.034,.966],[0,.966]],10,ink)
      .lathe(x,.006,[[.035,.881],[.035,.948]],10,x<-.1?red:bright)
      .lathe(x,.006,[[.018,.966],[.018,.98],[0,.98]],8,brass,metal);
  }
  for(let i=0;i<3;i++) {
    const x=.071+.034*i,y=.874+.008*i,z=-.012+.019*i;
    k.box(x,y,z,.115,.006,.148,cream,0,.24*i)
      .box(x,y+.004,z,.098,.003,.1,i%2?oak:teal,0,.24*i);
  }
  return k.geometry();
}

// Local origin is the hinge at the front of the case. The projecting
// arms and the felt pad fold down together as the shutter is collected.
export function shelf() {
  const k=new Kit();
  for(const x of [-.098,.098]) {
    k.pipe([[x,0,0],[x,0,.819]],.013,.011,6,brass,metal)
      .pipe([[x,0,.005],[x,-.104,.164],[x,0,.568]],.009,.009,5,oak);
  }
  k.pipe([[-.157,0,0],[.157,0,0]],.022,.022,7,brass,metal)
    .box(0,.01,.743,.31,.021,.205,mahogany)
    .box(0,.024,.743,.304,.009,.201,brass,metal)
    .box(0,.034,.743,.299,.011,.194,red)
    .box(0,.036,.657,.299,.021,.016,ink);
  return k.geometry();
}

// The blue point-and-shoot from the parcel, simplified for the street.
// Centre at the shutter housing, local +Z towards the photographed scene.
export function blueCamera(k=new Kit()) {
  const blue=0x2151c2,dark=0x112657,silver=0xccc8b8;
  k.box(0,0,-.006,.17,.087,.031,dark)
    .box(0,0,.005,.169,.085,.031,blue)
    .box(.075,-.002,.012,.018,.07,.031,0x17378b)
    .box(-.051,.022,.022,.042,.021,.004,dark)
    .box(-.051,.022,.025,.036,.015,.003,0xf7fffc,CAT.WARM)
    .box(.002,.025,.022,.023,.013,.004,ink)
    .box(.002,.025,.025,.016,.009,.002,0x87d7d2,CAT.GLASS)
    .box(.04,.025,.022,.024,.013,.004,dark)
    .box(.044,.025,.025,.011,.008,.002,bright)
    .lathe(.053,0,[[.012,.043],[.011,.049],[0,.049]],9,0xfe5435)
    .lathe(-.053,0,[[.011,.043],[.009,.048],[0,.048]],9,bright,metal);
  k.pipe([[0,-.01,.02],[0,-.01,.025]],.032,.029,16,silver,metal)
    .pipe([[0,-.01,.025],[0,-.01,.037]],.029,.026,16,ink)
    .disc(0,-.01,.037,.027,16,bright,metal)
    .disc(0,-.01,.038,.024,16,dark,0)
    .disc(0,-.01,.039,.018,16,0x2b626e,CAT.GLASS)
    .disc(0,-.01,.04,.011,12,ink,0)
    .disc(-.006,-.003,.041,.004,7,cream,CAT.WARM);
  // Blue and gold wrist loop hanging over the near corner of the pad.
  for(const x of [-.084,.084]) k.ball(x,.015,0,.005,6,4,silver,metal);
  k.pipe([[-.084,.015,0],[-.115,-.023,0],[-.119,-.092,.004],
    [-.144,-.11,.024],[-.152,-.075,.023],[-.134,-.025,.019],[-.083,.012,.002]],.003,.003,5,dark)
    .pipe([[-.12,-.082,.004],[-.126,-.098,.011]],.004,.004,5,bright);
  return k.geometry();
}

/** Optional Kit contains the wearer's strap. One mesh and material,
 * owned by the caller, just as for the other handheld props. */
export function pickupCamera(k=new Kit()):Group {
  const root=new Group(),camera=new Mesh(blueCamera(k),furnitureMaterial());
  root.name="Doble turno · Cámara azul";
  camera.receiveShadow=true;
  root.add(camera);
  return root;
}

// The shoulder line on both avatars is 11 cm above and 10 cm behind
// markChest. The offset and scale here are applied in that frame.
export function strappedCamera() {
  const k=new Kit();
  for(const s of [-1,1]) {
    const line:[number,number,number][]=[
      [.084*s,.015,0],[.087*s,.039,-.014],[.093*s,.091,-.037],
      [.09*s,.107,-.065],[.078*s,.114,-.114],[.072*s,.097,-.144]];
    k.pipe(line,.007,.009,6,0x142f50)
      .pipe(line.map(([x,y,z])=>[x+s*.003,y+.003,z+.005]),.002,.003,4,bright)
      .box(.088*s,.046,-.015,.021,.009,.018,brass,metal);
  }
  const camera=blueCamera(k);
  camera.scale(1.18,1.18,1.18);
  camera.translate(0,-.022,.034);
  return camera;
}
