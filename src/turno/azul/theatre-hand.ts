import { CAT } from "../../world/furniture-models";
import { letter, marks } from "./theatre-air";
import { Rig, blue, brass, cherry, cream, cyan, gold, ink, jade, mix, red, smooth } from "./theatre-rig";

// The fingers curl toward the palm around the pin through the knuckles.
// Align the tip of each glove to the brass marks in the two sliding tracks.
function glove(k:Rig,colour:number) {
  const wrist=k.hinge(), fingers=k.hinge(wrist), thumb=k.hinge(wrist);
  k.mount(wrist,()=>{
    k.cut(0xe9b16b,0,[[-.172,-.052],[-.175,.032],[-.118,.053],[-.057,.048],
      [-.047,-.047],[-.105,-.063]]);
    k.cut(cream,.006,[[-.175,-.037],[-.17,.038],[-.12,.054],[-.055,.048],
      [-.047,-.038],[-.113,-.048]]);
    k.box(-.176,-.006,.008,.055,.145,.038,colour)
      .box(-.202,-.006,.01,.011,.152,.047,brass,CAT.GOLD)
      .box(-.148,-.006,.01,.011,.154,.047,gold,CAT.GOLD)
      .disc(-.176,-.031,.031,.012,8,cream,0)
      .disc(-.134,.012,.019,.009,8,brass,CAT.METAL);
    k.pipe([[-.114,-.025,.018],[-.091,-.004,.018],[-.083,.025,.018]],.002,.002,4,0xd28b4b);
  });
  fingers.position.set(-.066,.008,.001);
  k.mount(fingers,()=>{
    for(let i=0;i<4;i++) {
      const x=[.082,.095,.084,.059][i],y=.032-.024*i;
      k.box(x/2,y,0,x,.022,.017,i===3?0xffd492:cream)
        .disc(x,y,.009,.011,8,cream,0);
      k.pipe([[x-.024,y-.006,.011],[x-.028,y+.006,.011]],.0015,.0015,4,0xcb9462);
    }
  });
  thumb.position.set(-.117,.021,.026);
  k.mount(thumb,()=>{
    k.cut(cream,.003,[[-.016,-.017],[.004,.043],[.061,.07],[.089,.055],[.066,.031],[.034,.024],[.019,-.013]]);
    k.disc(.08,.052,.003,.012,8,cream,0);
    k.cut(0xf6b77e,.006,[[.073,.049],[.086,.057],[.08,.065],[.063,.061]]);
  });
  return (x:number,y:number,z:number,d:number,open:number,tilt=0,size=1)=>{
    wrist.position.set(x,y,z); wrist.rotation.z=tilt;
    wrist.scale.set(d*size,size,size); fingers.rotation.y=-.95*(1-open);
    thumb.rotation.z=-.92*(1-open);
  };
}

function concertina(k:Rig,col:number) {
  const sleeve=k.hinge();
  k.mount(sleeve,()=>{
    k.box(.5,0,0,1,.108,.025,col);
    for(let i=0;i<8;i++) {
      const x=i/8;
      k.box(x+.028,0,.016,.054,.125,.022,i%2?col:ink);
      k.box(x+.061,0,.028,.009,.116,.01,i%2?gold:cream);
    }
  });
  return (from:number,to:number,y:number)=>{
    sleeve.position.set(from,y,-.028);
    sleeve.scale.x=to-from;
  };
}

function trick(k:Rig) {
  const cuff=k.hinge();
  k.mount(cuff,()=>{
    k.box(0,0,0,.286,.217,.048,cherry)
      .box(0,0,.025,.259,.206,.016,ink)
      .box(0,0,-.024,.259,.206,.009,cream);
    k.print("cuff",0,0,.035,.254,.203);
    k.print("side",0,0,-.032,.211,.2);
    for(const side of [-1,1]){
      k.box(side*.144,0,0,.036,.248,.084,blue)
        .box(side*.154,0,0,.012,.25,.086,gold,CAT.GOLD)
        .box(side*.129,0,0,.01,.237,.089,brass,CAT.GOLD);
      for(let j=-2;j<=2;j++) k.disc(side*.143,j*.043,.044,.006,6,cream,0);
    }
    k.box(0,-.125,0,.044,.065,.033,brass,CAT.METAL)
     .ball(0,-.173,0,.031,9,5,red)
     .disc(0,-.173,.03,.014,8,gold,CAT.GOLD);
  });
  return cuff;
}

export function handShow(k:Rig) {
  const left=glove(k,red),right=glove(k,jade),window=glove(k,blue);
  const a=concertina(k,cherry),b=concertina(k,0x11686e);
  const cuff=trick(k),mail=letter(k);
  const [first,pass,turn,drop]=marks;
  for(const d of [-1,1]) k.box(0,1.002+d*.019,.092,1.541,.008,.01,brass,CAT.METAL);
  for(const [i,x] of marks.entries()){
    k.disc(x,1.002,.103,.041,12,ink,0);
    k.spark(x,1.002,.106,.028,i%2?cyan:gold);
  }
  return (t:number,still:boolean,x:number,beat:number,age:number,finale:number)=>{
    const stage=smooth(still?1:age/.42), hide=smooth(finale*2.4);
    const wiggle=still?0:Math.sin(t*2.4)*.008;
    const x1=beat===0?first:beat===1?mix(first,pass-.023,stage):mix(pass-.023,first-.097,beat===2?stage:1);
    const x2=beat===0?turn:beat===1?mix(turn,pass+.049,stage):beat===2?mix(pass+.049,turn,stage):
      beat===3?mix(turn,drop-.013,stage):mix(drop-.013,turn,stage);
    const y=mix(1.343+wiggle,.798,hide);
    left(x1,y,.039,1,beat>=2?1:0,wiggle*3);
    right(x2,y,.068,-1,beat===2||beat===3?0:1,-wiggle*3);
    a(-.842,x1-.16,y); b(.842,x2+.16,y);
    const reach=beat<3?0:beat===3?stage:1;
    window(drop,1.125+.226*reach-.18*hide,.058,1,.85,Math.PI/2,1-hide);
    cuff.position.set(.69*x,1.331-(beat===0?.112*(1-stage):0)-.56*hide,.187);
    cuff.rotation.x=Math.PI*(beat<3?0:beat===3?stage:1);
    cuff.scale.setScalar(1-smooth((hide-.55)/.45));
    const at=beat===0?first:beat===1?x1:beat===2?x2:beat===3?x2:drop;
    mail.position.set(at,1.397+wiggle-(beat===4?.18*stage:0),.117);
    mail.scale.setScalar(beat===4?1-stage:1);
  };
}
