import { CAT, Kit } from "../world/furniture-models";

type P3 = [number,number,number];
const rubber = 0x191c23, jet = 0x101218, chrome = 0xadb6b9, ivory = 0xcab496;
const pad = 0x333741, rose = 0xb14268, enamel = 0x37696b, gold = 0xffae2b;

// Turn a profile toward the driver (-Z) and give the instrument a slight
// rake. The wheel has its own steering pivot and uses the same local axes.
function bezel(k: Kit, at: P3, profile: [number,number][], color: number, cat: number, tilt = 0, count = 40) {
  const start = k.pos.length, a = tilt - Math.PI/2, c = Math.cos(a), s = Math.sin(a);
  k.lathe(0,0,profile,count,color,cat);
  for (let i=start; i<k.pos.length; i+=3) {
    const y = k.pos[i+1], z = k.pos[i+2], ny = k.nor[i+1], nz = k.nor[i+2];
    k.pos[i] += at[0]; k.pos[i+1] = at[1]+c*y-s*z; k.pos[i+2] = at[2]+s*y+c*z;
    k.nor[i+1] = c*ny-s*nz; k.nor[i+2] = s*ny+c*nz;
  }
}

export function steeringWheel(classic: boolean, sport = false) {
  const k = new Kit(), hub: P3 = [0,0,0];
  const r = sport ? .173 : classic ? .19 : .184, thickness = sport ? .017 : classic ? .012 : .018;
  const grip: [number,number][] = [];
  for (let i=0; i<=8; i++) {
    const a = i*Math.PI/4;
    grip.push([r + thickness*Math.cos(a),thickness*Math.sin(a)]);
  }
  bezel(k,hub,grip,classic ? ivory : 0x252832,CAT.TRIM,0,56);
  const seam = r-thickness;
  bezel(k,hub,[[seam+.001,.008],[seam-.001,.005],[seam,.002]],sport ? gold : classic ? chrome : rose,CAT.TRIM,0,56);
  if (classic) {
    k.box(0,0,0,2*r,.021,.016,ivory,CAT.TRIM)
      .box(0,0,-.009,2*r,.008,.005,chrome,CAT.METAL);
    // A half horn ring keeps the top of the speedometer unobstructed.
    const curve: P3[] = [];
    for (let i=0; i<=16; i++) {
      const a = Math.PI*i/16;
      curve.push([.118*Math.cos(a),-.118*Math.sin(a),.003]);
    }
    k.pipe(curve,.004,.004,6,chrome,CAT.METAL);
  } else if (sport) {
    // A gold witness mark goes over the top of the grip, so it remains
    // visible when countersteering. The main spokes angle down below the revs.
    k.pipe([[-.012,r,0],[.012,r,0]],.018,.018,10,gold,CAT.TRIM);
    for (const side of [-1,1]) {
      k.pipe([[.033*side,0,0],[.119*side,-.014,0],[.171*side,.002,0]],.022,.026,8,pad)
       .pipe([[.052*side,-.01,-.019],[.129*side,-.022,-.016]],.004,.003,5,chrome,CAT.METAL)
       .pipe([[.014*side,-.036,0],[.049*side,-.163,0]],.011,.015,6,chrome,CAT.METAL);
      k.box(.093*side,.003,-.021,.034,.014,.008,jet);
      for (const j of [-1,1]) k.box(.093*side+j*.008,.004,-.025,.005,.002,.002,ivory,CAT.TRIM);
      k.box(side*.137,.015,.05,.022,.135,.012,pad)
       .box(side*.137,.066,.043,.011,.002,.003,chrome,CAT.METAL);
    }
  } else {
    for (const side of [-1,1]) {
      k.pipe([[.04*side,0,0],[.177*side,.036,0]],.035,.024,8,pad)
        .pipe([[.065*side,-.013,-.032],[.157*side,.015,-.022]],.006,.003,5,chrome,CAT.METAL);
    }
    k.box(0,-.118,0,.044,.135,.024,pad)
      .box(0,r,-.009,.011,.031,.022,rose,CAT.TRIM);
  }
  const size = sport ? .053 : classic ? .049 : .073;
  bezel(k,hub,[[size,-.017],[size,.016],[size-.011,.031],[0,.034]],classic ? 0x213738 : pad,CAT.TRIM,0,24);
  bezel(k,hub,[[.022,.032],[.02,.036],[.016,.036],[.015,.032]],chrome,CAT.METAL,0,20);
  if (sport) {
    k.pipe([[-.011,.009,-.037],[-.003,-.009,-.037],[.008,.012,-.037]],.003,.002,6,gold,CAT.TRIM)
      .pipe([[.004,-.009,-.037],[.014,.01,-.037]],.002,.001,6,ivory,CAT.TRIM);
  }
  return k;
}

