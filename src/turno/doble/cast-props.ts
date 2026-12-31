import { CAT, Kit } from "../../world/furniture-models";

type P = [number,number,number];
const cream=0xffebbd, egg=0xffb725, red=0xc93434, jade=0x076a67, ink=0x211f30;
const steel=0xb9ced4, orange=0xf66b19, glass=0x214354, rim=0xffda78;

// Nico's hand-printed postcard. The copper dome, twin piers and stair
// line repeat the very monument the group is standing in front of.
export function postcard() {
  const k=new Kit(), copper=0xd76436, paper=0xffefd0, sky=0x56b5bd;
  k.box(0,0,0,.215,.146,.005,paper)
    .box(0,0,.003,.199,.13,.002,sky)
    .disc(-.061,.033,.0045,.018,12,egg,0)
    .disc(.008,.012,.005,.041,16,copper,0)
    .box(.008,-.018,.006,.108,.055,.002,cream)
    .box(.008,-.026,.008,.050,.047,.002,ink)
    .box(.008,.01,.007,.102,.007,.002,red)
    .box(0,-.05,.009,.199,.03,.002,jade)
    .box(.008,-.041,.011,.125,.007,.002,cream)
    .box(.008,-.05,.011,.143,.006,.002,cream);
  for (let i=0;i<3;i++) k.box(-.061,-.032+i*.012,-.003,.055,.003,.001,ink);
  return k.box(.064,.034,-.003,.038,.052,.001,red);
}

// Match Nico Luna's original mission drawing. Fit the sweatband around
// chavo's curls and the temples behind the ears, all in head bind space.
export function cap() {
  const k=new Kit();
  k.lathe(0,.054,[[0,1.58],[.129,1.58],[.13,1.616],[.121,1.656],[.098,1.691],
    [.065,1.71],[.02,1.718],[0,1.718]],18,jade)
    .lathe(0,.054,[[.13,1.582],[.131,1.592]],18,rim)
    .ball(0,1.72,.054,.013,7,4,egg,CAT.METAL,.68);
  const end=k.pos.length;
  k.ball(0,1.586,.162,.115,16,4,0x064f55,0,.072);
  for (let i=end;i<k.pos.length;i+=3) k.pos[i+2]=.162+.66*(k.pos[i+2]-.162);
  k.disc(0,1.623,.183,.022,12,cream,0)
    .disc(0,1.623,.184,.014,10,0xe76431,0);
  for (const s of [-1,1]) {
    const ring:P[]=[];
    for (let j=0;j<=14;j++) {
      const a=j*Math.PI/7;
      ring.push([s*.033+.027*Math.cos(a),1.544+.025*Math.sin(a),.153-s*.009*Math.cos(a)]);
    }
    k.pipe(ring,.0037,.0037,5,ink)
      .pipe([[s*.059,1.55,.144],[s*.081,1.551,.12],[s*.085,1.545,.031]],.0038,.003,4,ink)
      .ball(s*.061,1.55,.146,.0042,5,3,rim,CAT.METAL);
  }
  k.pipe([[-.007,1.546,.162],[0,1.549,.163],[.007,1.546,.162]],.003,.003,5,ink);
  return k;
}

// Luz brought the pocket version of her prize. The roof, tiny split
// bumpers and whitewalls are still readable in a full-length photograph.
export function vochito() {
  const k=new Kit();
  k.box(0,.064,0,.244,.068,.101,orange)
    .box(.006,.029,0,.203,.012,.088,ink)
    .box(-.009,.111,0,.127,.052,.089,glass,CAT.GLASS)
    .box(-.009,.137,0,.126,.012,.101,orange)
    .box(.061,.112,0,.012,.06,.104,orange,0,0,.34);
  const first=k.pos.length;
  k.ball(-.012,.14,0,.068,12,4,orange,0,.22);
  for(let i=first;i<k.pos.length;i+=3) k.pos[i+2]*=.77;
  for (const s of [-1,1]) {
    k.box(.01,.114,.046*s,.008,.05,.007,orange)
      .box(-.073,.108,.045*s,.019,.054,.008,orange)
      .box(0,.036,.059*s,.128,.009,.013,steel,CAT.METAL)
      .box(s*.125,.046,0,.011,.013,.129,steel,CAT.METAL)
      .ball(.117,.082,s*.045,.014,7,4,cream,CAT.GLASS)
      .ball(-.12,.074,s*.044,.012,7,4,red);
    for (const x of [-.082,.082]) {
      k.ball(x,.057,s*.049,.041,8,4,orange,0,.92)
        .pipe([[x,.033,s*.043],[x,.033,s*.082]],.033,.033,10,ink)
        .disc(x,.033,s*.083,.033,10,ink,0,s)
        .disc(x,.033,s*.084,.023,10,cream,0,s)
        .disc(x,.033,s*.085,.016,9,steel,CAT.METAL,s);
    }
  }
  return k;
}

