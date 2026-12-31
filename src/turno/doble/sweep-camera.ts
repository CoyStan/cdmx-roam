import { CAT, Kit } from "../../world/furniture-models";

type Vec = [number,number,number];
const ink=0x172124, vulcanite=0x283333, leather=0x5a2c22, mahogany=0x863922, oak=0xb85f33;
const brass=0xc58337, gilt=0xffcd65, steel=0xa1a194, paper=0xffefca, red=0xcd3823;
const metal=CAT.METAL;

// Timber survey tripod. The two rails at the head of each leg slide past
// the single lower spar. Feet and the case sit directly on the paving.
export function tripod() {
  const k=new Kit();
  for (let i=0;i<3;i++) {
    const yaw=i*2*Math.PI/3+.23,s=Math.sin(yaw),c=Math.cos(yaw);
    const at=(r:number,y:number,x=0):Vec=>[r*s+c*x,y,r*c-s*x];
    for (const side of [-1,1]) {
      k.pipe([at(.082,1.03,.038*side),at(.325,.396,.026*side)],.024,.019,5,oak)
        .pipe([at(.086,1.018,.06*side),at(.295,.465,.047*side)],.004,.003,4,leather);
    }
    k.pipe([at(.193,.747),at(.448,.068)],.03,.018,6,mahogany)
      .pipe([at(.449,.077),at(.463,.031)],.024,.017,7,brass,metal)
      .pipe([at(.463,.033),at(.472,.002)],.019,.013,7,ink)
      .pipe([at(.082,1.024,-.072),at(.082,1.024,.072)],.028,.028,8,brass,metal)
      .pipe([at(.295,.46),at(0,.384)],.006,.006,5,brass,metal);
    for (const y of [.414,.716]) {
      const r=.083+(1.03-y)*.38;
      k.box(...at(r,y),.115,.039,.067,brass,metal,yaw,.36)
        .box(...at(r+.031,y+.012),.046,.016,.02,ink,0,yaw,.36);
    }
    k.ball(...at(.333,.427),.018,6,4,gilt,metal);
  }
  k.lathe(0,0,[[0,.35],[.021,.35],[.021,.94],[.042,.95],[.048,1.019]],8,ink)
    .lathe(0,0,[[0,.984],[.126,.997],[.142,1.046],[.142,1.071],[.088,1.078]],18,brass,metal)
    .lathe(0,0,[[.09,1.074],[.094,1.096],[.172,1.118],[.172,1.151],[0,1.151]],24,vulcanite)
    .lathe(0,0,[[.175,1.13],[.175,1.147],[.121,1.148]],24,gilt,metal);
  // Marks on the turntable. The red pointer on the moving carriage
  // travels across this scale as the lens follows the group.
  for(let i=-8;i<=8;i++) {
    const yaw=i*.078;
    k.box(.164*Math.sin(yaw),1.149,-.164*Math.cos(yaw),.003,.003,i%4?.013:.028,ink,0,-yaw);
  }
  // The photographer's trunk, stencilled with a little ivory fan.
  const x=-.77,z=.08;
  k.box(x,.153,z,.554,.306,.347,0x154845)
    .box(x,.272,z,.565,.079,.36,0x1a6058)
    .box(x,.234,z,.562,.014,.358,brass,metal)
    .box(x,.177,z-.183,.172,.077,.007,paper)
    .disc(x,.166,z-.188,.026,10,red,0,-1);
  for (let i=-2;i<=2;i++) {
    k.pipe([[x+i*.014,.174,z-.19],[x+i*.031,.206-Math.abs(i)*.01,z-.19]],.001,.004,4,red);
  }
  for (const d of [-.188,.188]) {
    k.box(x+d,.157,z,.042,.317,.366,leather)
      .box(x+d,.23,z-.187,.052,.069,.012,brass,metal)
      .box(x+d,.224,z-.195,.025,.018,.006,gilt,metal);
  }
  // Rolled up focusing cloth with woven coloured bands.
  k.pipe([[x-.224,.377,z+.048],[x+.23,.377,z+.048]],.069,.074,9,red);
  for(const d of [-.172,-.145,.115,.144])
    k.pipe([[x+d,.377,z+.048],[x+d+.016,.377,z+.048]],.075,.075,9,d<-.15||d>.12?gilt:paper);
  k.pipe([[x+.231,.377,z+.048],[x+.238,.377,z+.048]],.073,.002,10,leather)
    .pipe([[x-.224,.377,z+.048],[x-.231,.377,z+.048]],.069,.002,10,leather);
  return k.geometry();
}

