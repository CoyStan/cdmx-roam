import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, NoColorSpace, ShaderMaterial, Vector2 } from "three";
import type { Game } from "../../core/types";
import { lightBox, loupe, skirt, surface } from "./loupe-frame";

const width=.48, depth=.32;
type Frame={x:number,y:number,z:number,heading:number};

/** Both the light box and the glass sample the same emulsion. The canvas
 * starts in the top left, just as the touch coordinates and local X/Z do. */
export function createLoupe(g:Game,frame:Frame,sheet:HTMLCanvasElement) {
  const root=new Group(), viewer=new Group(), map=new CanvasTexture(sheet);
  root.name="Mesa de luz · Segunda Toma";
  root.position.set(frame.x,frame.y,frame.z);
  root.rotation.y=frame.heading;
  viewer.name="Lupa · 1.9×";

  // Keep encoded values through sampling. Inverting a texture already
  // decoded to linear would turn 50% grey into a near-white highlight.
  map.colorSpace=NoColorSpace;
  map.flipY=false;
  const centre=new Vector2(),lift={value:0};
  const material=new ShaderMaterial({
    side:DoubleSide,toneMapped:false,
    uniforms:{negative:{value:map},sizeM:{value:new Vector2(width,depth)},centre:{value:centre},lift},
    vertexShader:/* glsl */`
      attribute vec4 paint;
      varying vec4 tint;
      varying vec2 local;
      void main(){
        local=position.xz;
        tint=paint;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */`
      uniform sampler2D negative;
      uniform vec2 sizeM,centre;
      uniform float lift;
      varying vec4 tint;
      varying vec2 local;
      void main(){
        vec3 col=tint.rgb;
        if(tint.w>.5){
          bool glass=tint.w>1.5;
          vec2 p=glass ? centre+local/1.9 : local;
          vec3 encoded=texture2D(negative,vec2(.5)+p/sizeM).rgb;
          col=sRGBTransferEOTF(vec4(glass ? vec3(1.)-encoded : encoded,1.)).rgb;
          if(glass){
            // The centre is optically clear. Highlights from two sides of
            // the room glide along the outer edge of the curved glass.
            vec2 q=local/.065;
            float r=dot(q,q);
            vec2 light=normalize(vec2(-.65,-.8)+centre*1.8+vec2(.09,-.12)*lift);
            float side=dot(q,light);
            float gleam=smoothstep(.62,.91,side)*(1.-smoothstep(.006,.044,abs(r-.86)));
            float edge=smoothstep(.72,.998,r);
            col=mix(col,vec3(.07,.24,.29),.48*edge);
            col+=vec3(.8,.94,1.)*(.53*gleam+.4*edge*smoothstep(.79,.99,-side));
          }else{
            vec2 offset=local-centre;
            float dist=length(offset-vec2(.005,.008)*(1.+lift));
            float shade=1.-smoothstep(.062,.096+.021*lift,dist);
            float foot=1.-smoothstep(.001,.006,abs(length(offset)-.074));
            col*=1.-(.35-.17*lift)*shade-.19*(1.-lift)*foot;
          }
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const acrylic=new MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    side:DoubleSide,toneMapped:false});
  acrylic.forceSinglePass=true;
  const box=new Mesh(lightBox(),material),barrel=new Mesh(loupe(),material),feet=new Mesh(skirt(),acrylic);
  viewer.add(barrel,feet);
  root.add(box,viewer);
  g.scene.add(root);
  // Direct manipulation never lags behind the player's pick. The host
  // controls the confirmation lift, including its reduced-motion timing.
  function update(_dt:number,u:number,v:number,raise:number) {
    centre.set((u-.5)*width,(v-.5)*depth);
    lift.value=Math.max(0,Math.min(1,raise));
    viewer.position.set(centre.x,surface+.032*lift.value,centre.y);
  }
  update(0,.5,.5,0);
  return {root,update,dispose(){
    root.removeFromParent();
    box.geometry.dispose();
    barrel.geometry.dispose();
    feet.geometry.dispose();
    map.dispose();
    material.dispose();
    acrylic.dispose();
  }};
}
