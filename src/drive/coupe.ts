import { MathUtils, type BufferGeometry } from "three";

const { smoothstep } = MathUtils;

/** Mark the Deportivo shell in the shared fleet. The low bits of hub.w
 * still belong to wheel animation. Plates are fitted separately. */
export function finishCoupe(geometry: BufferGeometry) {
  const hub = geometry.getAttribute("hub");
  const pos = geometry.getAttribute("position"), normal = geometry.getAttribute("normal");
  for (let i = 0; i < hub.count; i++) {
    if (hub.getW(i) !== 0) continue;
    hub.setW(i, -4);

    // Each split copy gets exactly the same treatment, including at LOD 1.
    const x = pos.getX(i), y = pos.getY(i), depth = -pos.getZ(i);
    if (depth <= 1.04 || Math.abs(x) > .87) continue;
    let dx: number, dy: number, dz: number;
    if (Math.abs(x) < .60 + .09 * (depth - 1.04) && depth < 1.82 && y > 1.04) {
      // Preserve the continuous shallow reflection down the back window.
      const lid = smoothstep(depth + .17 * x * x, 1.55, 1.87);
      dx = (.34 - .075 * lid) * x;
      dy = 1;
      dz = -.417 + .68 * Math.max(0, 1.39 - depth) ** 2 + .205 * lid;
    } else if (depth > 1.82 && y > .235) {
      // Turn up the existing trailing edge by up to 3 cm, tapering out
      // before the lamps. The depth pass sees the same unbroken surface.
      const wrap = smoothstep(Math.abs(x), .5, .88);
      const top = smoothstep(y + .12 * x * x, 1.018, 1.065);
      const lip = smoothstep(depth + .225 * x * x, 1.89, 2.177) * (1 - smoothstep(Math.abs(x), .33, .675));
      const lift = lip * MathUtils.clamp((y + .065 * x * x - .85) / .222, 0, 1);
      if (lift > 0) pos.setY(i, y + .03 * lift);

      // Fit one broad rolled shoulder across the noisy scan. Keep a
      // narrow bevel around the bumper and tip down under the valance.
      const bevel = smoothstep(y, .57, .66) * (1 - smoothstep(y, .66, .76));
      const under = 1 - smoothstep(y, .26, .48);
      dx = x * (.42 + 1.52 * wrap - .16 * top);
      dy = .03 + .14 * smoothstep(y, .76, .97) + .28 * bevel - .59 * under + .84 * top;
      dz = -.998 + .55 * wrap + top * (.80 + .31 * lip);
    } else continue;
    const inv = 1 / Math.hypot(dx, dy, dz);
    normal.setXYZ(i, dx * inv, dy * inv, dz * inv);
  }
}