function shell(k: Kit, classic: boolean, front: number, top: number, sport: boolean) {
  const width = classic ? .64 : .747, far = sport ? .93 : classic ? .72 : 1.16;
  const crest = classic ? 1.568 : 1.475, head = classic ? .255 : .306;
  const post = sport ? .703 : classic ? .568 : .692, end = sport ? .742 : classic ? .608 : .941;
  const tint = sport ? 0x252933 : classic ? 0x44423d : pad;
  const trim = sport ? gold : classic ? chrome : rose;
  const depth = far-front;
  // Continuous footwell, door cards and dash hide the reverse of the exterior
  // shell, including when the driver turns to look through the side windows.
  k.box(0,.344,-.17,2*width,.034,2.72,jet)
    .box(0,.627,sport ? -.85 : -1.35,2*width,.592,.11,rubber)
    .box(0,top-.339,front+depth/2,2*width,.636,depth,classic ? enamel : pad,CAT.TRIM)
    .box(0,top-.023,front+depth/2,2*width,.046,depth,rubber)
    .pipe([[-width,top-.018,front],[width,top-.018,front]],.019,.019,10,rubber)
    .box(0,top-.058,front-.002,2*width,sport ? .004 : .008,.006,trim,CAT.TRIM);
  const arch: P3[] = [];
  // Follow the lower edge of the raked glass. The Vocho has a raised
  // plenum at the foot of the windscreen, just behind its curved hood.
  const lip = classic ? .047 : .019;
  k.box(0,top+lip/2-.004,far-.028,2*width,lip+.01,.056,rubber)
    .pipe([[-width,top+lip-.004,far-.053],[width,top+lip-.004,far-.053]],.008,.008,7,jet);
  // The coupé has a long, low scuttle. Bridge the front axle to the
  // windscreen base, stopping beneath the first painted stripe.
  if (sport) k.box(0,.939,1.03,1.475,.038,.224,rubber)
    .box(0,.938,.813,1.51,.036,.233,rubber)
    .pipe([[-.716,.954,.925],[.716,.954,.925]],.006,.006,6,jet);
  for (const side of [-1,1]) {
    const x = side*(width-.016);
    k.box(x,top-.36,-.2,.054,.68,2.4,rubber)
      .box(x,top-.021,-.2,.063,.034,2.4,tint)
      .box(x-side*.03,top-.087,-.14,.012,.011,1.46,sport ? gold : classic ? enamel : rose,CAT.TRIM);
    const hem: P3 = [post*side,top-.015,end];
    if (sport) {
      // Windshield posts run uninterrupted up to the lining. The return
      // joins them *above* the side window, leaving a clear side mirror.
      const high: P3 = [.582*side,1.37,.268];
      k.pipe([hem,[.642*side,1.123,.542],high],.028,.023,9,tint)
        .pipe([[.675*side,.945,.736],[.624*side,1.123,.535],[.568*side,1.367,.262]],.011,.008,6,rubber)
        .pipe([high,[.625*side,1.365,-.1],[.651*side,1.34,-.715]],.027,.034,8,tint)
        .box(side*.698,1.356,-.26,.113,.093,.91,tint)
        .box(side*.41,.959,.846,.181,.003,.021,jet);
      continue;
    }
    const shoulder: P3 = [(post-.033)*side,crest-.069,head+.046];
    const brow: P3 = [(post-.118)*side,crest-.015,head+.008];
    k.pipe([hem,shoulder,brow],.037,.032,8,tint)
      .pipe([[hem[0]-.031*side,hem[1],hem[2]], [shoulder[0]-.027*side,shoulder[1],shoulder[2]],brow],.012,.01,6,jet)
      .pipe([shoulder,[shoulder[0],crest-.051,-.2],[shoulder[0],crest-.11,-1.08]],.039,.039,7,tint);
    // Short returns close the join between pillar and headliner even where
    // the near plane cuts the long side rail on very wide screens.
    k.box(side*(post-.006),crest-.02,head-.46,.163,.082,1.005,tint)
      .box(side*post,crest-.016,head+.032,.184,.095,.014,tint);
    if (classic) k.box(side*.604,crest-.017,.137,.185,.091,.012,tint);
    const channel = side*.412;
    k.box(channel,top+.001,front+.148,.235,.003,.026,jet);
    for (let i=-1; i<=1; i+=2) k.box(channel,top+.003,front+.148+i*.006,.222,.002,.003,pad);
    if (side<0) arch.push(shoulder,brow,[0,crest,head]);
    else arch.push(brow,shoulder);
  }
  if (sport) {
    // Under braking the near plane cuts through the lining. Close the
    // cut with a face towards the driver, just beyond both pillar tops.
    k.box(0,1.455,-.50,1.49,.179,1.554,tint)
      .box(0,1.505,.282,1.49,.278,.012,tint)
      .pipe([[-.591,1.37,.268],[0,1.388,.27],[.591,1.37,.268]],.017,.017,8,rubber);
    return;
  }
  k.pipe(arch,.032,.032,8,tint)
    .box(0,crest+.055,head-.78,2*width,.126,1.627,tint);
}

