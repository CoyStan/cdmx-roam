import { CAT, Kit } from "../../world/furniture-models";

const mint = 0x70d6bd, light = 0xb3f6d8, shade = 0x298c87, deep = 0x18505a;
const steel = 0xb3c9cd, shine = 0xf3f8e9, blue = 0x557985, gold = 0xffb842;
const cream = 0xffefca, dark = 0x182c43, red = 0xd83a37, rose = 0xf37569;
type Point = [number,number,number];
// Width, height, corner radius, depth, angle of the normal and finish.
type Section = [number,number,number,number,number,number,number?];
const front = Math.PI/2;

// Sweep a rounded rectangle from the back to the nose, then back down
// the inner wall. The turned edge has its own chrome and shadow bands.
function shell(k: Kit, x: number, y: number, rows: Section[], segments=4) {
  const sides = 4*(segments+1), start = k.pos.length/3;
  for (const [i,[w,h,r,z,tilt,color,finish=CAT.TRIM]] of rows.entries()) {
    const scale = 127*Math.cos(tilt);
    for (let j=0;j<sides;j++) {
      const corner = Math.floor(j/(segments+1));
      const a = front*(corner+(j%(segments+1))/segments), c = Math.cos(a), s = Math.sin(a);
      const dx = corner===0 || corner===3 ? 1 : -1, dy = corner<2 ? 1 : -1;
      const n = k.pos.length/3, next = start+i*sides+(j+1)%sides;
      k.pos.push(x+dx*(w/2-r)+r*c,y+dy*(h/2-r)+r*s,z);
      k.nor.push(c*scale,s*scale,127*Math.sin(tilt));
      k.tone.push(color>>16,(color>>8)&255,color&255,finish);
      if (i) k.idx.push(n-sides,next-sides,n,n,next-sides,next);
    }
  }
  // Both ends of the profile are planar, including the back of the
  // cabinet recess. Winding is determined from the cap normals.
  for (const base of [start,start+sides*(rows.length-1)]) {
    for (let i=2;i<sides;i++) k.idx.push(base,base+i-1,base+i);
  }
}

function keepsakes(k: Kit) {
  // A tiny version of the rangefinder on the other end of the desk.
  const x = -.061, y = .28;
  k.box(x,y,.006,.127,.081,.055,dark)
    .box(x,y+.031,.008,.13,.021,.056,steel,CAT.METAL)
    .box(x,y-.037,.006,.13,.009,.056,steel,CAT.METAL)
    .box(x-.049,y-.006,.037,.025,.055,.009,0x633c32)
    .box(x+.039,y+.031,.037,.025,.014,.004,dark)
    .box(x+.039,y+.031,.04,.018,.009,.003,0x9bd4d6,CAT.GLASS)
    .box(x-.03,y+.031,.037,.016,.01,.003,shine)
    .lathe(x-.039,.011,[[.011,.321],[.011,.331],[0,.331]],10,blue,CAT.METAL)
    .lathe(x+.04,.011,[[.008,.321],[.008,.326],[0,.326]],8,red);
  const cx = x+.008;
  k.pipe([[cx,y,.032],[cx,y,.057]],.033,.031,16,blue,CAT.METAL)
    .disc(cx,y,.057,.031,20,shine,CAT.METAL)
    .disc(cx,y,.058,.027,20,dark,0)
    .disc(cx,y,.059,.022,20,0x40728c,CAT.GLASS)
    .disc(cx,y,.060,.017,20,0x17243d,CAT.GLASS)
    .disc(cx-.006,y+.007,.061,.005,7,shine,CAT.GLASS);
  // Scalloped foil, crumbs and a little rose on a round mazapán.
  const a = .079, b = .288;
  k.pipe([[a,b,.008],[a,b,.036]],.047,.047,22,0xcea766)
    .disc(a,b,.037,.049,24,red,0)
    .disc(a,b,.038,.044,24,cream,0);
  for (let i=0;i<16;i++) {
    const angle = i*Math.PI/8;
    k.disc(a+.048*Math.cos(angle),b+.048*Math.sin(angle),.036,.005,6,cream,0)
      .disc(a+.037*Math.cos(angle),b+.037*Math.sin(angle),.039,.0018,5,0xc98840,0);
  }
  k.pipe([[a-.01,b-.026,.04],[a+.004,b+.014,.04]],.002,.0015,5,shade)
    .disc(a-.012,b-.009,.04,.008,6,0x339b5f,0)
    .disc(a+.009,b-.013,.04,.009,6,0x287957,0);
  for (let i=0;i<6;i++) k.disc(a+.012*Math.sin(i*1.048),b+.009+.012*Math.cos(i*1.048),.041,.01,8,red,0);
  k.disc(a,b+.009,.042,.013,9,rose,0).disc(a+.002,b+.009,.043,.008,9,red,0);
  // A folded letter with a wax heart sits behind a low brass rail.
  k.box(0,.127,.008,.196,.118,.008,0xeab473)
    .box(0,.128,.013,.191,.114,.003,cream);
  for (const side of [-1,1]) {
    k.pipe([[side*.095,.184,.015],[0,.12,.015]],.0014,.0014,5,0xd1a365)
      .pipe([[side*.095,.073,.015],[side*.027,.137,.015]],.001,.001,5,0xd1a365)
      .disc(side*.008,.129,.018,.01,10,red,0)
      .pipe([[side*.008,.128,.018],[0,.11,.018]],.01,.001,8,red);
  }
  k.pipe([[-.131,.081,.017],[-.131,.081,.054],[.131,.081,.054],[.131,.081,.017]],.003,.003,6,gold,CAT.GOLD);
}

