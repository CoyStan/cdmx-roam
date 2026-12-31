import { displayWidth } from "./stand";

// Dedicated portrait slot. Use the spare bag tint to carry the laugh
// strength without a second material or another texture lookup.
export const LAUGH = 16;
export const BEBA = 32;
// Mamá shares the smile controls and wears her own hair mesh.
export const MOM = LAUGH | 64;

// Style comes from the existing instance tints. No new random draws in the
// pedestrian simulation and no changes to its atlas, flags or clip blending.
export const wardrobeVertex = /* glsl */ `
varying vec2 vCloth;
flat varying vec3 vStyle;
vec3 dressedPosition() {
  vec3 p = position;
  float shape = fract(vTintC.w * 7.13) - .5;
  float cut = fract(vTintB.w * 3.71);
  int id = int(self0.w / ${displayWidth}. + .5);
  bool senior = id == 3 || id == 4;
  bool casual = senior || id == 1 || id == 2 || id == 6 || id == 10;
  float grey = senior ? .18+.62*cut : .42*smoothstep(.84,1.,cut);
  vStyle = vec3(shape,grey,casual ? floor(fract(vTintC.w*12.7)*4.) : 0.);
  vCloth = p.xy;
  if (aJoint.x == 13.) {
    p.x *= 1. + shape*.17;
    if (aKind == 3. && id != 8 && id != 9) {
      p.x *= 1. + .08*cut;
      p.y += cut*.009;
    }
  }
  if (vTintA.w == ${BEBA}. && aKind == 3.) {
    // Draw the heavy forelock up into the two brass pins at the temple.
    // Keep the bob full behind the ear and the crown at its original height.
    float front = smoothstep(.092,.135,p.z)*(1.-smoothstep(.060,.105,abs(p.x)));
    float pin = .91*front*max(0.,1.722+.010*sin(31.*p.x)-p.y);
    p.x -= .32*pin;
    p.y += pin;
    p.z -= .085*pin;
  }
  if (vTintA.w == ${LAUGH}. || vTintA.w == ${MOM}.) {
    float smile = vTintC.x;
    if (aKind == 0.) {
      // Model-space landmarks of the Doña mesh. Lift the corners, let
      // the jaw drop and carry the cheeks up into the lower eyelids.
      vStyle.z = step(.092,p.z);
      float face = smile*smoothstep(.095,.138,p.z);
      vec2 lip = vec2(abs(p.x),p.y-1.442);
      float cheek = 1.-smoothstep(.006,.037,length(lip-vec2(.026,.01)));
      float jaw = (1.-smoothstep(-.012,.003,lip.y))*(1.-smoothstep(.022,.055,lip.x));
      vec2 eye = lip-vec2(.029,.063);
      float lid = 1.-smoothstep(.004,.016,length(eye*vec2(.64,1.)));
      p.y += face*(.010*cheek-.009*jaw + (.0013-.32*eye.y)*lid);
      p.x *= 1.+.10*cheek*face;
      p.z += face*(.004*cheek+.0007*lid);
    } else if (aKind == 5.) p.z -= .0018*smile;
  }
  return p;
}
`;

export const wardrobeFragment = /* glsl */ `
varying vec2 vCloth;
flat varying vec3 vStyle;
vec3 wardrobe(vec3 base, int kind, float tint, float flags, float smile) {
  // Use one initialized result and one return on ANGLE's D3D path.
  // Measure the continuous coordinates before any per-pixel branches
  // or the discontinuities between adjacent embroidered flowers.
  vec3 result = base;
  vec2 footprint = fwidth(vCloth);
  bool portrait = flags == ${LAUGH}. || flags == ${MOM}.;
  if (kind == 3) {
    float grey = dot(base,vec3(.27,.63,.1));
    result = portrait ? vec3(.31,.303,.298) + grey*vec3(.72,.79,.89)
                      : mix(base,vec3(.16 + .85*grey),vStyle.y);
  } else if (kind == 0) {
    // Tere's fine silver hair cards separate over the crown. Carry the
    // roots underneath the parted strands in bind space as she laughs.
    if (flags == ${LAUGH}. && vCloth.y > 1.554) {
      float hairline = 1.571 + .009*sin(vCloth.x*34.) - .006*smoothstep(.042,.077,abs(vCloth.x));
      float strand = .024*sin(vCloth.x*277. - vCloth.y*196.);
      result = mix(base,vec3(.22+strand,.214+strand,.226+strand),smoothstep(hairline-.006,hairline,vCloth.y));
    } else if (portrait && vStyle.z > .5) {
      vec2 lip = vec2(abs(vCloth.x),vCloth.y-1.442);
      float cheek = 1.-smoothstep(.009,.034,length(lip-vec2(.042,.034)));
      result = base*vec3(1.1,1.03,1.) + vec3(.13,.017,.008)*cheek*(.34+.66*smile);
      // Keep the mouth on the moving lip vertices. Soften the edges of
      // the opening and upper teeth when the full figure fits in frame.
      float u = lip.x / (.020+.007*smile);
      float edge = clamp(footprint.y,.001,.005);
      float halfGap = (.002+.005*smile)*max(0.,1.-u*u);
      float d = max(lip.x-.026,abs(lip.y)-halfGap);
      float teeth = smoothstep(-.0005-edge,-.0005+edge,lip.y)
                   * (1.-smoothstep(.6,.86,u));
      vec3 inside = mix(vec3(.056,.008,.011),vec3(1.,.90,.76),.92*teeth);
      result = mix(result,vec3(.45,.057,.054),smile*(1.-smoothstep(.002,.002+edge,d)));
      result = mix(result,inside,smile*(1.-smoothstep(-edge,edge,d)));
    } else {
      result = base * (vec3(1.04,.99,.98) + vStyle.x*vec3(.08,.12,.20));
    }
  } else if (kind == 1 && flags == ${LAUGH}.) {
    // Seven alternating blossoms, with paired leaves and gold centres.
    float id = floor(vCloth.x/.045+.5);
    vec2 q = vec2(vCloth.x-.045*id,vCloth.y-1.179-.006*id*id);
    if (abs(id) <= 3. && abs(q.y) <= .043) {
      float aa = clamp(footprint.x+footprint.y,.001,.012)*.6;
      vec2 leaf = vec2(abs(q.x)-.009,q.y+.026);
      float vein = length(vec2(leaf.x+leaf.y,(leaf.x-leaf.y)*2.35));
      result = mix(base,vec3(.014,.16,.105),1.-smoothstep(.013-aa,.013+aa,vein));
      float r = length(q);
      float petal = .015+.005*cos(6.*atan(q.y,q.x+.00001)+id);
      vec3 wool = mix(vec3(.6,.017,.058),vec3(.011,.24,.29),mod(id,2.));
      wool = mix(wool,vec3(1.,.45,.043),1.-smoothstep(.005-aa,.005+aa,r));
      result = mix(result,wool,1.-smoothstep(petal-aa,petal+aa,r));
    }
  } else if (kind == 1 && vStyle.z > .5) {
    // Filter the narrow stripes before the mesh switches to flat swatches.
    float frequency = vStyle.z>2.5 ? 7. : 16.;
    vec2 uv = vCloth*vec2(18.,frequency);
    float coverage = 1.-smoothstep(.17,.58,footprint.y*frequency);
    vec2 line = smoothstep(vec2(.22),vec2(.42),abs(fract(uv)-.5));
    float pattern = vStyle.z < 1.5 ? max(line.x,line.y) : line.y;
    result = mix(base,base*.44+vec3(.105,.093,.081),pattern*coverage*tint);
  }
  return result;
}
`;
