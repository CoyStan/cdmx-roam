// Shared by the baked fleet and the procedural garage models. Bumper heights
// and offsets are measured on the centre line, in vehicle-local metres.
import { BufferAttribute, CanvasTexture, SRGBColorSpace, type BufferGeometry } from "three";

const mounts: Record<string, [number, number, number, number]> = {
  // front Y/Z, rear Y/Z. A zero Z omits that end.
  taxi_rosa: [.52,2.205,.855,-2.117], sedan: [.52,2.205,.855,-2.117],
  hatch: [.53,2.205,.867,-1.831], suv: [.62,2.205,1.025,-1.944],
  patrulla_ssc: [.54,2.482,.57,-2.484], berlina: [.54,2.312,.57,-2.484],
  vocho_clasico: [.4,2.033,.42,-2.037], vocho: [.4,2.033,.42,-2.037],
  deportivo: [.48,2.288,.48,-2.288], metrobus: [.77,5.91,.76,-5.897],
  remolque: [0,0,.76,-5.897], pesero: [.65,3.211,.72,-3.211],
  camioneta: [.65,3.211,.72,-3.211], moto: [0,0,.51,-.938],
  combi: [.43,2.26,.43,-2.26], trolebus: [.36,5.91,.36,-5.91],
  bomberos: [.46,4.16,.46,-4.16], ambulancia: [.44,3.036,.39,-3.036],
  vocho_eco: [.38,2.045,.55,-1.97],
};

