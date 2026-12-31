import { CAT } from "../../world/furniture-models";
import { Rig, type Point, type XY, cream, gold, brass, cherry, red, ink, blue, cyan, jade, smooth } from "./theatre-rig";

const thread=0xd3b885;
export const marks=[-.78,-.35,.24,.76].map(x=>x*.69);

export function letter(k:Rig) {
  const paper=k.hinge();
  k.mount(paper,()=>{
    k.box(0,-.037,0,.118,.075,.011,0xf29230);
    k.box(0,-.036,.006,.11,.066,.004,cream);
    k.cut(0xdd7144,.009,[[-.054,-.004],[.054,-.004],[0,-.052]]);
    k.cut(0xffd892,.01,[[-.054,-.004],[.054,-.004],[0,-.044]]);
    k.disc(0,-.043,.012,.013,10,red,0);
    k.spark(0,-.043,.014,.008,cream);
  });
  return paper;
}

function swallow(k:Rig) {
  // The two blue jaws share the little brass spring at the bird's nose.
  const body=k.hinge(), wing=k.hinge(body), far=k.hinge(body), jaw=k.hinge(body);
  k.mount(body,()=>{
    k.cut(ink,.001,[[-.146,.036],[-.09,.068],[-.042,.064],[-.012,.038],
      [-.015,.012],[-.048,-.013],[-.103,-.006],[-.141,.015],[-.208,-.049],[-.171,.02],[-.213,.063]]);
    k.cut(cream,.004,[[-.135,.023],[-.056,.04],[-.023,.009],[-.058,-.007],[-.116,.002]]);
    k.cut(red,.008,[[-.072,.031],[-.026,.05],[-.022,.011],[-.044,-.002]]);
    k.cut(blue,.01,[[-.111,.056],[-.065,.078],[-.038,.065],[-.021,.044],[-.079,.033]]);
    k.cut(cyan,.014,[[-.131,.026],[-.06,.038],[-.118,.047],[-.179,.044]]);
    k.disc(-.049,.046,.017,.013,10,cream,0).disc(-.046,.046,.018,.007,9,ink,0)
      .disc(-.044,.048,.019,.002,6,cream,0);
    k.pipe([[-.036,.025,.023],[.013,.005,.023]],.009,.005,6,cyan)
      .disc(-.027,.02,.034,.008,8,gold,CAT.GOLD);
    k.cut(cyan,.004,[[-.142,.022],[-.179,-.022],[-.155,.018]]);
  });
  jaw.position.set(-.027,.019,.02);
  k.mount(jaw,()=>k.pipe([[-.01,-.002,0],[.039,-.02,0]],.008,.005,6,blue));
  for(const [i,part] of [wing,far].entries()){
    const d=i?-1:1;
    part.position.set(-.099,.033,d*.022);
    k.mount(part,()=>{
      // Three facets splay into feathered tips when the near wing lifts.
      k.face(i?0x214881:blue,[0,0,0],[.024,.036,.012*d],[-.033,.112,.023*d],[-.029,.038,0]);
      k.face(i?blue:0x2d88e0,[0,0,0],[-.029,.038,0],[-.033,.112,.023*d],[-.061,.055,.013*d]);
      k.cut(i?0x346bb6:cyan,.019*d,[[-.041,.043],[-.062,.095],[-.063,.063],[-.084,.077],[-.066,.039],[-.024,.011]]);
      k.cut(cream,.022*d,[[.008,.035],[-.037,.091],[-.026,.063]]);
    });
  }
  // The string lengths follow the player's lift, keeping both ends taut.
  const lines=k.hinge();
  k.mount(lines,()=>{
    for(const x of [-.126,-.048]) k.box(x,.5,0,.0024,1,.0024,thread);
    k.box(-.087,1,0,.146,.012,.016,brass);
    k.box(-.087,1,.008,.126,.005,.002,cream);
  });
  return { body,wing,far,jaw,lines };
}