export function cabinet() {
  const k = new Kit();
  shell(k,0,.23,[
    [.302,.38,.024,-.104,-front,shade],[.33,.403,.029,-.1,-.63,shade],
    [.34,.416,.033,-.088,0,mint,CAT.GLASS],[.34,.416,.033,.067,0,mint,CAT.GLASS],
    [.338,.414,.032,.074,.73,light],[.33,.406,.03,.077,front,light],
    [.309,.387,.025,.077,front,mint],[.304,.382,.024,.077,front,steel,CAT.METAL],
    [.297,.375,.022,.076,front,shine,CAT.METAL],[.285,.363,.018,.076,front,cream],
    [.275,.353,.015,.069,2.53,cream],[.275,.353,.015,-.064,Math.PI,0xc5d8be],
    [.266,.345,.014,-.074,2.32,0x87aaa3],[.251,.325,.011,-.079,front,0x86aaa3],
  ]);
  for (const x of [-.123,.123]) for (const z of [-.069,.046])
    k.lathe(x,z,[[.018,0],[.018,.009],[.016,.012],[.016,.024]],9,deep)
      .lathe(x,z,[[.017,.01],[.017,.019]],9,steel,CAT.METAL);
  for (const y of [.067,.23]) {
    k.box(0,y,-.011,.274,.014,.122,cream)
      .box(0,y,.049,.275,.017,.008,light)
      .box(0,y+.004,.054,.273,.004,.003,steel,CAT.METAL);
  }
  k.box(0,.393,.021,.119,.019,.063,cream).box(0,.392,.053,.096,.012,.003,0xffdf8a,CAT.WARM);
  for (const y of [.085,.369]) {
    k.box(.159,y,.077,.029,.032,.011,blue,CAT.METAL)
      .lathe(.168,.081,[[.008,y-.022],[.008,y+.022],[0,y+.022]],10,steel,CAT.METAL)
      .lathe(.168,.081,[[.0084,y-.003],[.0084,y+.003]],10,blue,CAT.METAL);
  }
  keepsakes(k);
  return k;
}

export function door() {
  const k = new Kit();
  shell(k,0,.23,[
    [.249,.315,.018,.064,-front,0xc4e0cf],[.263,.329,.019,.064,-front,cream],
    [.268,.334,.021,.078,-.11,cream],[.298,.375,.023,.078,-front,deep],
    [.317,.393,.027,.078,-front,deep],[.321,.397,.028,.084,.1,shade],
    [.332,.406,.032,.085,-.55,steel,CAT.METAL],[.332,.406,.032,.089,0,shine,CAT.METAL],
    [.334,.41,.034,.09,0,shade],[.334,.41,.034,.099,.22,mint,CAT.GLASS],
    [.327,.403,.031,.107,.87,light,CAT.GLASS],[.313,.389,.027,.111,1.27,light,CAT.GLASS],
    [.297,.373,.024,.113,front,mint,CAT.GLASS],
  ]);
  // Chrome lift handle with enamel inserts and recessed screw heads.
  for (const y of [.167,.318]) {
    k.disc(-.135,y,.114,.012,10,deep,0)
      .pipe([[-.135,y,.114],[-.135,y,.14]],.01,.008,8,steel,CAT.METAL)
      .ball(-.135,y,.14,.009,8,5,shine,CAT.METAL)
      .disc(-.135,y,.149,.003,7,blue,CAT.METAL);
  }
  k.pipe([[-.135,.167,.14],[-.135,.318,.14]],.007,.007,10,steel,CAT.METAL)
    .pipe([[-.135,.185,.146],[-.135,.301,.146]],.003,.003,6,deep);
  // Speed lines flank the little script nameplate.
  for (const side of [-1,1]) for (let i=0;i<3;i++)
    k.box(side*(.097-.004*i),.4-i*.006,.114,.059-.008*i,.0026,.002,shine,CAT.METAL);
  for (let i=-4;i<=4;i++)
    k.box(i*.018,.046,.113,.013,.003,.002,shade)
      .box(i*.018,.048,.114,.013,.0015,.002,shine,CAT.METAL);
  // Inner door bin and a pair of tiny bottles with contrasting caps.
  for (const [x,color] of [[-.069,red],[-.019,0xffbf38]]) {
    k.lathe(x,.044,[[.015,.107],[.016,.16],[.009,.175],[.009,.187]],9,color,CAT.GLASS)
      .lathe(x,.044,[[.0164,.126],[.0164,.149]],9,cream)
      .lathe(x,.044,[[.01,.184],[.01,.19],[0,.19]],9,steel,CAT.METAL);
  }
  k.box(0,.103,.043,.222,.009,.045,mint)
    .box(0,.118,.022,.222,.036,.008,light)
    .box(0,.133,.018,.223,.004,.004,steel,CAT.METAL);
  for (const x of [-.107,.107]) k.box(x,.118,.043,.008,.036,.045,mint);
  for (let i=0;i<5;i++) k.box(0,.336-i*.012,.063,.124,.003,.004,0x89aba5);
  return k;
}
