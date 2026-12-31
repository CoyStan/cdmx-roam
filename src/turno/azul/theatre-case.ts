import { CAT } from "../../world/furniture-models";
import { Rig, type Point, cream, gold, brass, cherry, red, ink, blue, cyan, jade, smooth } from "./theatre-rig";

const tin=0x0b6466, dark=0x143641, wine=0x700c2b, leather=0x9e4928;

// The red curtains hang in physical pleats, pulled back with a brass cord.
function curtain(k:Rig,side:number) {
  const folds=[wine,0xcb2336,0xeb4041,0x9d1033];
  const edge=(i:number,j:number):Point=>{
    const u=i/16, y=.889+j*.108;
    const w=.115-.066*Math.sin(j*Math.PI/8)+.025*(j/8)**4;
    return [side*(.867-w*(1-u)),y,.137+.024*Math.cos(i*Math.PI*.5)];
  };
  for(let i=0;i<16;i++)for(let j=0;j<8;j++)
    k.face(folds[i%4],edge(i,j),edge(i+1,j),edge(i+1,j+1),edge(i,j+1));
  k.pipe(Array.from({length:9},(_,j)=>edge(0,j)),.006,.006,5,gold);
  k.pipe([[side*.819,1.275,.171],[side*.842,1.267,.177],[side*.878,1.292,.172]],.011,.011,6,gold,CAT.GOLD);
  k.ball(side*.811,1.274,.168,.018,7,4,gold,CAT.GOLD)
    .lathe(side*.811,.168,[[.021,1.199],[.009,1.249],[0,1.25]],7,gold);
}

function feet(k:Rig) {
  for(const d of [-1,1]) {
    for(const s of [-1,1]){
      const x=d*.696;
      k.pipe([[x,.04,s*.29],[x,.68,-s*.215]],.024,.024,6,dark,CAT.METAL)
        .box(x,.024,s*.29,.084,.048,.071,ink);
    }
    k.pipe([[d*.66,.679,-.172],[-d*.66,.17,-.173]],.012,.012,5,brass,CAT.METAL)
      .box(d*.696,.68,0,.118,.057,.49,brass,CAT.METAL)
      .pipe([[d*.64,.36,.031],[d*.742,.36,.031]],.048,.048,8,brass,CAT.METAL);
  }
  k.box(0,.227,-.142,1.39,.038,.029,tin,CAT.METAL);
}

function casework(k:Rig) {
  feet(k);
  // A tin lid on a wood-lined box, double rolled brass edges and latches.
  k.box(0,1.327,-.225,1.87,1.235,.065,dark,CAT.METAL)
    .box(0,.793,.032,1.89,.207,.555,tin,CAT.METAL)
    .box(0,.794,.314,1.848,.153,.012,dark)
    .box(0,.908,.028,1.886,.024,.566,brass,CAT.GOLD)
    .box(0,.706,.031,1.895,.022,.569,brass,CAT.GOLD)
    .box(0,1.854,-.009,1.87,.197,.402,tin,CAT.METAL)
    .box(0,1.946,.19,1.855,.02,.042,gold,CAT.GOLD)
    .box(0,1.751,.156,1.805,.018,.089,brass,CAT.GOLD);
  k.print("sky",0,1.33,-.181,1.74,.90);
  k.box(0,1.849,.211,1.035,.173,.043,gold,CAT.GOLD);
  k.print("title",0,1.849,.234,1.012,.15);
  for(const d of [-1,1]){
    k.box(.898*d,1.329,-.016,.098,1.212,.393,tin,CAT.METAL)
     .box(.896*d,1.333,.185,.087,.887,.021,wine)
     .box(.94*d,1.321,.194,.012,1.212,.021,brass,CAT.GOLD)
     .box(.867*d,1.34,.189,.008,.817,.021,gold,CAT.GOLD);
    curtain(k,d);
    for(let j=0;j<8;j++) k.lamp(.901*d,1.001+j*.096,.203);
    k.print("eye",.71*d,1.845,.202,.159,.159);
    for(const x of [.571,.837])k.lamp(x*d,1.847,.20);
    k.box(d*.88,.798,.327,.088,.194,.025,brass,CAT.METAL)
     .box(d*.721,.82,.33,.12,.155,.021,brass,CAT.METAL)
     .box(d*.721,.807,.344,.09,.089,.009,ink)
     .box(d*.721,.835,.353,.063,.098,.016,gold,CAT.GOLD)
     .disc(d*.721,.812,.364,.013,8,ink,0);
    for(const y of [.745,.862]) {
      k.disc(d*.88,y,.343,.012,8,gold,CAT.GOLD);
      for(let i=0;i<17;i++) k.box(d*(.021+i*.037),y,.321,.023,.005,.003,brass);
    }
    k.box(d*.164,.806,.337,.041,.087,.029,brass,CAT.METAL)
     .disc(d*.164,.813,.358,.012,8,gold,CAT.GOLD);
  }
  k.pipe([[-.164,.789,.359],[-.132,.749,.369],[.132,.749,.369],[.164,.789,.359]],.02,.02,8,leather)
    .box(0,.758,.386,.225,.006,.003,0xde8b4e);
  // The player's card is tucked under a cast clip on the case itself.
  k.print("photo",-.442,.797,.332,.291,.172,.046);
  k.box(-.44,.897,.342,.043,.073,.019,blue)
    .box(-.448,.897,.354,.008,.06,.003,cyan)
    .box(-.44,.891,.355,.046,.009,.003,gold,CAT.GOLD);
  for(const x of [.298,.457,.612]) k.spark(x,.797,.323,x===.457?.048:.031);
}

