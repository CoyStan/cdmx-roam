import { CAT, Kit } from "../../world/furniture-models";
import { brass, bronze, cream, dark, gold, ink, jade, oak, teal, wood, type Vec } from "./stage-set";

const m=CAT.METAL, tau=2*Math.PI, red=0xbf3125, steel=0x8f9e96;
export const hub={ x:.312,y:1.705,z:5.49 };
export const dial={ y:1.828,z:5.475 };
export const lens:Vec=[0,1.378,5.126];

function table(k:Kit) {
  for (const side of [-1,1]) {
    const a=.539*side;
    k.pipe([[a,.018,5.27],[a,.818,5.84]],.017,.017,6,steel,m)
      .pipe([[a*.93,.018,5.84],[a*.93,.818,5.27]],.017,.017,6,steel,m)
      .box(a,.424,5.55,.074,.042,.091,dark)
      .box(a,.796,5.55,.058,.046,.61,wood);
    for (const z of [5.27,5.84]) k.box(a*(z>5.5?.93:1),.016,z,.048,.032,.048,ink);
  }
  k.box(0,.16,5.37,1.09,.022,.022,steel,m)
    .box(0,.16,5.74,1.01,.022,.022,steel,m)
    .box(0,.836,5.56,1.35,.041,.748,oak)
    .box(0,.82,5.56,1.355,.019,.751,wood);

  // Old case under the lamp house. The film tins and cloth are left
  // within arm's reach but clear of the operator on the left.
  k.box(0,.977,5.543,.705,.24,.516,red)
    .box(0,1.037,5.543,.716,.024,.527,dark)
    .box(0,.986,5.817,.265,.037,.036,ink)
    .box(0,.996,5.832,.15,.014,.013,oak);
  for(const s of [-1,1]) {
    k.box(s*.277,.979,5.543,.058,.252,.53,dark)
      .box(s*.277,1.023,5.816,.069,.056,.019,brass,m)
      .box(s*.277,1.023,5.828,.025,.037,.012,bronze,m);
  }
  k.lathe(.494,5.586,[[.122,.857],[.122,.937],[.128,.941],[.128,.961],[0,.961]],14,steel,m)
    .lathe(.493,5.582,[[.12,.961],[.12,.998],[.126,1.003],[.126,1.018],[0,1.018]],14,teal,m)
    .lathe(.493,5.582,[[.081,1.021],[0,1.021]],12,cream)
    .box(-.492,.87,5.72,.238,.029,.266,teal,0,.26)
    .box(-.493,.892,5.72,.235,.019,.264,jade,0,.26)
    .box(-.49,.912,5.718,.136,.021,.239,cream,0,.26)
    .pipe([[-.53,.937,5.63],[-.46,.937,5.791]],.011,.012,6,red);
}