// Layered bezels keep the bright instrument tucked under a dark padded lip.
// Passenger-side details distinguish the cab and the vintage car at a glance.
export function cabin(classic: boolean, x: number, y: number, z: number, sport = false) {
  const k = new Kit(), front = z+.063, top = y+(sport ? .069 : .076);
  shell(k,classic,front,top,sport);
  if (sport) {
    // The raised cluster is read over the compact rim, including at full
    // lock. Keep the steering column underneath the instrument housing.
    k.box(x,.918,z+.046,.34,.15,.056,jet)
      .box(x,.997,z+.032,.353,.013,.09,rubber)
      .pipe([[x,y-.06,z-.204],[x,y-.103,front+.02]],.032,.044,10,rubber)
      .box(-.235,.862,front-.006,.721,.047,.018,jet);
    for (let j=-1; j<=1; j++) k.box(-.235,.862+j*.012,front-.017,.711,.004,.005,pad);
    for (const u of [-.494,.035]) k.box(u,.862,front-.019,.044,.01,.012,chrome,CAT.METAL);
    for (const u of [-.54,-.522]) k.box(u,.922,front-.004,.011,.017,.01,u<-.53?gold:ivory,CAT.TRIM);
    return {k,badgeZ:front};
  }
  const at: P3 = [x,y,z];
  bezel(k,at,[[.106,-.124],[.1,-.012],[.096,.003],[.085,.003],[.08,-.004],[0,-.004]],rubber,CAT.PLAIN,.23);
  bezel(k,at,[[.093,.003],[.091,.006],[.085,.006],[.082,.001]],classic ? chrome : 0x59636d,CAT.METAL,.23);
  k.pipe([[x,y-.026,z-.223],[x,y-.085,front+.02]],.04,.045,10,rubber);
  const badgeZ = front-.023;
  k.box(0,y+.009,badgeZ+.0145,.213,.076,.026,classic ? ivory : rubber,CAT.TRIM);
  if (classic) {
    for (const s of [-1,1]) {
      bezel(k,[s*.104,y+.009,badgeZ],[[.016,-.017],[.016,.01],[.013,.014],[0,.014]],chrome,CAT.METAL,0,12);
      for (let j=0; j<6; j++) k.box(x+s*.164,y-.024+j*.012,front-.004,.09,.005,.009,0x203335);
    }
    // A small marigold in the dashboard vase.
    k.lathe(-.203,front-.026,[[.012,y-.06],[.023,y+.03],[.017,y+.039]],10,ivory,CAT.TRIM)
      .pipe([[-.203,y+.029,front-.026],[-.194,y+.11,front-.032]],.003,.002,5,0x285339);
    for (let i=0; i<7; i++) {
      const a = i*2*Math.PI/7;
      k.ball(-.194+.018*Math.cos(a),y+.11+.018*Math.sin(a),front-.035,.014,6,4,i%2 ? 0xe47d1d : 0xf0a121);
    }
    k.ball(-.194,y+.11,front-.049,.013,7,4,0x9d4c1f);
  } else {
    for (const u of [x-.164,x+.164,-.51]) {
      k.box(u,y+.004,front-.004,.097,.069,.012,jet);
      for (let i=-2; i<=2; i++) k.box(u,y+.004+.012*i,front-.012,.089,.005,.009,0x454751);
      k.box(u+.012,y+.004,front-.018,.027,.009,.012,chrome,CAT.METAL);
    }
    k.box(0,y-.061,front-.007,.2,.044,.015,jet);
    for (let i=-2;i<=2;i++) k.box(i*.039,y-.06,front-.018,.031,.018,.012,i===0 ? rose : pad);
  }
  k.box(-.336,y-.101,front-.002,.283,.006,.006,jet)
    .box(-.336,y-.078,front-.009,.074,.016,.018,classic ? chrome : rubber,CAT.TRIM);
  return {k,badgeZ};
}
