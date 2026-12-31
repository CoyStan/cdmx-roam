import { DoubleSide, Group, Mesh, ShaderMaterial, type BufferGeometry } from "three";
import { reducedMotion } from "../../core/camera/boom";
import { env } from "../../core/env";
import type { Game } from "../../core/types";
import { cuffPlate, handPlate } from "./illusion-hand";
import { birdPlate, wingPlate } from "./illusion-wing";
import type { Rig } from "./theatre-rig";

type Way="air"|"hand";

/** Registration point at the centre of the fountain letter in camera space.
 * Chelo's stick extension meets either puppet at (-.24,-.35,0) metres. */
export function createIllusion(_g:Game) {
  const root=new Group(), air=new Group(), hand=new Group();
  root.name="Chelo · La última del rollo";
  root.add(air,hand);
  air.scale.setScalar(.001);
  hand.scale.setScalar(.001);
  const material=new ShaderMaterial({
    side:DoubleSide,toneMapped:false,uniforms:{uNight:env.uNight},
    vertexShader:`
      attribute vec4 tone;
      varying vec4 vInk;
      varying vec3 vNormal;
      void main(){
        vInk=vec4(tone.rgb*tone.rgb,tone.a*255.);
        vNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float uNight;
      varying vec4 vInk;
      varying vec3 vNormal;
      void main(){
        vec3 n=normalize(vNormal);
        if(n.z<0.) n=-n;
        float shade=.58+.62*max(0.,dot(n,vec3(-.35,.56,.75)));
        vec3 col=vInk.rgb*shade*(1.-.32*uNight);
        if(vInk.w>11.5) col+=vec3(.18,.12,.04);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const geometries:BufferGeometry[]=[];
  function plate(k:Rig) {
    const geo=k.geometry();
    geometries.push(geo);
    return new Mesh(geo,material);
  }
  const right=plate(wingPlate()), left=right.clone();
  right.position.x=55; left.position.x=-55;
  left.scale.x=-1;
  air.add(plate(birdPlate()),left,right);
  const palm=plate(handPlate());
  palm.geometry.translate(96,81,0);
  palm.position.set(-96,-81,0);
  hand.add(plate(cuffPlate()),palm);
  let last=0,active:Way|undefined,open=0,dead=false;
  function update(way:Way,aligned:boolean) {
    if(dead)return;
    const now=performance.now(), goal=Number(aligned);
    const ease=active!==way||reducedMotion()?1:1-Math.exp(-.021*(now-last));
    open+=(goal-open)*ease;
    last=now;active=way;
    air.visible=way==="air";
    hand.visible=!air.visible;
    const down=1-open;
    // Swing away from the aperture when Chelo releases the brass pins.
    right.rotation.set(.12*down,.39*down,-.21*down,"ZXY");
    left.rotation.set(.12*down,-.39*down,.21*down,"ZXY");
    palm.rotation.z=-.078*down;
  }
  update("air",false);
  return {root,update,dispose(){
    if(dead)return;
    dead=true;
    root.removeFromParent(); root.clear();
    for(const geo of geometries)geo.dispose();
    material.dispose();
  }};
}