function laundry(k:Rig) {
  const sheet=k.hinge(), socks=[k.hinge(),k.hinge()];
  const x=marks[1];
  sheet.position.set(x,1.363,-.031);
  k.pipe([[-.721,1.387,-.042],[x-.081,1.362,-.042],[x+.16,1.367,-.042]],.003,.003,5,thread);
  k.mount(sheet,()=>{
    const at=(i:number,v:number):Point=>{
      const u=i/16;
      return [(u-.5)*(.176+.025*v),-v*(.311+.009*Math.cos(10*u)),.018*Math.sin(16*u)+v*v*.025];
    };
    for(let i=0;i<16;i++){
      let from=0;
      for(const [to,col] of [[.07,cream],[.104,cyan],[.8,cream],[.827,red],[.9,cream],[.946,blue],[1,cream]]) {
        k.face(col,at(i,from),at(i,to),at(i+1,to),at(i+1,from));from=to;
      }
    }
    // Embroidered poinsettia and four punched dots on the cotton.
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      k.cut(i%2?0xd86455:red,.04,[[0,-.15],[.029*Math.cos(a+.37),-.15+.029*Math.sin(a+.37)],
        [.058*Math.cos(a),-.15+.058*Math.sin(a)],[.029*Math.cos(a-.37),-.15+.029*Math.sin(a-.37)]]);
    }
    k.disc(0,-.15,.041,.014,10,gold,0);
    for(const d of [-1,1]) {
      k.box(d*.072,-.009,.031,.013,.037,.014,brass);
      for(const h of [-.072,-.22]) k.spark(d*.057,h,.035,.012,blue);
    }
  });
  k.pipe([[.044,1.671,-.027],[marks[2],1.65,-.027],[.78,1.714,-.027]],.004,.004,5,thread);
  for(const [i,node] of socks.entries()) {
    node.position.set(marks[2]+(i-.5)*.123,1.658,-.02);
    const col=i?red:jade;
    k.mount(node,()=>{
      const sock:XY[]=[[-.041,0],[.04,0],[.038,-.128],[.079,-.163],[.085,-.183],
        [.072,-.201],[.04,-.21],[-.029,-.175],[-.042,-.158]];
      k.cut(col,0,sock);
      k.cut(cream,.006,[[.051,-.141],[.079,-.163],[.085,-.183],[.072,-.201],[.048,-.207],[.032,-.18]]);
      k.cut(gold,.006,[[-.041,-.115],[-.041,-.158],[-.028,-.175],[.002,-.135]]);
      for(let j=0;j<2;j++) k.box(0,-.018-.021*j,.006,.082,.011,.005,cream);
      k.spark(0,-.09,.006,.025,gold);
      k.box(-.017,-.005,.012,.014,.042,.015,brass);
    });
  }
  return {sheet,socks};
}

export function airShow(k:Rig) {
  const {body,wing,far,jaw,lines}=swallow(k);
  const {sheet,socks}=laundry(k), mail=letter(k);
  const [start,, ,end]=marks;
  k.pipe([[start-.086,1.312,.043],[start+.077,1.312,.043]],.006,.006,6,brass)
    .box(start,1.107,.016,.013,.374,.013,brass)
    .box(start,.94,.017,.107,.045,.062,ink);
  return (t:number,still:boolean,x:number,lift:number,beat:number,age:number,finale:number)=>{
    const v=still?0:Math.sin(t*10);
    const gone=smooth(finale*2.2);
    const bx=x*.69,by=1.33+.31*lift;
    body.position.set(bx,by,.095);
    body.scale.setScalar(1-gone);
    body.rotation.z=still?0:.07*Math.sin(t*4)-lift*.081;
    wing.rotation.set(.47+v*.68,0,.19+v*.36);
    far.rotation.set(-.67-v*.52,0,-.61-v*.19);
    const grab=(beat>0&&beat<4)?0:.35;
    jaw.rotation.z=-grab-(still?0:Math.exp(-age*9)*.31);
    lines.position.set(bx,by+.042,.079);
    lines.scale.set(1-gone,Math.max(.04,1.713-by)*(1-gone),1-gone);
    sheet.rotation.x=still?0:-.16+.10*Math.sin(t*2.1)-(beat===2?.72*Math.exp(-age*3.4):0);
    for(let i=0;i<2;i++) socks[i].rotation.z=still?-.08:.11*Math.sin(t*2.8+.6*i)+
      (beat===3?.63*Math.sin(age*10)*Math.exp(-age*2.96):0);
    if (beat===0) mail.position.set(start,1.33,.086);
    else if (beat<4) mail.position.set(bx,by,.123);
    else mail.position.set(end,1.423-smooth(still?1:age/.4)*.083,.053);
    mail.scale.setScalar(beat===4?1-smooth(still?1:age/.52):1);
    mail.rotation.z=beat===0||beat===4||still?0:.142*Math.sin(t*5);
  };
}
