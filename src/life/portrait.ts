// Small motions live on the rendered surface. Never feed them back to the
// pose, foot solver, camera or locomotion. Photo mode stops writing bones.
import { copyCalves, displayWidth, standing } from "./stand";
import { DataTexture, FloatType, RGBAFormat, Vector3, Vector4, type BufferGeometry, type MeshStandardMaterial, type Object3D } from "three";
import { env } from "../core/env";

export function portrait() {
  const data = new Float32Array(displayWidth*4);
  const display = { value: new DataTexture(data, displayWidth, 1, RGBAFormat, FloatType) };
  const face = new Vector4(1.5464, .1395, .030, .881), gesture = new Vector4(), gaze = new Vector4();
  const uniforms = { uFace: { value: face }, uGesture: { value: gesture }, uGaze: { value: gaze }, uSmile: { value: 0 } };
  function bind(material: MeshStandardMaterial, bones: DataTexture) {
    const last = new Vector3();
    let relax: ReturnType<typeof standing>, settled = 1;
    let previous = -1, version = -1, effort = 0, breath = 0, moving = 0, phase = 0, low = false;
    const small = matchMedia("(pointer: coarse)").matches && Math.min(screen.width,screen.height) < 900;
    material.onBeforeRender = (_renderer, _scene, camera, geometry, object) => {
      const { woman } = geometry.userData;
      // The market stall shares this material with its own batched rows.
      if (!geometry.userData.body) {
        display.value = bones;
        return;
      }
      low = small || camera.position.distanceToSquared(object.position) > 6.5 ** 2;
      if (version === -1) {
        relax = standing(geometry.userData.body);
        // Shadow maps normally draw first. Update both passes from the
        // same source row and only once for each new simulation pose.
        object.onBeforeShadow = () => {
          select(geometry);
          update(object, woman, geometry.userData);
        };
      }
      select(geometry);
      update(object, woman, geometry.userData);
    };
    function select(geometry: BufferGeometry) {
      const { full, lite, outfits, riding } = geometry.userData;
      if (outfits) {
        const cut = low && !geometry.userData.selfPortrait ? outfits.lite : outfits.full;
        const range = riding ? cut.seated : cut.walk;
        geometry.setDrawRange(range.start, range.count);
      } else if (lite) geometry.setDrawRange(low ? full : 0, low ? lite : full);
    }
    function update(object: Object3D, woman: boolean, state: { riding?: boolean; mounting?: boolean; offering?: boolean; selfPortrait?: number }) {
      if (version === bones.version) return;
      version = bones.version;
      if (woman) face.set(1.445, .1232, .0289, .82);
      else face.set(1.5464, .1395, .030, .881);
      uniforms.uSmile.value = state.selfPortrait ?? 0;
      if (state.selfPortrait) {
        // The timer owns the pose. Keep the shutter from catching a blink
        // and leave the walker's position and settling history untouched.
        data.set(bones.image.data as Float32Array);
        copyCalves(data);
        display.value.needsUpdate = true;
        gaze.set(0,0,0,0);
        gesture.set(0,0,0,0);
        previous = env.uTime.value;
        return;
      }
      const time = env.uTime.value, elapsed = Math.max(0,time - previous), dt = Math.min(.1, elapsed);
      const distance = previous < 0 ? 0 : last.distanceTo(object.position);
      const posed = state.riding || state.mounting || state.offering;
      const speed = posed || previous < 0 || distance > 1 || dt <= 0 ? 0 : distance / dt;
      const vertical = previous < 0 || dt <= 0 ? 0 : Math.abs(last.y-object.position.y)/dt;
      previous = time;
      last.copy(object.position);
      effort += ((speed > 5.2 ? 1 : 0) - effort) * (1 - Math.exp(-dt * (speed > 5.2 ? 1.6 : .34)));
      moving += (Math.min(speed,1) - moving) * (1 - Math.exp(-dt * 8));
      breath += dt * (1.72 + 1.9 * effort);
      phase += Math.min(distance,.6) * 3.8;
      // Ease into the stand after braking. Release early on push-off,
      // before a stride or jump takes the full pose.
      data.set(bones.image.data as Float32Array);
      copyCalves(data);
      // A whole stride can pass between renders. Check both foot pitches
      // as well as root motion before applying the standing target.
      const pitch = Math.max(Math.abs(data[16 * 12 + 6]), Math.abs(data[20 * 12 + 6]));
      const rest = speed < .34 && vertical < .08 && pitch < .16 && (distance < 1 || pitch < .002);
      settled = posed ? (state.offering ? 1 : 0) : Math.min(1, Math.max(0, settled + elapsed * (rest ? 3.4 : vertical > .25 ? -12 : -7.5)));
      const stance = settled * settled * (3 - 2 * settled);
      if (!posed) relax(data, stance, .033*Math.sin(time*1.12-.62));
      display.value.needsUpdate = true;
      const idle = 1 - moving, cycle = time % 13.7;
      const blink = Math.min(Math.abs(cycle - 2.36), Math.abs(cycle - 6.84), Math.abs(cycle - 9.91));
      const turn = posed ? 0 : idle * (Math.max(0,Math.sin(time*1.13-1)) ** 5 - .72*Math.max(0,Math.sin(time*.95+2)) ** 6);
      const glance = Math.tanh(8*Math.sin(time*2.3+.52*Math.sin(time*3.6)));
      gaze.set(.00065*glance + .001*turn, .00033*Math.sin(time*2), 1-Math.min(1,blink/.098) ** 1.6, turn*.125);
      gesture.set((.0027 + effort*.0046)*Math.sin(breath), .004*idle*Math.sin(.96*time),
        moving*.006*Math.sin(phase), moving*.004*Math.sin(phase*.5));
      if (posed) gesture.set(0,0,0,0);
    }
  }
  return { uniforms, bind, display };
}