// The fired-clay cup Vera gives Maru, with Beto's little painted flower.
// The handle, not the centre of the cup, rests at the palm anchor.
export function atole() {
  const k=new Kit(), clay=0xa94226, x=.098;
  k.lathe(x,0,[[0,-.08],[.043,-.08],[.072,-.032],[.062,.043],[.066,.058],
    [.061,.064],[.055,.062],[.053,.05]],14,clay)
    .lathe(x,0,[[.054,.051],[0,.051]],14,0xf9b798)
    .lathe(x,0,[[.0725,-.034],[.068,.002]],14,jade)
    .lathe(x,0,[[.068,.002],[.0675,.009]],14,cream)
    .lathe(x,0,[[.067,.055],[.063,.063]],14,egg)
    .pipe([[.043,.031,0],[.01,.042,0],[0,.023,0],[0,-.019,0],[.034,-.036,0]],.01,.01,6,clay);
  for(let i=0;i<6;i++) k.disc(x+.013*Math.sin(i*Math.PI/3),-.016+.013*Math.cos(i*Math.PI/3),.073,.007,7,cream,0);
  k.disc(x,-.016,.074,.007,7,egg,0);
  return k;
}

// Beto never forgets the extra bolillo. Use the same sun on jade as the
// bag in the opening handoff and leave the twist handles at the origin.
export function bread() {
  const k=new Kit();
  k.box(0,-.236,0,.25,.207,.156,0xf2c989)
    .box(0,-.146,0,.256,.027,.16,0xab5c2c)
    .box(0,-.308,0,.252,.059,.158,jade)
    .disc(0,-.219,.08,.055,16,red,0)
    .disc(0,-.219,.081,.04,14,cream,0)
    .disc(.008,-.217,.082,.021,10,egg,0);
  for (const s of [-1,1]) {
    k.pipe([[-.071,-.145,.072*s],[-.048,-.016,.038*s],[-.023,0,.017*s],[.023,0,.017*s],
      [.048,-.016,.038*s],[.071,-.145,.072*s]],.006,.006,5,0x915327);
    const x=s*.078, y=-.132+s*.015;
    k.ball(x,y,0,.05,9,6,0xcc6d27,0,2.06)
      .pipe([[x-.018,y+.024,.045],[x,y+.055,.044],[x+.009,y+.08,.031]],.008,.006,5,cream);
  }
  return k;
}

// The cream and ginger cats from Nico's four postcards. A bent cane
// handle sits behind the two silhouettes, clear of the turning heads.
export function carrier() {
  const k=new Kit(), cane=0xb76c30, straw=0xefbc66;
  k.lathe(0,0,[[0,.006],[.267,.006],[.278,.018],[.343,.229],[.333,.244],[0,.244]],20,cane)
    .ball(0,.242,0,.327,20,5,jade,0,.142);
  for(let i=0;i<8;i++) {
    const y=.026+i*.029, r=.282+i*.009;
    k.lathe(0,0,[[r,y],[r+.007,y+.016]],20,i===3 || i===4 ? red : straw);
  }
  for(let j=0;j<24;j++){
    const a=j*Math.PI/12, s=Math.sin(a), c=Math.cos(a);
    k.pipe([[.272*s,.008,.272*c],[.349*s,.24,.349*c]],.008,.008,4,cane);
  }
  k.lathe(0,0,[[.344,.213],[.353,.222],[.351,.242],[.335,.249]],20,egg);
  const arch:P[]=[];
  for(let i=0;i<=20;i++) {
    const a=i*Math.PI/20;
    arch.push([.335*Math.cos(a),.205+.402*Math.sin(a),-.055-.145*Math.sin(a)]);
  }
  k.pipe(arch,.016,.016,7,cane);
  for(let i=2;i<k.pos.length;i+=3) k.pos[i]*=.64;
  for (const s of [-1,1]) {
    const fur=s===-1 ? 0xfff0d4 : 0xe68730;
    k.ball(s*.14,.266,.056,.123,12,6,fur,0,1.02);
    for (const side of [-1,1]) k.ball(s*.14+side*.058,.257,.185,.033,7,5,cream,0,1.12);
  }
  k.pipe([[.238,.29,-.033],[.339,.33,-.023],[.376,.262,.018],[.36,.137,.04],
    [.391,.088,.065],[.428,.113,.066]],.029,.023,7,orange);
  for(let i=0;i<3;i++) k.ball(.374-i*.006,.24-i*.045,.023+i*.008,.026,7,4,0x994026,0,.55);
  return k;
}

export function cat(ginger:boolean) {
  const fur=ginger ? 0xe68730 : 0xfff0d4, tabby=ginger ? 0x963b26 : 0x625a70;
  const k=new Kit();
  k.ball(0,0,0,.111,14,9,fur,0,.87);
  for (const s of [-1,1]) {
    k.pipe([[s*.056,.042,0],[s*.077,.082,0],[s*.094,.137,.005]],.053,.002,7,fur)
      .pipe([[s*.061,.066,.035],[s*.086,.117,.017]],.022,.001,6,0xe7756c)
      .ball(s*.041,.009,.102,.016,8,5,0x7da749)
      .ball(s*.041,.009,.112,.011,7,4,ink,0,1.2)
      .ball(s*.041-.004,.015,.121,.004,5,3,cream)
      .ball(s*.016,-.029,.096,.026,7,4,cream,0,.74);
    for(const i of [-1,1]) k.pipe([[s*.037,-.031,.111],[s*.127,-.035+i*.02,.116]],.0026,.001,4,ink);
  }
  for (const i of [-1,0,1]) k.pipe([[i*.028,.088,.031],[i*.025,.072,.074],[i*.021,.046+.01*Math.abs(i),.097]],
    .012,.0035,5,tabby);
  k.ball(0,-.022,.12,.011,7,4,0xcd5965,0,.72);
  return k;
}