function deliveryWindow(k:Rig) {
  // Tiny rooftop postbox, the permanent right-hand target in both shows.
  const x=.524;
  k.box(x,1.109,-.092,.293,.406,.095,0x884459)
   .box(x,1.272,-.028,.278,.242,.055,0xe79155)
   .box(x,1.265,.002,.172,.203,.017,ink)
   .box(x,1.267,.014,.144,.179,.014,gold,CAT.GLOBE)
   .box(x,1.266,.026,.009,.174,.009,cherry)
   .box(x,1.278,.026,.153,.012,.01,cherry)
   .box(x,1.143,.018,.228,.026,.037,brass)
   .box(x,1.377,.02,.328,.036,.11,red)
   .box(x,1.393,.027,.333,.012,.121,gold)
   .box(x,1.389,.093,.153,.035,.012,ink);
  for(const s of [-1,1]){
    k.box(x+.083*s,1.104,.008,.118,.047,.034,cherry);
    for(let i=0;i<3;i++) k.ball(x+s*(.05+i*.03),1.143,.046,.018,6,4,i===1?red:jade);
  }
  k.spark(x,1.09,.039,.043,cream);
}

// The envelope unfolds into a little replica of the room, with two shutters
// on their own hinges. The centre of the album print stays clear of the sill.
function upstairs(k:Rig) {
  const flat=k.hinge(), doors=[k.hinge(flat),k.hinge(flat)];
  const credit=k.hinge();
  k.mount(credit,()=>{
    k.box(0,0,0,.379,.089,.012,gold,CAT.GOLD);
    k.print("credit",0,0,.008,.363,.077);
    k.print("eye",-.146,0,.011,.068,.068);
  });
  credit.position.set(.45,.797,.337);
  k.mount(flat,()=>{
    k.box(0,.263,0,.69,.526,.04,0xdda366)
      .box(0,.257,.026,.614,.452,.017,0x184c60)
      .box(0,.254,.042,.576,.407,.018,0xffce83)
      .box(0,.265,.06,.362,.35,.023,ink)
      .box(0,.509,.029,.742,.045,.109,red)
      .box(0,.53,.028,.762,.014,.122,cream)
      .box(0,.046,.043,.718,.049,.127,0xbf5a40);
    k.print("wall",0,.262,.073,.344,.334);
    k.box(0,.446,.083,.032,.069,.015,blue)
      .box(0,.447,.092,.039,.009,.004,gold);
    // Tinaco and the work light under the roof.
    k.lathe(.23,0,[[.074,.533],[.074,.655],[.057,.674],[0,.674]],12,dark)
      .pipe([[-.259,.09,.066],[-.259,.329,.066],[-.217,.355,.066]],.009,.009,5,brass)
      .lathe(-.217,.067,[[.049,.313],[.02,.354],[0,.354]],8,jade)
      .ball(-.217,.297,.069,.026,7,4,gold,CAT.GLOBE);
    for(let i=0;i<4;i++) k.lathe(.23,0,[[.075,.55+i*.03],[.077,.558+i*.03]],12,0x26536a);
    for(let i=0;i<3;i++) k.ball(.196+i*.027,.152,.067,.022,6,4,i?jade:red);
    k.box(.227,.115,.063,.089,.065,.054,cherry);
  });
  for(const [i,d] of [-1,1].entries()) {
    const panel=doors[i]; panel.position.set(d*.31,.253,.111);
    k.mount(panel,()=>{
      k.box(-d*.155,0,0,.31,.422,.02,tin)
        .box(-d*.155,0,.015,.286,.393,.019,jade)
        .box(-d*.155,0,-.015,.287,.393,.015,dark);
      for(let n=-3;n<=3;n++) k.box(-d*.155,n*.049,.033,.252,.023,.022,tin,0,0,-.37);
      k.ball(-d*.275,0,.046,.016,7,4,gold,CAT.GOLD);
      k.print("side",-d*.155,0,-.027,.24,.25);
    });
  }
  return (t:number)=>{
    flat.position.set(0,.97,.216);
    flat.rotation.x=-Math.PI/2*(1-smooth(t/.68));
    flat.scale.setScalar(t>0?1:0);
    for(let i=0;i<2;i++)doors[i].rotation.y=(i?1:-1)*2.67*smooth((t-.39)/.61);
    credit.rotation.x=-Math.PI*(1-smooth((t-.49)/.46));
    credit.scale.setScalar(t>.49?1:0);
  };
}

export function buildCase(k:Rig) {
  casework(k);
  deliveryWindow(k);
  return upstairs(k);
}