export const portraitVertex = /* glsl */ `
uniform vec4 uFace, uGesture, uGaze;
uniform float uSmile;
varying vec3 vBind;
vec3 detailPosition(float flags) {
  vec3 p = position;
  vBind = p;
  float h = p.y / uFace.w;
  if (h < .98) return p;
  if (aKind == 0.) {
    // The source rig has no finger joints. Close the fingertips around
    // each grip in the hand's bind frame, leaving the wrist unchanged.
    if (flags >= 4. && abs(p.x) > .34) {
      vec3 wrist = uFace.w < .85 ? vec3(.409,.944,.158) : vec3(.466,1.013,.192);
      wrist.x *= sign(p.x);
      vec3 down = normalize(vec3(.26*sign(p.x),-.69,.68));
      vec3 curl = normalize(vec3(.13*sign(p.x),-.66,-.72));
      float finger = max(0.,dot(p-wrist,down)-(uFace.w < .85 ? .060 : .073));
      float bend = finger*43.;
      p += down*(sin(bend)/43.-finger) + curl*(1.-cos(bend))/43.;
    }
    // Close the two lid rims together over the cornea, with most of
    // the travel in the upper lid. Ease off at the tear ducts.
    vec2 d = vec2(abs(p.x)-uFace.z,p.y-uFace.x);
    float lid = (1.-smoothstep(.010,.016,abs(d.x))) * (1.-smoothstep(.005,.012,abs(d.y)))
      * smoothstep(-.012,-.006,p.z-uFace.y) * uGaze.z;
    p.y -= (d.y+.003) * lid;
    p.z += lid*.001;
    if (uSmile > 0. && p.z > uFace.y-.045) {
      // Gentle closed-mouth smile. Keep the lip centres together, carry
      // the cheeks up and lift the brows without deforming the eye rims.
      vec2 mouth = vec2(abs(p.x)-.024, d.y+(uFace.w < .85 ? .062 : .068));
      float cheek = 1.-smoothstep(.007,.038,length(mouth*vec2(1.,.84)));
      float brow = 1.-smoothstep(.003,.015,length(vec2(d.x*.5,d.y-.021)));
      float lift = uSmile * smoothstep(-.045,-.018,p.z-uFace.y);
      p.y += lift * (.005*cheek*smoothstep(.004,.022,abs(p.x))+.002*brow);
      p.x *= 1.+.07*cheek*lift;
    }
  }
  if (aKind == 5.) p.z -= .005*uGaze.z;
  float head = smoothstep(uFace.x-.135,uFace.x-.07,p.y);
  vec2 local = p.xz-vec2(0.,.04);
  p.xz += vec2(local.y,-local.x)*uGaze.w*head;
  float chest = smoothstep(1.,1.34,h);
  p.x += uGesture.y*chest;
  p.y += uGesture.x*chest;
  p.z += uGesture.x*chest*(1.-head)*smoothstep(.015,.115,p.z);
  if (aKind == 8.) {
    float slack = smoothstep(.075,.19,-p.z);
    p.xy += slack*vec2(uGesture.w,uGesture.z);
  }
  return p;
}
`;

