import { CanvasTexture } from "three";
import { slide, tileAngle } from "./table-props";

// A tiny linear lookup for the still objects. Red stores contact shadows,
// green the shadow of foliage outside the window, blue fine surface grain.
// The tile and the changing light from the bounce are evaluated analytically.
export function makeTableLight() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 224;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "white"; c.fillRect(0,0,224,224);
  c.globalCompositeOperation = "multiply";
  c.setTransform(224/820,0,0,224/820,112,112);
  function shade(x:number,z:number,rx:number,rz:number,yaw:number,dark:number,leaf=false) {
    c.save(); c.translate(x,z); c.rotate(-yaw); c.scale(rx,rz);
    const g = c.createRadialGradient(0,0,.43,0,0,1);
    const tint = leaf ? "255,0,255" : "0,255,255";
    g.addColorStop(0,"rgba("+tint+","+dark+")");
    g.addColorStop(1,"rgba("+tint+",0)");
    c.fillStyle = g; c.fillRect(-1,-1,2,2);
    c.restore();
  }
  for (const [x,z,r] of [[165,-65,31],[218,-116,25],[243,-20,26],[-214,8,48]]) {
    shade(x+11,z+12,r*1.71,r*1.92,.57,.48);
    shade(x,z,r*1.48,r*1.42,.57,.82);
  }
  for (const [x,z,w,d,angle] of [
    [-86,-147,10,39,.26],[93,-150,10,39,-.24],[165,57,7,127,.2],
    [195,59,8,148,.32],[-21,-206,9,172,1.54],[-34,-233,8,132,1.66],
    [0,191,365,15,0],[-10,-328,143,70,.16],
  ]) {
    shade(x+2,z+2,w,d,angle,.73);
    shade(x+5,z+6,w+7,d+5,angle,.26);
  }
  let s = 1654;
  function r() { s=(Math.imul(s,1664525)+1013904223)>>>0; return s/4294967296; }
  for (const [x,z] of [[-210,-81],[-31,-236],[260,132],[193,-252],[-179,264],[-343,87]]) {
    shade(x,z,117,87,.57,.36,true);
    for (let i=0;i<29;i++) {
      const a = r()*6.283, n = r()*105;
      shade(x+Math.sin(a)*n,z+Math.cos(a)*n,12+16*r(),28+36*r(),a,.3+.53*r(),true);
    }
  }
  const pixels = c.getImageData(0,0,224,224);
  for (let i=2; i<pixels.data.length; i+=4) pixels.data[i] = 255*r();
  c.putImageData(pixels,0,0);
  const map = new CanvasTexture(canvas);
  map.flipY = false;
  return map;
}

export const vertexShader = /* glsl */ `
  uniform float uSlide;
  attribute vec4 aTone;
  varying vec3 vP, vN;
  varying vec4 vTone;
  void main() {
    vP = position;
    vTone = aTone;
    if (aTone.w >= 10.) {
      vTone.w -= 10.;
      vP.x += uSlide * ${slide}.;
    }
    vN = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.);
  }`;

