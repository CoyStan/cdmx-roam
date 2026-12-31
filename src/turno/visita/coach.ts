import { DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, Sphere, Vector3 } from "three";
import type { Game } from "../../core/types";
import { CAT } from "../../world/furniture-models";
import { coachMaterials } from "./coach-art";
import { cab } from "./coach-cab";
import { bodywork, Coach, type Point, aqua, bright, chrome, green, ink, ivory, navy, orange, rubber, sides, sun } from "./coach-model";

function cabin(k:Coach,glass:Coach) {
  for(const side of sides) {
    const x=side*1.181;
    k.box(x,1.751,-.915,.068,.077,8.34,ink,CAT.TRIM)
     .box(x,2.982,-.915,.068,.075,8.34,ink,CAT.TRIM)
     .box(side*.863,2.804,-.938,.494,.089,8.102,0xc5c7ba,CAT.TRIM)
     .box(side*.619,2.844,-.938,.037,.169,8.102,navy,CAT.TRIM)
     .box(side*.651,2.752,-.938,.048,.022,8.038,bright,CAT.WARM);
    for(let j=0;j<=6;j++) {
      const a=-5.08+j*8.33/6, b=a+8.33/6;
      k.box(x,2.368,a,.072,1.19,.062,ink,CAT.TRIM)
       .box(side*1.219,2.368,a,.01,1.19,.017,0x44515b,CAT.METAL);
      if (j===6) continue;
      glass.surface([[x,1.784,a],[x,1.784,b],[x,2.956,b],[x,2.956,a]],side,0xffffff);
      // Pleated fabric gathers into a narrow tie at the window post. Vary
      // how far each passenger has drawn it, leaving a clear sightline.
      const gather=j%2 ? b-.045:a+.045, back=j%2?-1:1;
      const fold=(i:number,row:number):Point=>{
        const width=[.34,.129,.19,.37][row]*(j===0?1.86:j===4?1.43:1);
        return [side*(1.116+(i%2 ? .023 : -.023)),[1.75,2.16,2.387,2.949][row],gather+back*width*i/8];
      };
      for(let row=0;row<3;row++) for(let i=0;i<8;i++) {
        const color=i%2 ? 0xd5b37e:0xffe8ae;
        k.surface([fold(i,row),fold(i+1,row),fold(i+1,row+1),fold(i,row+1)],side,color,CAT.TRIM);
      }
      k.box(side*1.142,2.16,gather+.11*back,.025,.045,.268,orange,CAT.TRIM);
    }
    for(let j=0;j<9;j++) {
      const z=-4.627+j*.91, a=side*.692, textile=j%3===2?green:navy;
      k.box(a,1.445,z,.65,.32,.265,ink,CAT.TRIM)
       .box(a,1.638,z,.824,.128,.489,textile,CAT.TRIM)
       .box(a,1.991,z-.217,.826,.818,.118,textile,CAT.TRIM,0,-.123)
       .box(a,2.353,z-.268,.81,.034,.128,aqua,CAT.TRIM)
       .box(a,1.817,z-.029,.049,.076,.376,ink,CAT.TRIM);
      for(const offset of [-.202,.202]) {
        k.box(a+offset,2.456,z-.277,.359,.211,.133,textile,CAT.TRIM)
         .box(a+offset,2.479,z-.282,.322,.178,.146,ivory,CAT.TRIM);
      }
      if (j===8) {
        k.box(a,1.875,z+.198,.801,.147,.072,navy,CAT.TRIM)
         .box(a,1.944,z+.198,.809,.031,.085,chrome,CAT.METAL);
        for(const h of [1.731,1.889,2.056])
          k.box(a,h,z-.164,.777,.014,.055,aqua,CAT.TRIM);
      }
    }
  }
  for(let i=0;i<6;i++) k.box(0,2.989,-4.252+i*1.432,.504,.025,.222,bright,CAT.WARM);
}

// Two pairs of inward folding leaves, a single instanced draw per material.
// The leaf sits off centre on its hinge so the weather seals nest when open.
function foldingPanel(k:Coach,glass:Coach) {
  for(const s of sides) {
    k.box(.019,1.501,s*.124,.025,2.306,.021,ink,CAT.TRIM)
     .box(.004,1.501,s*.124,.006,2.283,.008,chrome,CAT.METAL)
     .box(.029,1.489,s*.1305,.014,2.283,.010,rubber,CAT.TRIM);
  }
  k.box(.021,.49,0,.022,.286,.229,navy)
   .box(.007,.436,0,.006,.054,.239,orange)
   .box(.006,.377,0,.009,.017,.238,sun,CAT.TRIM)
   .box(.022,.651,0,.027,.057,.235,ink,CAT.TRIM)
   .box(.022,2.569,0,.027,.158,.246,ink,CAT.TRIM)
   .box(.019,1.317,0,.029,.066,.246,ink,CAT.TRIM)
   .box(.005,1.318,0,.007,.019,.24,sun,CAT.TRIM);
  for(const side of [-1,1]) {
    const x=.019+side*.004;
    glass.surface([[x,.671,-.122],[x,.671,.122],[x,2.493,.122],[x,2.493,-.122]],side,0xffffff);
  }
}

/** Forward is +Z and the unloading side is -X. The caller owns the
 * roadside transform, reservations, story timing and pedestrian physics. */
export function createCoach(g:Game) {
  const root=new Group(), shell=new Coach(), windows=new Coach();
  root.name="Camiones Lucero · 07";
  bodywork(shell);
  cabin(shell,windows);
  cab(shell,windows);
  const material=coachMaterials();
  const body=new Mesh(shell.geometry(),material.body);
  const glazing=new Mesh(windows.geometry(),material.glass);
  body.name="Lucero · Sierra y magueyes";
  glazing.name="Lucero · Panorámico";
  const frame=new Coach(), panel=new Coach();
  foldingPanel(frame,panel);
  const door=new InstancedMesh(frame.geometry(),material.body,4);
  const doorWindows=new InstancedMesh(panel.geometry(),material.glass,4);
  door.name="Lucero · Puerta plegable";
  doorWindows.name="Lucero · Cristales de acceso";
  for (const mesh of [door,doorWindows]) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.boundingSphere=new Sphere(new Vector3(-1.078,1.5,3.85),1.365);
  }
  body.castShadow=g.quality.tier!=="low";
  door.castShadow=body.castShadow&&!g.quality.mobile;
  body.receiveShadow=door.receiveShadow=true;
  root.add(body,glazing,door,doorWindows);
  const matrix=new Matrix4();
  let last=-1;
  function update(_dt:number,amount:number) {
    const open=Number.isFinite(amount)?Math.max(0,Math.min(1,amount)):0;
    if (last===open) return;
    last=open;
    const theta=1.424*open, width=.272, c=Math.cos(theta), x=-1.218+width*.5*Math.sin(theta);
    let i=0;
    for(const s of sides) for(let j=0;j<2;j++) {
      const z=3.85-s*width*(2-c*(j+.5));
      matrix.makeRotationY((j?-s:s)*theta).setPosition(x,0,z);
      door.setMatrixAt(i,matrix);
      doorWindows.setMatrixAt(i,matrix);
      i++;
    }
    door.instanceMatrix.needsUpdate=doorWindows.instanceMatrix.needsUpdate=true;
  }
  update(0,0);
  return {
    root,update,
    dispose() {
      root.removeFromParent();
      body.geometry.dispose();
      glazing.geometry.dispose();
      door.geometry.dispose();
      doorWindows.geometry.dispose();
      door.dispose(); doorWindows.dispose();
      material.dispose();
    },
  };
}