export const portraitFragment = /* glsl */ `
uniform vec4 uFace, uGaze;
varying vec3 vBind;
vec3 eyeColor(out float glint) {
  vec2 d = vBind.xy - vec2(sign(vBind.x)*uFace.z,uFace.x-.0009) - uGaze.xy;
  float radius = length(d);
  float edge = clamp(fwidth(radius),.00022,.0012);
  vec3 iris = mix(vec3(.105,.038,.013),vec3(.018,.008,.006),smoothstep(.004,.0058,radius));
  iris *= .1+.9*smoothstep(.0023-edge,.0023+edge,radius);
  float hl = distance(d,vec2(-.0018,.0014));
  glint = (1.-smoothstep(.00042,.00092+edge*.4,hl))*(1.-uGaze.z);
  return mix(iris,vec3(.60,.54,.45),smoothstep(.0057-edge,.0057+edge,radius))
    * (1.-.54*smoothstep(-.001,.003,d.y));
}
// The left wrist wears a narrow woven band. Work in the bind pose so
// the pattern follows the hand without another mesh or texture sample.
vec3 wrist(vec3 base) {
  vec3 origin = uFace.w < .85 ? vec3(.409,.944,.158) : vec3(.466,1.013,.192);
  vec3 d = vec3(abs(vBind.x),vBind.yz)-origin;
  float along = dot(d, vec3(.51,-.49,.706));
  float hand = smoothstep(.012,.064,along);
  base *= 1. + hand * vec3(.11,.028,.018);
  float band = abs(along+.022);
  if (vBind.x < 0. || band > .011) return base;
  vec3 thread = uFace.w < .85 ? vec3(.55,.034,.113) : vec3(.021,.15,.17);
  float braid = abs(fract(dot(d,vec3(51.,39.,-10.)))-.5);
  float stitch = 1.-smoothstep(.001,.002,abs(band-.012*braid));
  thread = mix(thread,vec3(.9,.54,.18),stitch);
  if (band > .0065) thread = vec3(.023,.018,.012);
  return mix(thread,base,smoothstep(.008,.010,band));
}
vec3 sneaker(vec3 base) {
  bool student = uFace.w < .85;
  float x = abs(vBind.x)-(student ? .162 : .189), z = vBind.z;
  float h = vBind.y+(student ? .145 : .05)*(z-.11);
  float seam = .016 + .003*smoothstep(.125,.19,z);
  vec3 canvas = student ? vec3(.80,.69,.54) : vec3(.72,.66,.55);
  vec3 trim = student ? vec3(.36,.032,.084) : vec3(.058,.105,.105);
  float band = abs(h-.049 + .19*(z-.08));
  if (abs(x)>.03 && z<.123) canvas = mix(canvas,trim,1.-smoothstep(.004,.006,band));
  if (z>.14 && !student) canvas *= .8;
  if (h < seam) canvas = h < seam-.004 ? vec3(.63,.55,.42) : trim;
  if (abs(x)<.026 && z>.063 && z<.134 && h>.034) {
    float lace = abs(fract((z + .22*x)*69.)-.5);
    canvas = mix(canvas,student ? vec3(.31,.18,.12) : vec3(.87,.78,.63),1.-smoothstep(.10,.19,lace));
  }
  return canvas*(.62 + min(.60,base.r*3.));
}

// Separate the cast's two avatar cuts from material colour. Preserve the
// atlas weave, wrinkles and normal maps but remove the student T-shirt print.
vec3 outerwear(vec3 dye, float grain) {
  float h = (vBind.y-uFace.w)*.88/uFace.w;
  float x = abs(vBind.x);
  bool front = vBind.z > .045;
  vec3 cloth = dye;
  if (front && x < .18) {
    float openEdge = .032 + .029*smoothstep(.27,.475,h) + .011*(1.-smoothstep(.01,.18,h));
    float edge = x - openEdge;
    // Undershirt, turned placket, pocket flaps and oxidised brass snaps.
    if (edge < 0.) cloth = vec3(.74,.655,.53) * (.68 + .32*smoothstep(.0,.012,-edge));
    else if (edge < .016) {
      cloth *= 1.2;
      float button = length(vec2(edge-.008, mod(h+.016,.085)-.0425));
      if (button < .005) cloth = vec3(.46,.277,.083);
    } else if (abs(x-.106)<.039 && abs(h-.308)<.05) {
      cloth *= h > .336 ? 1.34 : (h > .327 ? .47 : 1.065);
      if (length(vec2(x-.106,h-.344))<.004) cloth = vec3(.46,.277,.083);
    }
  } else if (!front) {
    float yoke = abs(h-.351-.24*x);
    cloth *= .72+.28*smoothstep(.001,.005,yoke)+.16*smoothstep(.354,.364,h-.24*x);
  }
  float aa = clamp(.64*fwidth(vBind.x - .60*h),.0007,.009);
  if (x < .165) {
    float strap = front ? vBind.x - .54*(h-.25) : vBind.x - .646*(h-.289);
    float width = abs(strap);
    if (width<.017+aa) {
      vec3 strapColor = vec3(.016,.014,.015);
      if (width>.012 && width<.014) strapColor = vec3(.106,.06,.034);
      if (!front && abs(h-.288)<.019 && (width>.011 || abs(h-.288)>.014)) strapColor = vec3(.32,.26,.17);
      cloth = mix(strapColor,cloth,smoothstep(.017-aa,.017+aa,width));
    }
  }
  return cloth*grain;
}
`;