export const fragmentShader = /* glsl */ `
  uniform sampler2D uTile, uLight;
  uniform float uSlide;
  varying vec3 vP, vN;
  varying vec4 vTone;
  float rect(vec2 p, vec2 b, float blur) {
    vec2 d = abs(p)-b;
    return 1.-smoothstep(-blur,blur,max(d.x,d.y));
  }
  void main() {
    float surface = floor(vTone.a+.5);
    vec2 p = vP.xz;
    vec2 q = mat2(${Math.cos(tileAngle)},${Math.sin(tileAngle)},${-Math.sin(tileAngle)},${Math.cos(tileAngle)}) * p;
    vec3 mask = texture2D(uLight,clamp(p/820.+.5,.002,.998)).rgb;
    float grain = texture2D(uLight,fract(p*.00275)).b-.5;
    float rough = texture2D(uLight,fract(p*.009)).b-.5;
    vec3 n = normalize(vN);
    vec3 l = normalize(vec3(-.51,1.,-.47));
    vec3 v = normalize(vec3(0.,611.,123.)-vP);
    vec3 h = normalize(v+l);
    vec3 fill = normalize(vec3(uSlide*${slide}.,104.,160.)-vP);
    float rim = clamp(dot(n,h),0.,1.);
    float bounce = max(0.,dot(n,fill));
    float window = p.x-.44*p.y;
    float crossbar = 1.-smoothstep(3.,27.,abs(p.y+.44*p.x+189.));
    float bar = 1.-smoothstep(4.,31.,abs(window-214.));
    float sun = mask.g*(1.-.81*max(crossbar,bar));
    vec3 c = vTone.rgb;
    float spec = .014;
    float ao = 1.;
    if (surface==1.) {
      // The old pine worktop is visible beyond the sheet of packing paper.
      float along = p.y+.06*p.x+1.1*sin(p.x*.016);
      float strip = fract(along/137.)*137.;
      float knots = sin(along*.56+.73*sin(.024*p.x)+.28*sin(.097*p.x));
      c *= (.91+grain*.08+rough*.08+.085*knots+.023*sin(along*1.9)) * (.61+.39*smoothstep(.5,2.5,strip));
    }
    if (surface==2.) {
      // Handloom stripes run parallel to the raised hem of the cloth.
      float a = 215.-dot(p+vec2(308.,0.),vec2(.971338,-.237703));
      float band = abs(a-45.);
      if (band<24.) c = vec3(.25,.045,.017);
      if (band<18. || abs(a-6.)<1.4 || abs(a-84.)<2.8) c = vec3(.94,.64,.31);
      if (band<12. || abs(a-13.)<2.2) c = vec3(.016,.11,.13);
      if (band<4.) c = vec3(.97,.35,.039);
      float weave = 1.-smoothstep(.65,1.7,fwidth(a));
      c *= .98+.13*grain+.16*rough+.068*weave*(sin(3.07*a)+sin(3.2*p.y-.84*p.x));
    }
    if (surface==3.) c *= .978+.07*grain+.085*rough;
    if (surface==4.) {
      vec2 pigment = clamp(q/222.+.5,.001,.999);
      vec2 uv = vec2(pigment.x,1.-pigment.y);
      vec3 fired = texture2D(uTile,uv).rgb;
      float seal = smoothstep(14.6,15.3,vP.y+grain*.8);
      c = mix(vec3(.48,.154,.064), fired,seal);
      c *= 1.+.07*grain+.038*rough;
      spec = .67;
    }
    if (surface==5. || surface==8.) spec = .36;
    if (surface==6.) {
      spec = .57;
      float band = p.x-.32*p.y;
      c += vec3(.24,.29,.42)*rect(vec2(fract(band*.041)-.5,0.),vec2(.075,1.),.076);
    }
    if (surface==7.) {
      c *= .82 + .34*n.x;
      spec = 1.68;
    }
    if (surface==9.) c *= 1.+.38*rough;
    if (vP.y < 5.4) {
      float contact = rect(q,vec2(115.),3.8);
      float drop = rect(q-vec2(8.-uSlide*6.,7.),vec2(113.),10.);
      float outer = rect(q-vec2(10.-uSlide*8.,8.),vec2(118.),15.);
      float card = rect(p-vec2(uSlide*${slide}.+5.,184.),vec2(82.,34.),10.);
      ao = mask.r*(1.-.46*contact)*(1.-.27*outer)*(1.-.62*card);
      sun *= 1.-.96*max(contact,drop);
    }
    vec3 light = vec3(.39,.48,.68)*(.64+.36*n.y) +
      vec3(.95,.786,.55)*sun*max(0.,dot(n,l)) +
      vec3(.32,.251,.172)*bounce*(.75+uSlide*p.x*.0022);
    c *= light*ao;
    c += spec*(vec3(1.,.85,.61)*pow(rim,64.)*sun +
      vec3(.61,.76,.98)*pow(max(0.,dot(n,normalize(fill+v))),54.));
    if (surface==4. && n.y>.12) {
      // The folded white card is a broad luminous rectangle in the glaze.
      // Move its image past the maker's mark, leaving a much fainter reflected
      // mullion along the rolled edge. Slight orange-peel breaks the streak.
      float d = abs(uSlide);
      vec2 reflected = q-vec2(1.+201.*uSlide,65.-65.*d);
      reflected.y += .075*reflected.x + 3.1*grain + 1.39*rough;
      float shine = rect(reflected,vec2(54.,18.),6.);
      float halo = rect(reflected,vec2(60.,24.),15.);
      float slit = rect(reflected-vec2(2.,-25.),vec2(53.,2.),2.4);
      float bevel = smoothstep(104.,112.,max(abs(q.x),abs(q.y)))*n.y;
      c += vec3(.9,.985,1.12)*(shine*3.65+halo*.53+slit*.48)*n.y;
      c += (.047+bevel*.42)*vec3(.7,.84,1.)*(.7+grain*.38+rough*.1);
    }
    gl_FragColor = vec4(max(c,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