export function machine(k:Kit) {
  table(k);
  k.box(0,1.142,5.523,.469,.087,.474,ink)
    .box(0,1.312,5.535,.417,.309,.422,teal,m)
    .box(0,1.473,5.535,.386,.038,.405,jade,m)
    .box(0,1.319,5.751,.384,.241,.022,ink)
    .box(0,1.317,5.765,.352,.211,.018,bronze,m)
    .box(0,1.317,5.776,.333,.195,.011,dark)
    .box(0,1.282,5.784,.236,.041,.012,ink)
    .box(0,1.31,5.786,.176,.013,.012,cream,CAT.WARM);
  for (const s of [-1,1]) {
    const x=s*hub.x;
    k.pipe([[s*.136,1.378,5.421],[x,hub.y,5.421]],.035,.025,7,bronze,m)
      .pipe([[x,hub.y,5.404],[x,hub.y,hub.z]],.024,.024,8,ink,m)
      .box(s*.183,1.302,5.533,.085,.199,.228,jade,m)
      .disc(s*.125,1.362,5.785,.027,9,steel,m)
      .disc(s*.125,1.362,5.789,.018,8,s<0?0xcb3c25:0xe8a433,CAT.WARM)
      .box(s*.133,1.233,5.79,.041,.021,.025,steel,m);
    for (let i=0;i<7;i++) k.box(s*.227,1.306,5.451+i*.026,.009,.138,.012,ink);
    // The two reels share a plane with the gate and feed through rollers
    // on opposite sides. Spokes reveal the rolled film behind them.
    k.pipe([[x+s*.126,hub.y,hub.z],[s*.425,1.638,hub.z],[s*.288,1.436,hub.z],
      [s*.228,1.432,hub.z],[s*.175,1.447,hub.z]],.008,.008,5,dark)
      .disc(s*.29,1.447,5.503,.028,9,brass,m)
      .disc(s*.29,1.447,5.506,.011,7,ink,CAT.PLAIN)
      .pipe([[s*.123,1.388,5.464],[s*.29,1.447,5.464]],.021,.014,5,teal,m);
  }
  k.pipe([[0,1.263,5.351],[0,1.301,5.256]],.108,.093,14,ink,m)
    .pipe([[0,1.301,5.256],[0,1.344,5.172]],.082,.083,14,brass,m)
    .pipe([[0,1.344,5.172],lens],.088,.099,14,ink,m)
    .disc(...lens,.098,14,bronze,m,-1)
    .disc(0,lens[1],lens[2]-.003,.073,13,cream,CAT.WARM,-1);
  // The split focus scale peeks above the housing between the reels.
  k.box(0,1.642,5.418,.095,.342,.065,teal,m)
    .box(0,1.64,5.451,.035,.285,.012,brass,m)
    .pipe([[0,dial.y,5.38],[0,dial.y,dial.z]],.096,.096,20,bronze,m)
    .disc(0,dial.y,dial.z,.095,20,brass,m)
    .disc(0,dial.y,dial.z+.002,.087,20,ink,CAT.PLAIN);
  for(let j=-5;j<=5;j++) {
    const a=j*.227, c=Math.cos(a), s=Math.sin(a);
    k.pipe([[s*.071,dial.y+c*.071,dial.z+.005],[s*.084,dial.y+c*.084,dial.z+.005]],
      .003,.003,4,cream,CAT.WARM);
  }
}

// A thin open rim and a bronze star, instead of a wheel with painted
// holes. Local +Z points at the projectionist. Both use this geometry.
export function spool(small:boolean) {
  const k=new Kit(), n=small?20:32;
  function ring(r:number,w:number,z:number,h:number,tone:number) {
    const start=k.pos.length;
    k.lathe(0,0,[[r,z],[r,z+h],[r-w,z+h],[r-w,z],[r,z]],n,tone,m);
    for(let i=start;i<k.pos.length;i+=3) {
      const y=k.pos[i+1], ny=k.nor[i+1];
      k.pos[i+1]=-k.pos[i+2]; k.pos[i+2]=y;
      k.nor[i+1]=-k.nor[i+2]; k.nor[i+2]=ny;
    }
  }
  k.pipe([[0,0,-.024],[0,0,.024]],.126,.126,n,dark)
    .disc(0,0,.024,.126,n,0x542a25,0)
    .disc(0,0,-.024,.126,n,0x56291d,0,-1);
  for(const s of [-1,1]) {
    const z=s*.032;
    ring(.207,.017,z-.007,.014,teal);
    ring(.204,.007,z+s*.008-.002,.004,brass);
    for(let i=0;i<6;i++) {
      const a=tau*i/6, c=Math.cos(a), b=Math.sin(a);
      k.pipe([[.039*c,.039*b,z],[.197*c,.197*b,z]],.028,.015,5,brass,m)
        .disc(.171*c,.171*b,z+s*.016,.009,6,ink,m,s);
    }
    k.disc(0,0,s*.042,.075,14,bronze,m,s)
      .disc(0,0,s*.044,.061,14,brass,m,s)
      .disc(0,0,s*.046,.041,10,red,0,s)
      .disc(0,0,s*.05,.024,10,gold,m,s)
      .disc(.026,.197,s*.043,.009,7,cream,CAT.WARM,s);
  }
  return k.geometry();
}

export function pointer() {
  return new Kit().disc(0,0,0,.047,14,teal,m)
    .disc(0,0,.003,.033,12,brass,m)
    .pipe([[0,-.022,.011],[0,.073,.011]],.011,.004,6,red,CAT.WARM)
    .disc(0,0,.019,.011,9,gold,m)
    .geometry();
}
