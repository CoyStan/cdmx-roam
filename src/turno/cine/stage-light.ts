import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, PlaneGeometry, ShaderMaterial, type Texture } from "three";
import { env } from "../../core/env";
import { lens } from "./stage-projector";

/** The image occupies 5.12 by 2.88 m on a larger piece of fabric. The
 * paper colour, thread and brass eyelets belong to the sheet, never to
 * the film or the souvenir exported from the caller's original canvas. */
export function projection(film:Texture,small:boolean) {
  const time={value:0},light={value:0},loose={value:0};
  const surface=new ShaderMaterial({
    side:DoubleSide,toneMapped:false,
    uniforms:{uReel:{value:film},uTime:time,uLight:light,uLoose:loose,uNight:env.uNight,
      uFlip:{value:film.flipY ? 0:1}},
    vertexShader:`
      varying vec2 vUv;
      varying float vFold;
      uniform float uTime, uLoose;
      void main() {
        vUv=uv;
        vec3 p=position;
        vec2 edge=4.*uv*(1.-uv);
        float corner=(1.-edge.x)*edge.y;
        float billow=sin(uv.x*8.7+2.1*uv.y+uTime*1.1);
        float pleat=sin(uv.x*41.+sin(uv.y*5.)+uTime*.27);
        float ripples=sin(uv.y*44.+uv.x*12.)*corner;
        p.z+=edge.y*edge.x*(billow*(.016+.036*uLoose)+pleat*.009)+.009*ripples;
        vFold=.015*billow*edge.y+.023*pleat*edge.y+.074*ripples;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec2 vUv;
      varying float vFold;
      uniform sampler2D uReel;
      uniform float uLight,uNight,uFlip;
      void main() {
        vec2 p=(vUv-.5)*vec2(5.44,3.2);
        vec2 margin=vec2(2.72,1.6)-abs(p);
        vec2 filmUV=.5+p/vec2(5.12,2.88);
        filmUV.y=mix(filmUV.y,1.-filmUV.y,uFlip);
        vec3 printInk=texture2D(uReel,clamp(filmUV,0.,1.)).rgb;
        float rim=min(margin.x,margin.y);
        vec3 sheet=vec3(1.,.897,.699)*mix(.79,.42,uNight);
        if (rim < .16) {
          // Two folded hems, punched through the side tapes for ties.
          float thread=margin.x<margin.y?p.y:p.x;
          if (rim<.052) sheet*=vec3(.64,.49,.36);
          if (abs(rim-.07)<.004 && fract(20.*thread)<.64) sheet*=.47;
          if (abs(rim-.134)<.011) sheet*=vec3(.46,.31,.25);
          float grommet=length(vec2(margin.x-.033,mod(p.y+.25,.5)-.25));
          if (grommet<.022) sheet=vec3(.96,.57,.21);
          if (grommet<.011) sheet=vec3(.043,.031,.018);
        } else {
          float falloff=1.-.028*dot(p,p);
          vec3 image=printInk*vec3(1.062,1.021,.953)*falloff+vec3(.008,.005,.003);
          sheet=mix(sheet,image,uLight*(gl_FrontFacing ? 1.:.30));
        }
        gl_FragColor=vec4(sheet*(1.+vFold),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new Mesh(new PlaneGeometry(5.44,3.2,small?26:42,small?16:24),surface);
  mesh.name="Ópera · Manta de proyección";
  // Draw a single face of the light volume. Its opacity falls to zero
  // along the projection axis, keeping the focus puzzle unobscured.
  const geometry=new BufferGeometry();
  geometry.setAttribute("position",new Float32BufferAttribute([
    ...lens, -2.56,1.51,.055, 2.56,1.51,.055, 2.56,4.39,.055, -2.56,4.39,.055,
  ],3));
  geometry.setIndex([0,1,2, 0,2,3, 0,3,4, 0,4,1]);
  const beam={value:0};
  const shaft=new Mesh(geometry,new ShaderMaterial({
    uniforms:{uLight:beam,uNight:env.uNight},toneMapped:false,transparent:true,
    depthWrite:false,blending:AdditiveBlending,
    vertexShader:`
      varying float vAlpha;
      varying float vRadius;
      void main() {
        vec3 axis=normalize(mat3(modelMatrix)*vec3(0.,1.572,-5.126));
        vec3 ray=cameraPosition-(modelMatrix*vec4(0.,1.378,5.126,1.)).xyz;
        float view=abs(dot(normalize(ray),axis));
        float lateral=abs(dot(ray,normalize(modelMatrix[0].xyz)));
        vAlpha=smoothstep(.38,1.70,lateral)*(1.-smoothstep(.72,.92,view));
        vRadius=1.-position.z/5.126;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float uNight,uLight;
      varying float vAlpha,vRadius;
      void main() {
        float strength=.145*vAlpha*uLight*(1.-.64*vRadius)*mix(.5,1.,uNight);
        gl_FragColor=vec4(1.,.79,.48,strength);
        #include <colorspace_fragment>
      }`,
  }));
  shaft.name="Ópera · Haz";
  shaft.renderOrder=2;
  function pose(open:number,speed:number,elapsed:number) {
    time.value=elapsed;
    loose.value=1-open;
    const lift=.018+.982*open;
    mesh.position.y=1.35+1.60*lift;
    mesh.scale.y=lift;
    mesh.visible=open>.009;
    const fade=Math.max(0,(open-.86)/.14);
    light.value=Math.min(1,fade*fade*(3.-2.*fade));
    beam.value=light.value*Math.min(1,speed*2);
    shaft.visible=beam.value>.015 && open>.995;
    return 1.35+3.20*lift;
  }
  return {mesh,shaft,pose,dispose(){
    surface.dispose(); mesh.geometry.dispose();
    geometry.dispose(); shaft.material.dispose();
    // The caller owns the film texture, including all replay frames.
  }};
}