// Fleet material, lighting, glass and indicators stay in the same pass.
// Distances are in model metres. Positive p.z points toward the tail.
export const COUPE_FINISH = /* glsl */ `
  float coupeLamp = -1.;
  if (vStyle == -1. && (vLocal.z < -.92 || vLocal.y > 1.32 || (vLocal.z > 1.04 && vLocal.y > .8))) {
    vec3 p = vec3(abs(vLocal.x), vLocal.y, -vLocal.z);
    float x2 = p.x*p.x;
    float deck = smoothstep(.92,1.02,p.z) * smoothstep(.98,1.05,p.y) * (1.-smoothstep(.65,.74,p.x));
    float tail = smoothstep(1.74,1.85,p.z) * smoothstep(.18,.26,p.y);
    float roof = smoothstep(1.32,1.39,p.y) * smoothstep(-.18,-.11,p.z+.12*x2) * (1.-smoothstep(.51,.6,p.x));
    float panel = max(max(deck,tail),roof);
    float hood = smoothstep(1.05,1.09,vLocal.z)*(1.-smoothstep(1.91,1.95,vLocal.z));
    panel = max(panel,hood*smoothstep(.8,.815,p.y)*(1.-smoothstep(.093,.119,abs(vLocal.x-.307))));
    if (panel > 0.) {
      vec3 eye = vLocalEye - vLocal;
      float aa = clamp(.0016*length(eye),.005,.022);
      vec3 enamel = vec3(.008,.017,.033);
      float pane = 0.;
      vec2 finish = vec2(.414,.21);
      if (deck > 0. && p.z < 1.82) {
        // A tapered pane with bowed top and bottom edges and a rubber seal.
        vec2 edge = vec2(p.x - .535 - .153*(p.z-1.05),
                         abs(p.z-1.39+.05*x2) - .352 + .22*x2) + .055;
        float d = length(max(edge,0.)) + min(max(edge.x,edge.y),0.) - .055;
        pane = 1.-smoothstep(-aa,aa,d);
        float seal = 1.-smoothstep(.018-aa,.018+aa,d);
        vec3 view = normalize(eye);
        float sky = smoothstep(1.08,1.78,p.z-.24*x2+.24*view.y+.17*view.x*vLocal.x);
        vec3 smoke = vec3(.006,.011,.019) + vec3(.040,.062,.09)*(.16+.84*sky)*(1.-.87*uNight);
        enamel = mix(enamel*(1.-.79*seal),smoke,pane);
        finish = mix(finish,vec2(.46,.02),seal);
        finish = mix(finish,vec2(.27,.08),pane);
      }
      // Off-centre ochre and ivory coach stripes. Finish the vinyl at
      // each seal, leaving both windows, the lamps and the lip bare.
      if (p.y > .81 && (p.z < 1.02 || p.z > 1.62)) {
        float axis = vLocal.x-.283;
        float mask = p.z < -1.04 ? 1. : smoothstep(1.015,1.034,p.y+.12*x2)
          * max(1.-smoothstep(.98,1.01,p.z-.17*x2),smoothstep(1.768,1.80,p.z+.27*x2));
        mask *= 1.-smoothstep(2.073,2.091,p.z+.245*x2);
        float gold = mask*(1.-smoothstep(.067-aa,.067+aa,abs(axis)));
        float ivory = mask*(1.-smoothstep(.015-aa,.015+aa,abs(axis-.101)));
        enamel = mix(enamel,vec3(.82,.334,.011),gold);
        enamel = mix(enamel,vec3(.88,.78,.57),ivory);
        finish = mix(finish,vec2(.53,.06),gold+ivory);
      }
      if (tail > 0. && p.y > .88) {
        // Satin cap on the curved boot lip. Thin shadow line underneath.
        float lip = min(p.z+.245*x2-2.082,p.y+.12*x2-1.035);
        float cap = (1.-smoothstep(.51,.64,p.x))*smoothstep(-aa,aa,lip);
        float edge = 1.-smoothstep(.004,.012+aa,abs(lip-.012));
        enamel = mix(enamel,vec3(.004,.008,.013)+vec3(.086,.105,.134)*edge,cap);
        finish = mix(finish,vec2(.375,.47),cap);
      }
      if (tail > 0. && p.y < 1.025 && p.y > .66) {
        // Wrap two ruby light guides around each rear corner. Keep the
        // boot seam and reversing lens dark when the brakes illuminate.
        float t = clamp((p.x-.235)*1.8,0.,1.);
        float h = p.y - .791 - .084*t;
        float end = max(.247-.57*h-p.x,max(p.x-.805,(1.85-p.z)*.55));
        float rim = abs(h) - .068 - .027*t;
        float d = max(end,rim) + max(0.,.011-.5*abs(end-rim));
        float lens = 1.-smoothstep(-aa,aa,d);
        float seam = 1.-smoothstep(.003,.009+aa,abs(p.x-.477-.32*h));
        float strip = 1.-smoothstep(.010,.014+aa,abs(abs(h)-.036));
        float reverse = (1.-smoothstep(.396,.42,p.x))*(1.-smoothstep(.009,.014+aa,abs(h)));
        vec3 ruby = mix(vec3(.168,.002,.006),vec3(.57,.007,.013),strip);
        ruby = mix(ruby,vec3(.14,.15,.16),reverse);
        float bridge = (1.-smoothstep(.077,.086+aa,abs(h))) * (1.-smoothstep(.38,.47,p.x));
        enamel *= (1.-.69*bridge)*(.28+.72*smoothstep(.007,.013+aa,d));
        enamel = mix(enamel,ruby,lens*(1.-seam));
        finish = mix(finish,vec2(.28,.04),lens);
        coupeLamp = lens*(1.-seam)*(1.-reverse)*(.07+.49*strip);
        // The centre stop lamp stays dark on sidelights and shares
        // the fleet brake signal, including when driven by traffic.
        float bar = max(p.x-.183,abs(p.y+.074*x2-.947)-.014);
        float stop = 1.-smoothstep(-aa,aa,bar);
        enamel = mix(enamel,vec3(.09,.002,.003),stop);
        coupeLamp += .69*stop*step(.02,vLamp.z);
      }
      if (tail > 0. && p.y < .665) {
        // The number plate sits proud of this recess. Two brushed rims
        // follow the baked exhaust outlets, with a dark inner bore.
        float line = p.y - .418 - .117*smoothstep(.21,.48,p.x) + .053*smoothstep(.63,.81,p.x);
        float inset = (1.-smoothstep(-aa,aa,line)) * (1.-smoothstep(.71,.82,p.x));
        float trim = (1.-smoothstep(.004,.011+aa,abs(line-.013))) * (1.-smoothstep(.65,.77,p.x));
        enamel = mix(enamel,vec3(.003,.005,.008),inset);
        enamel += vec3(.055,.071,.09)*trim;
        float reflector = max(abs(p.x-.633)-.086,abs(line-.064)-.012);
        enamel = mix(enamel,vec3(.219,.004,.006),1.-smoothstep(-aa,aa,reflector));
        enamel += vec3(.64,.272,.012)*trim*(1.-smoothstep(.26,.36,p.x));
        finish = mix(finish,vec2(.63,.08),inset);
        vec2 tube = vec2(p.x-.502, (p.y-.398+.107*(p.x-.502))*1.53);
        float radius = length(tube);
        float tip = 1.-smoothstep(.103-aa,.103+aa,radius);
        float rim = smoothstep(.073-aa,.073+aa,radius);
        enamel = mix(enamel,vec3(.001)+vec3(.34,.36,.38)*rim*(.68+5.*tube.y),tip);
        finish = mix(finish,vec2(.6-.26*rim,.7*rim),tip);
      }
      tx = mix(tx,enamel,panel);
      om.gb = mix(om.gb,finish,panel);
      carFlat = mix(carFlat,1.,panel);
      #ifdef STREET_DETAIL
        localGlass = mix(localGlass,pane,panel);
      #endif
      diffuseColor.rgb = tx * mix(.72,1.,smoothstep(.1,.75,vLocal.y));
    }
  }
`;
