import {
  CanvasTexture, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector3,
} from "three";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { cupClay } from "./cup-clay";
import { serve } from "./cup-atole";

// The tiny iron spots belong to the clay, independent of the player's
// brushwork. Filter them out as the camera pulls back to the storefront.
const fired=/* glsl */`
{
  #ifdef USE_MAP
    vec2 field = vMapUv * vec2(79., 22.);
    vec3 seed = fract(floor(field).xyx * vec3(.1031,.11369,.13787));
    seed += dot(seed,seed.yzx+19.19);
    vec3 speck = fract((seed.xxy+seed.yzz)*seed.zyx);
    float pixel = max(.012,length(fwidth(field))*.4);
    float radius = .023+.127*speck.z*speck.z;
    float d = length(fract(field)-.2-.6*speck.xy);
    float iron = (1.-smoothstep(radius-pixel,radius+pixel,d))*(1.-smoothstep(.045,.28,pixel));
    diffuseColor.rgb *= 1.-iron*vec3(.46,.61,.69);
    roughnessFactor += .085*iron;
  #endif
  totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.92,.79)*(.076+.38*uNight);
  // A soft reflection of daylight through the open serving hatch. Keep
  // the broad central panel clear so even a fine signature stays legible.
  vec3 hatch=reflect(-normalize(vViewPosition),normal);
  float pane=(1.-smoothstep(.03,.16,abs(hatch.x+.82)))*
    (1.-smoothstep(.11,.39,abs(hatch.y-.17)))*smoothstep(-.08,.33,hatch.z);
  totalEmissiveRadiance += vec3(.116,.107,.086)*pane;
}
`;

/** A jarrito in metres. Local +Z faces the painter, +X is the handle.
 * The caller owns the canvas and can continue drawing on it after disposal. */
export function createCup(g:Game,art:HTMLCanvasElement,small=false) {
  const light=g.quality.mobile || g.quality.tier==="low";
  const shape=cupClay(small?20:light?48:64,small),root=new Group();
  root.name="La de Siempre · Jarrito";
  const map=new CanvasTexture(art);
  map.name="Jarrito · Pinceladas";
  map.colorSpace=SRGBColorSpace;
  map.wrapS=RepeatWrapping;
  map.anisotropy=light || small ? 2:4;
  function glaze(material:MeshStandardMaterial) {
    return dress(material,"jarrito",shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",fired);
    });
  }
  const trim=new Mesh(shape.trim,glaze(new MeshStandardMaterial({vertexColors:true,roughness:.28})));
  const paint=new Mesh(shape.paint,glaze(new MeshStandardMaterial({map,roughness:.315})));
  trim.name="Jarrito · Asa y borde";
  paint.name="Jarrito · Esmalte";
  root.add(trim,paint);
  // Top of a 24 mm peg with the cup resting at +1.08 rad around local Z.
  const handle=new Vector3(.095628,.084453,0);
  let drink:ReturnType<typeof serve>|undefined,disposed=false;
  function update(dt:number,fill=0) {
    if (disposed) return;
    if (!(fill>0)) {
      if (drink) drink.root.visible=false;
      return;
    }
    if (!drink) {
      drink=serve(small);
      root.add(drink.root);
    }
    drink.root.visible=true;
    drink.update(dt,Math.min(1,fill));
  }
  function refresh() {
    if (!disposed) map.needsUpdate=true;
  }
  function dispose() {
    if (disposed) return;
    disposed=true;
    root.removeFromParent();
    drink?.dispose();
    shape.trim.dispose();shape.paint.dispose();
    trim.material.dispose();paint.material.dispose();map.dispose();
  }
  return {root,paint,trim,handle,update,refresh,dispose};
}