// Lens at y=0 pointing along +Z. The film travels behind a vertical slit,
// between two round-ended magazines in the back of the rotating box.
export function panorama() {
  const k=new Kit();
  k.lathe(0,0,[[.124,-.198],[.124,-.176],[0,-.171]],18,brass,metal)
    .box(0,-.164,.066,.358,.037,.499,mahogany)
    .box(0,-.188,.155,.02,.012,.048,red)
    .box(0,-.006,-.053,.392,.284,.245,leather)
    .box(0,-.003,-.179,.372,.238,.014,ink)
    .box(0,.004,-.188,.295,.196,.008,0x184e4b)
    .box(0,.003,-.194,.229,.168,.009,vulcanite)
    .box(0,0,-.201,.019,.152,.008,ink)
    .box(0,.002,-.206,.003,.144,.004,0xffd495,CAT.WARM);
  for (const side of [-1,1]) {
    const x=.193*side;
    k.lathe(x,-.086,[[.058,-.144],[.067,-.134],[.067,.118],[.057,.137]],12,vulcanite)
      .lathe(x,-.086,[[.041,.14],[.039,.161],[0,.162]],10,gilt,metal)
      .box(x,.166,-.086,.038,.01,.012,ink)
      .box(x,-.006,.009,.027,.262,.097,oak)
      .box(x,.001,.063,.026,.26,.016,brass,metal)
      .box(x*.72,-.135,.189,.024,.015,.249,brass,metal);
    for (const y of [-.119,.108]) {
      k.lathe(x,-.086,[[.069,y-.008],[.069,y+.008]],12,brass,metal)
        .disc(x,y,.073,.007,6,gilt,metal)
        .disc(x*.89,y*.85,-.189,.006,6,gilt,metal,-1);
    }
  }
  for (const y of [-.146,.137]) {
    k.box(0,y,-.052,.468,.022,.273,oak)
      .box(0,y+.009,-.052,.47,.005,.275,brass,metal);
  }
  k.pipe([[-.106,.14,-.04],[-.102,.187,-.04],[-.07,.199,-.04],[.07,.199,-.04],
    [.102,.187,-.04],[.106,.14,-.04]],.013,.013,6,leather);
  // Scalloped leather bellows, square focusing standard and nested
  // lens hoods. Viewed at an angle, the front element sits below the rim.
  for(let i=0;i<7;i++) {
    const r=.247-i*.008;
    k.box(0,0,.086+i*.02,r+.036,r,.021,ink)
      .box(0,0,.082+i*.02,r+.045,r+.009,.009,0x333639);
  }
  k.box(0,0,.227,.253,.259,.035,mahogany)
    .box(0,0,.246,.235,.24,.007,brass,metal)
    .box(0,0,.253,.204,.205,.009,vulcanite);
  function ring(z:number,r:number,end:number,r1:number,color:number) {
    k.pipe([[0,0,z],[0,0,end]],r,r1,18,color,metal)
      .disc(0,0,end,r1,18,color,metal);
  }
  ring(.257,.09,.272,.089,brass);
  ring(.272,.084,.314,.077,ink);
  ring(.314,.079,.321,.081,gilt);
  ring(.321,.077,.345,.081,brass);
  ring(.345,.081,.349,.085,gilt);
  ring(.349,.077,.35,.077,ink);
  k.pipe([[0,0,.349],[0,0,.36]],.085,.085,18,gilt,metal)
    .disc(0,0,.351,.067,18,0x335050,CAT.GLASS)
    .disc(0,0,.352,.05,18,0x062132,CAT.GLASS)
    .disc(0,0,.353,.029,16,ink,0)
    .disc(-.021,.027,.354,.013,8,0xbbf7f4,CAT.WARM)
    .disc(-.005,.045,.354,.005,6,paper,CAT.WARM);
  for(const x of [-.107,.107])for(const y of [-.108,.108])
    k.disc(x,y,.252,.007,7,gilt,metal);
  // Cable release with a red air bulb, warming lamp and ground glass.
  k.pipe([[-.12,.008,.226],[-.21,-.043,.23],[-.23,-.204,.19],
    [-.28,-.278,.09],[-.32,-.203,.028],[-.31,-.14,.005]],.005,.005,6,ink)
    .ball(-.31,-.11,.005,.027,8,6,red,0,1.58)
    .box(.114,.167,.036,.057,.042,.048,ink)
    .box(.114,.167,.062,.047,.028,.006,0xb3ebe0,CAT.GLASS)
    .ball(-.128,.162,.041,.019,8,5,0xffac36,CAT.WARM);
  return k.geometry();
}

// A brass film advance on the back, offset from the vertical slit.
export function windingKey() {
  const k=new Kit();
  k.pipe([[0,0,0],[0,0,-.023]],.069,.067,16,brass,metal)
    .disc(0,0,-.023,.067,16,gilt,metal,-1)
    .disc(0,0,-.024,.059,16,ink,0,-1);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    k.disc(.04*Math.cos(a),.04*Math.sin(a),-.025,.012,8,brass,metal,-1);
  }
  k.box(0,.039,-.032,.018,.116,.011,gilt,metal)
    .disc(0,0,-.04,.011,8,steel,metal,-1)
    .pipe([[0,.088,-.03],[0,.088,-.077]],.012,.015,8,mahogany)
    .disc(0,.088,-.078,.015,8,red,0,-1);
  return k.geometry();
}