// Reserved outside the procedural finish range (3..2562).
export const PLATE = 3000;
export function fitPlates(id: string, geo: BufferGeometry) {
  const mount = mounts[id];
  if (!mount) return geo;
  const count = mount[1] && mount[3] ? 2 : 1;
  function extend(key: string, attr: BufferAttribute, n: number) {
    const Storage = attr.array.constructor as new (length: number) => typeof attr.array;
    const out = new BufferAttribute(new Storage(attr.array.length + n * attr.itemSize), attr.itemSize, attr.normalized);
    out.array.set(attr.array);
    if (key) geo.setAttribute(key, out); else geo.setIndex(out);
    return out;
  }
  const attr = (key: string) => extend(key, geo.getAttribute(key) as BufferAttribute, count * 4);
  const pos = attr("position"), nor = attr("normal"), uv = attr("uv"), hub = attr("hub");
  const idx = extend("", geo.getIndex()!, count * 6);
  let v = pos.count - count * 4, t = idx.count - count * 6;
  const w = id === "moto" ? .11 : .202, h = id === "moto" ? .06 : .087;
  for (let i = 0; i < 4; i += 2) {
    const y = mount[i], z = mount[i + 1], sign = Math.sign(z);
    if (!sign) continue;
    const slope = i === 2 && (id === "taxi_rosa" || id === "sedan") ? .33 : 0;
    idx.array.set([v,v+1,v+2,v,v+2,v+3], t); t += 6;
    for (const [x,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      pos.setXYZ(v, x * w * sign, y + b * h, z + b * h * slope);
      nor.setXYZW(v, 0, slope, sign, 0);
      uv.setXY(v, (x + 1) / 2, (b + 1) / 2);
      hub.setXYZW(v++, 0, 0, 0, PLATE * 4);
    }
  }
  return geo;
}

export function plates(mobile = false) {
  const cols = mobile ? 8 : 16, count = cols * cols;
  const canvas = document.createElement("canvas");
  canvas.width = cols * 128; canvas.height = cols * 64;
  const ctx = canvas.getContext("2d")!, alphabet = "BCDFGHJKLMNPRSTVWXYZ";
  ctx.textAlign = "center";
  for (let i = 0; i < count; i++) {
    const x = (i % cols) * 128, y = Math.floor(i / cols) * 64;
    const letter = (n: number) => alphabet[n % alphabet.length];
    const serial = letter(i * 7) + String((i * 337 + 892) % 1000).padStart(3, "0") + "-" + letter(i * 13 + 4) + letter(i * 9 + 1);
    ctx.fillStyle = "#242833"; ctx.fillRect(x,y,128,64);
    ctx.fillStyle = "#edece6"; ctx.fillRect(x+5,y+5,118,54);
    ctx.fillStyle = i % 3 ? "#8b2542" : "#17766e"; ctx.fillRect(x+6,y+6,116,4);
    ctx.font = "bold 10px Arial"; ctx.fillText("CDMX",x+64,y+21);
    ctx.fillStyle = "#161c28"; ctx.font = "bold 32px Arial"; ctx.fillText(serial,x+64,y+51,105);
    for (const k of [16,108]) ctx.fillRect(x+k,y+14,4,4);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// Local position of the driver's head. Zero for open vehicles (modelled
// riders), trailers, and parked cars. The cabin is rendered through its glass
// in the opaque pass so the head moves with parallax, even in a side window.
const seats: Record<string, [number, number, number]> = {
  taxi_rosa: [.36,1.19,.13], sedan: [.36,1.19,.13], hatch: [.36,1.21,.13],
  suv: [.37,1.4,.13], patrulla_ssc: [.39,1.22,.15], berlina: [.39,1.22,.15],
  vocho: [.32,1.25,.1], vocho_clasico: [.32,1.25,.1], vocho_eco: [.3,1.2,.16],
  deportivo: [.37,1.11,.03], metrobus: [.57,2.28,5.02], pesero: [.48,2,1.95],
  camioneta: [.48,2,1.95], combi: [.4,1.6,1.52], trolebus: [.55,2.21,5.12],
  bomberos: [.54,2.3,3.38], ambulancia: [.45,1.82,1.47],
};
export const seat = (id: string) => seats[id];

export const SURFACES = /* glsl */ `
  varying vec3 vLocal, vBodyN;
  flat varying vec3 vLocalEye, vCorners;
  flat varying float vStyle;
  flat varying vec4 vPaint, vLamp, vSignal, vSeat;
  uniform sampler2D uPlates;
  float carPaint, carFlat;
  // Closest approach of the eye ray to an ellipsoid in cabin space.
  float silhouette(vec3 p, vec3 ray, vec3 radius) {
    p /= radius;
    vec3 r = normalize(ray / radius);
    return 1. - smoothstep(.87, 1., length(p - r * min(0., dot(p,r))));
  }
  vec3 cabin(vec3 tint) {
    vec3 p = vLocal - vSeat.xyz, ray = normalize(vLocal - vLocalEye);
    float head = silhouette(p, ray, vec3(.125,.161,.133));
    // Use the near hemisphere to shade the face. A projected hair
    // silhouette alone would also cover the face seen from the front.
    vec3 sphere = p - ray * dot(ray,p);
    vec3 faceN = normalize(sphere - ray * sqrt(max(.0001,.017-dot(sphere,sphere))));
    float hair = head * smoothstep(.39,.54,faceN.y - .54*faceN.z);
    float glasses = head * smoothstep(.34,.63,faceN.z) * (1.-smoothstep(.09,.2,abs(faceN.y-.03)));
    float coat = silhouette(p + vec3(0.,.46,.04), ray, vec3(.236,.274,.145));
    // Head restraint seen through the rear windscreen.
    float back = silhouette(p + vec3(0.,.148,.195), ray, vec3(.163,.19,.079)) * smoothstep(.2,.76,ray.z);
    float neck = silhouette(p + vec3(0.,.148,0.), ray, vec3(.079,.139,.074));
    vec3 face = vec3(.18,.09,.052) * (.7 + .42*fract(vSeat.w*.73)) * (.8 + .26*faceN.x + .4*faceN.y);
    vec3 person = mix(vec3(.014,.029,.044), face, max(head,neck));
    person = mix(person, vec3(.009,.007,.011), max(hair,glasses));
    person = mix(person,vec3(.018,.025,.035),back);
    return mix(tint, person, (.66 - .26 * max(ray.z,0.)) * max(max(head,neck),max(back,max(hair,coat))));
  }
`;

export const FINISH = /* glsl */ `
  #ifdef STREET_DETAIL
  float localGlass = 0.;
  #endif
  float surface = floor((vStyle - 3.) / 256.);
  if (vStyle >= 3.) {
    carPaint = 0.; carFlat = 1.;
    vec3 srgb = vec3(vMapUv, mod(vStyle - 3.,256.) / 255.);
    tx = sRGBTransferEOTF(vec4(srgb,1.)).rgb;
    om.gb = surface == 1. ? vec2(.23,.64) : (surface == 2. || surface == 5. ? vec2(.16,.2) : vec2(.4,.1));
  }
  float seed = fract((vSeat.w + 1.) * .618034);
  float dust = (1. - smoothstep(.27,.77,vLocal.y + .043*sin(16.*vLocal.z + 64.*seed)))
    * (.03 + .17 * seed) * (1. - smoothstep(9.,23.,length(vLocalEye)));
  tx = mix(tx, vec3(.21,.147,.092), dust * smoothstep(.04,.26,vLocal.y));
  om.g += dust;
  if (vStyle == ${PLATE}.) {
    vec2 cell = vec2(mod(vSeat.w,16.), 15.-floor(vSeat.w/16.));
    tx = texture2D(uPlates,(cell + .035 + .93*vMapUv)/16.).rgb;
    om.gb = vec2(.52,.08);
  } else if (vSeat.y != 0. && abs(vLocal.y-abs(vSeat.y)) < .4 && length(vLocalEye) < 26.) {
    float glass = surface == 2. || surface == 5. ? 1. : 0.;
    if (vStyle < 3. && abs(vBodyN.y) < .93 && carFlat < .5) {
      float grey = max(abs(tx.r-tx.g),abs(tx.b-tx.g));
      glass = (1.-smoothstep(.035,.093,grey)) * (1.-smoothstep(.26,.43,tx.g)) * (1.-smoothstep(.35,.55,om.r));
      glass *= smoothstep(-.37,-.18,vLocal.y-abs(vSeat.y)) * (1.-smoothstep(.12,.23,vLocal.y-abs(vSeat.y)));
    }
    glass *= 1.-smoothstep(14.,26.,length(vLocalEye));
    if (glass > .01) {
      vec3 windowColor = mix(tx,vec3(.072,.119,.16),.39);
      #ifdef STREET_DETAIL
      // The colour atlas has broad, baked highlights. Replace those on
      // glass with a subdued, view-dependent reflection and a dark cabin.
      localGlass = glass;
      vec3 reflection = reflect(normalize(vRay),normalize(transpose(mat3(viewMatrix))*vNormal));
      vec3 mirror = cameraPosition+vRay+reflection*12.;
      float sky = smoothstep(4.,9.,mirror.y);
      vec2 panes = abs(fract(vec2(dot(mirror.xz,vec2(.232,.973))*.37,mirror.y*.32))-.5);
      vec3 opposite = mix(vec3(.027,.041,.055),vec3(.123,.119,.106),smoothstep(.26,.31,max(panes.x,panes.y)));
      float grazing = pow(1.-abs(dot(normalize(vLocal-vLocalEye),normalize(vBodyN))),3.);
      vec3 clean = vec3(.007,.013,.019)+mix(opposite,vec3(.215,.305,.415),sky)*(.36+.79*grazing)*(1.-.87*uNight);
      windowColor = clean;
      #endif
      tx = mix(tx,vSeat.y > 0. ? cabin(windowColor) : windowColor,glass);
      om.gb = mix(om.gb,vec2(.24,.08),glass);
      #ifdef STREET_DETAIL
      // Suppress the underlying paint normal map in windscreen pixels.
      carFlat = max(carFlat,localGlass);
      #endif
    }
  }
  diffuseColor.rgb = tx * mix(.72,1.,smoothstep(.1,.75,vLocal.y));
`;

export function finishShader(mobile = false) {
  if (!mobile) return FINISH;
  return FINISH.replace(
    "vec2 cell = vec2(mod(vSeat.w,16.), 15.-floor(vSeat.w/16.));\n    tx = texture2D(uPlates,(cell + .035 + .93*vMapUv)/16.).rgb;",
    "float pid = mod(vSeat.w,64.);\n    vec2 cell = vec2(mod(pid,8.), 7.-floor(pid/8.));\n    tx = texture2D(uPlates,(cell + .035 + .93*vMapUv)/8.).rgb;",
  );
}

export const LAMPS = /* glsl */ `
  if (vStyle >= 3.) {
    totalEmissiveRadiance = vec3(0.);
    if (surface == 3.) totalEmissiveRadiance = tx * vLamp.y * 7.;
    if (surface == 4.) {
      totalEmissiveRadiance = tx * (vLamp.y * 1.1 + vLamp.z * 6.);
      // Pulse of the bicycle's red safety lamp (finish 4, #ff1239).
      if (vStyle == 1084. && distance(vMapUv,vec2(1.,18./255.)) < .001)
        totalEmissiveRadiance += tx * step(.62,fract(uTime*2.1)) * 4. * (1.-vLamp.z);
    }
    if (surface == 5.) totalEmissiveRadiance = vec3(.89,.41,.12) * vLamp.y;
    if (surface == 6.) totalEmissiveRadiance = tx * (1.1 + vLamp.y);
    if (surface == 9.) totalEmissiveRadiance = tx * (vLocal.x > 0. ? vSignal.x : vSignal.y) * blink * 5.;
    if (surface == 7. || surface == 8.) {
      float phase = fract(uTime*1.9 + (surface == 8. ? .5 : 0.));
      totalEmissiveRadiance = tx * vLamp.w * step(phase,.5) * step(.35,fract(phase*6.)) * 16.;
    }
    if (vStyle == ${PLATE}.) totalEmissiveRadiance = tx * vLamp.y * .26;
  }
`;
