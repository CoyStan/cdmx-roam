import { Group, Mesh, type BufferGeometry, type Matrix4 } from "three";
import type { Game } from "../../core/types";
import { contactShadows } from "../../v2/scenes/shadows";
import { furnitureMaterial } from "../../world/furniture-material";
import { face, spot } from "./marks";
import { panorama, tripod, windingKey } from "./sweep-camera";
import { chalk } from "./sweep-chalk";
import { blueCamera, fieldStand, shelf, strappedCamera } from "./sweep-pickup";
import { deliveryGear } from "./sweep-helmet";

export { pickupCamera } from "./sweep-pickup";

type Beat="hello"|"pose"|"dash"|"finish"|"print";
type Gate=0|1|2|3;
const distance=11.7,behind=4.12;

/** The turntable and crank follow the actual exposure, including assists
 * and pauses. The lens looks along local -Z, towards the monument. */
export function createSweep(g:Game) {
  const origin=spot(0),lens=spot(0,-distance),pickup=spot(0,behind);
  const floor=g.collider.floor(origin.x,origin.z,.15,true);
  const base=g.collider.floor(lens.x,lens.z,.15,true)-floor;
  const rear=g.collider.floor(pickup.x,pickup.z,.15,true)-floor;
  const left=spot(-7.95,-.1);
  const curb=g.collider.floor(left.x,left.z,.15,true)-floor;
  const mat=furnitureMaterial(),root=new Group();
  root.name="Doble turno · Panorámica";
  root.position.set(origin.x,floor,origin.z);
  root.rotation.y=face;
  const parts:BufferGeometry[]=[];
  function part(geometry:BufferGeometry,x:number,y:number,z:number) {
    const mesh=new Mesh(geometry,mat);
    parts.push(geometry);
    mesh.position.set(x,y,z);
    mesh.receiveShadow=true;
    return mesh;
  }
  const legs=part(tripod(),0,base,distance);
  const box=part(panorama(),0,base+1.35,distance);
  const crank=part(windingKey(),-.098,.002,-.198);
  box.add(crank);
  const stand=part(fieldStand(),0,rear,-behind);
  const tray=part(shelf(),0,.822,.186);
  const camera=part(blueCamera(),0,.099,.743);
  camera.scale.setScalar(1.36);
  camera.rotation.y=-.3;
  stand.add(tray);tray.add(camera);
  const gear=part(deliveryGear(),-7.95,curb,.1);
  gear.rotation.y=.365;
  gear.castShadow=!g.quality.mobile && g.quality.tier!=="low";
  gear.name="Doble turno · Ahorita";
  const trail=chalk(g.quality.mobile || g.quality.tier==="low"),shadows=contactShadows();
  shadows.begin();
  shadows.put(-7.95,curb,.1,gear.rotation.y,.73,.67);
  for(let i=0;i<3;i++) {
    const yaw=i*2*Math.PI/3+.23;
    shadows.put(.47*Math.sin(yaw),base,distance+.47*Math.cos(yaw),yaw,.126,.188);
  }
  shadows.put(0,base,distance,0,1.4,1.28);
  shadows.put(-.77,base,distance+.08,0,.86,.57);
  shadows.put(0,rear,-behind,0,.84,.67);
  const count=shadows.mesh.count;
  const set=new Group();
  set.add(legs,box,stand,trail.mesh);
  root.add(set,gear,shadows.mesh);
  // Player.ts supplies the actual shirt matrix for both a stride and a
  // posed photograph. Keep this mesh in world space, independent of the
  // tripod, and fold the default camera away for the whole encounter.
  const worn=part(strappedCamera(),0,0,0);
  worn.matrixAutoUpdate=worn.visible=false;
  worn.name="Doble turno · Cámara azul";
  g.scene.add(root,worn);
  const previous=g.markChest;
  let closed=0,disposed=false,anchored=false,carrying=false;
  function dress(chest:Matrix4) {
    worn.matrix.copy(chest);
    worn.matrixWorldNeedsUpdate=anchored=true;
    worn.visible=carrying;
    return true;
  }
  g.markChest=dress;
  function update(dt:number,beat:Beat,progress:number,gate:Gate,calm:boolean) {
    if (disposed) return;
    // Both shutter views are deliverable photographs. Neither the tripod
    // behind the virtual lens nor the lending stand belongs in the print.
    set.visible=beat!=="pose" && beat!=="finish";
    shadows.mesh.count=set.visible?count:1;
    carrying=beat==="dash" ? gate>=2 : (beat==="finish" || beat==="print") && gate===3;
    worn.visible=carrying && anchored;
    if (!set.visible) return;
    const t=Math.max(0,Math.min(1,progress));
    box.rotation.y=Math.PI+(1-2*t)*Math.atan2(7,distance);
    crank.rotation.z=calm?0:t*Math.PI*6;
    const taken=beat==="print" || beat==="dash" && gate>=2;
    camera.visible=!taken;
    if (!taken) closed=0;
    else closed=calm || beat==="print"?1:Math.min(1,closed+dt*2.8);
    tray.rotation.x=1.01*closed*closed*(3-2*closed);
    trail.mesh.visible=beat!=="print";
    if (trail.mesh.visible) trail.update(dt,beat==="dash",gate,calm);
  }
  update(0,"hello",0,0,false);
  return {update,dispose() {
    if (disposed) return;
    disposed=true;
    if (g.markChest===dress) g.markChest=previous;
    root.removeFromParent();worn.removeFromParent();
    trail.dispose();
    for (const geo of parts) geo.dispose();
    mat.dispose();
    shadows.mesh.geometry.dispose();shadows.mesh.material.dispose();shadows.mesh.dispose();
  }};
}
