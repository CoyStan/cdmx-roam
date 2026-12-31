import { Mesh, type Vector3 } from "three";
import type { Game } from "../../core/types";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";
import type { PortfolioHost } from "../portfolio/bridge";
import type { PrintId } from "./save";

const cream=0xffedc8, teal=0x087771, red=0xba283d, clay=0xb74e25;
const melon=0xff86af, pink=0xf52272, gold=0xffbd38, ink=0x251d39;

function mug(k:Kit) {
  k.lathe(0,0,[[.043,0],[.06,.021],[.07,.056],[.056,.119],[.063,.134],[.059,.14],
    [.052,.138],[.045,.119],[.05,.088],[0,.087]],16,clay)
    .lathe(0,0,[[.061,.022],[.071,.055],[.066,.079]],16,teal)
    .lathe(0,0,[[.066,.079],[.065,.085]],16,cream)
    .lathe(0,0,[[.064,.133],[.061,.14]],16,gold)
    .pipe([[.055,.103,0],[.088,.112,0],[.104,.096,0],[.103,.067,0],[.066,.045,0]],.009,.01,7,clay);
  for (let i=0;i<6;i++) k.disc(.014*Math.sin(i*1.047),.054+.014*Math.cos(i*1.047),.071,.008,8,cream,0);
  k.disc(0,.054,.072,.008,9,gold,0);
}

function knot(k:Kit) {
  for (const side of [-1,1]) {
    k.pipe([[0,.013,0],[side*.052,.055,.002],[side*.094,.061,.014],[side*.092,.022,.024],
      [side*.06,.004,.025],[0,.011,.018]],.013,.012,6,melon)
      .pipe([[0,.01,0],[side*.025,-.017,.007],[side*.078,-.043,.009],
        [side*.083,-.075,.01]],.011,.014,6,pink);
  }
  k.ball(0,.016,.018,.026,9,5,pink)
    .disc(0,.017,.044,.013,9,gold,CAT.METAL);
}

function charm(k:Kit) {
  const ring:[number,number,number][]=[];
  for (let j=0;j<=12;j++) ring.push([.023*Math.cos(j*Math.PI/6),.023*Math.sin(j*Math.PI/6),0]);
  k.pipe(ring,.003,.003,5,gold,CAT.METAL)
    .pipe([[0,-.021,0],[0,-.047,0]],.003,.004,5,gold,CAT.METAL)
    .ball(0,-.078,0,.05,10,6,melon,0,.78)
    .ball(0,-.126,0,.025,9,5,melon)
    .disc(0,-.128,.025,.014,8,cream,0);
  for (const s of [-1,1]) {
    k.ball(.024*s,-.071,.042,.007,7,4,ink)
      .ball(.033*s,-.09,.036,.007,6,4,pink,0,.51);
    for (const j of [-1,0,1]) k.pipe([[s*.033,-.072,0],[s*.066,-.071+j*.03,.004]],
      .009,.007,6,pink);
  }
}

function paper(k:Kit,recipe:boolean,ticket:boolean) {
  const w=recipe ? .146 : ticket ? .159 : .21,h=recipe ? .183 : ticket ? .074 : .147;
  k.box(0,h*.44,0,w,h,.003,ticket ? gold : cream);
  if (recipe) {
    k.box(0,.14,.002,.108,.013,.002,red);
    for (let row=0;row<6;row++) k.box(-.006,.115-.015*row,.002,.091+.016*Math.sin(row*2),.004,.001,teal);
    k.disc(.044,.026,.004,.017,9,melon,0);
  } else if (ticket) {
    k.box(-.015,.032,.003,.106,.048,.002,red).disc(-.017,.032,.006,.017,9,gold,0);
    for (let row=0;row<6;row++) k.box(.052,.003+.011*row,.004,.004,.006,.002,ink);
  } else {
    k.box(0,.07,.002,.189,.11,.002,0xe6bd87)
      .box(.017,.045,.005,.153,.046,.002,ink)
      .box(.04,.084,.005,.102,.036,.002,0x694339);
    for (const x of [-.06,-.027]) {
      const c=x===-.06 ? 0x583434 : cream;
      k.disc(x,.092,.009,.014,9,c,0).box(x,.051,.009,.026,.058,.002,c);
    }
  }
}

// One shared street material and at most two small meshes per visit.
// The origin is Mamá's palm. The key ring hangs below it.
export function keepsakes(g:Game,host:PortfolioHost,id:PrintId) {
  const models:Mesh[]=[];
  const material=furnitureMaterial();
  let shown:Mesh|undefined;
  function hold(gift:0|1) {
    if (shown===models[gift] && shown) return;
    if (shown) shown.visible=false;
    if (!models[gift]) {
      const k=new Kit();
      if (id==="vera" && gift===1) mug(k);
      else if (id==="lola") gift ? charm(k) : knot(k);
      else paper(k,id==="vera",gift===1);
      const mesh=new Mesh(k.geometry(),material);
      mesh.name="Mamá · "+id+" · "+gift;
      mesh.visible=false; mesh.receiveShadow=true;
      host.prepareProp?.(mesh);
      models[gift]=mesh;
      g.scene.add(mesh);
    }
    shown=models[gift];
  }
  return {
    hold,
    update(palm:Vector3,front:number,visible:boolean) {
      if (!shown) return;
      shown.visible=visible;
      shown.position.copy(palm);
      shown.rotation.set(id==="vera" && shown===models[1] ? 0 : -.19,front,-.07,"YXZ");
    },
    dispose() {
      for (const mesh of models) {
        mesh?.removeFromParent();
        mesh?.geometry.dispose();
      }
      material.dispose();
    },
  };
}
