// bake_city.py gm (uint8 per vertex). Keep GROUND 0..12, including YARD=2,
// GRASS=3 and district-specific PLAZA=6. BUSLANE and STOPLINE are paint.
// All 15..20 are solid Ground.area polygons (usually gy=15 cm), no UVs needed.
// 255 is generated only by ground.ts and must never be baked.
export const COVER = {
  BUSLANE: 13, STOPLINE: 14, PLANTING: 15, LAWN: 16, PARKING: 17,
  SPORTS: 18, COURTYARD: 19, CANTERA: 20, LANE: 255,
} as const;
export const GROUND_VERTEX_PARS = /* glsl */ `
attribute vec4 gUv, aux; flat varying vec4 vAux; varying vec4 vUvw; varying vec3 vAt, vWn;
`;
export const GROUND_PARS = /* glsl */ `
precision highp sampler2DArray;
${Object.entries(COVER).map(([name, id]) => `const int G_${name} = ${id};`).join("\n")}
uniform sampler2DArray uAlbedo, uDetail; uniform vec4 uNear;
flat varying vec4 vAux; varying vec4 vUvw; varying vec3 vAt, vWn;
vec3 gGlow; float gRough, gMetal, gBump; vec2 gQ; vec3 gDet;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// Coverage of a line of half width w at distance d, filtered by the pixel size.
float cover(float d, float w, float fw){ return clamp((w - d) / max(fw, 1e-4) + .5, 0., 1.) * min(1., 2. * w / max(fw, 1e-4)); }
float joint(vec2 q, vec2 s, float w){ vec2 f = fwidth(q), d = .5 * s - abs(fract(q / s) - .5) * s; return max(cover(d.x, w, f.x), cover(d.y, w, f.y)); }
float box(vec2 d, vec2 h){ vec2 q = abs(d) - h; return max(q.x, q.y); }
float petals(vec2 p, float dens, float size){
  vec2 c = p / size, i = floor(c), r = h2(i), f = fract(c) - .5 - (r - .5) * .5; float a = r.x * 6.28, k = h1(i + 7.7);
  f = vec2(f.x * cos(a) + f.y * sin(a), (f.y * cos(a) - f.x * sin(a)) * 1.7); float fw = fwidth(c.x) + fwidth(c.y);
  return mix((1. - smoothstep(.2, .2 + fw + .02, length(f))) * step(k, dens), dens * .06, smoothstep(.35, 1.1, fw));
}
`;
export const GROUND_FRAGMENT = /* glsl */ `
int m = int(vAux.x + .5); vec2 p = vAt.xz, q = p; vec3 toEye = cameraPosition - vAt; float far = length(toEye);
vec4 city4 = cityAt(p), n1 = texture2D(uGrain, p * .0113), n2 = texture2D(uGrain, p * .073 + .31), n3 = texture2D(uGrain, p * .61 + .7);
float centro = step(.72, city4.a), reforma = step(city4.a, .28);
float layer = 0., sc = .3, twin = .5; gGlow = vec3(0.); gMetal = 0.; gBump = 1.;
if (m == 1) { q = vUvw.w > .5 ? vUvw.xy : p; layer = centro > .5 ? 2. : reforma > .5 ? 4. : 1.; sc = layer == 1. ? .37 : layer == 2. ? .36 : .4; twin = layer == 1. ? .5 : 0.; }
else if (m == 2 || m == G_COURTYARD || m == G_CANTERA) {
  layer = m == G_COURTYARD ? 4. : 3.; sc = m == G_CANTERA ? .29 : .43; twin = .33;
}
else if (m == G_PLANTING) { layer = 7.; sc = .72; }
else if (m == 3 || m == G_LAWN) { layer = 5.; sc = .52; twin = .45; }
else if (m == 4) { layer = 6.; sc = .8; twin = .4; }
else if (m == 6) { q = vUvw.xy; layer = reforma > .5 ? 4. : centro > .5 ? 2. : 3.; sc = centro > .5 ? .25 : .37; twin = 0.; }
else if (m == 7 || m == 8) { layer = 1.; sc = .6; if (m == 8) q = vec2(vUvw.x, vAt.y); }
vec3 alb = texture(uAlbedo, vec3(q * sc, layer)).rgb; gDet = texture(uDetail, vec3(q * sc, layer)).xyz;
#ifdef GROUND_HIGH
if (twin > 0.) alb = mix(alb, texture(uAlbedo, vec3(q.yx * sc * .29 + .37, layer)).rgb, twin * (.6 + .4 * n2.b));
#endif
gQ = q; vec3 c = alb; gRough = gDet.z;
float broad = n1.r * .6 + n1.g * .4, petalK = 1., wetK = 1.;
bool paint = m >= 9 && m <= G_STOPLINE;
bool asphalt = m == 0 || paint || m == G_LANE || m == G_PARKING;
bool stone = m == 2 || m == G_COURTYARD || m == G_CANTERA;
if (asphalt) {
  // Asphalt: grey sun bleached skin, stains, cracks.
  c *= mix(.62, 1.12, broad) * mix(.88, 1.1, n2.r) * vec3(.93, .94, .97);
  float worn = smoothstep(.52, .74, n1.b);
  float crack = smoothstep(.02, .004, abs(n2.b - .5) + .05 * abs(n3.g - .5)) * worn * (1. - smoothstep(30., 90., far));
  c *= 1. - .5 * crack; gRough = min(1., gRough + .04);
  #ifdef STREET_DETAIL
  // Sample the same aggregate through the entire junction, including the
  // gaps in a crossing. Markings, drains, patches and petals go on top.
  if (far < 55. && uScans > 0.) {
    vec3 roadNormal;
    vec2 uv = p*.32 + .04*(n2.rg-.5);
    vec3 tar = scanned(4.,uv,roadNormal);
    float k = (1.-smoothstep(31.,55.,far))*uScans;
    float value = dot(tar,vec3(.28,.6,.12));
    tar = mix(vec3(value),tar,.18)*vec3(1.32,1.42,1.53);
    c = mix(c,tar*(.79+.38*n1.g)*(1.-.42*crack),k*.78);
    gDet = mix(gDet,roadNormal,k);
    gRough = mix(gRough,roadNormal.z,k);
    gQ = mix(gQ,uv,k);
  }
  #endif
  if (m == G_PARKING) {
    // Sealed asphalt, with oil seepage and islands of faded aggregate.
    float oil = smoothstep(.58, .78, .72 * n2.a + .28 * n3.g);
    c *= vec3(.66, .69, .73) * mix(.85, 1.15, n1.b) * (1. - .42 * oil);
    gRough -= .22 * oil; gBump = .72;
  } else if (m == G_LANE) {
    float u = vUvw.x, v = vUvw.y, L = mod(vAux.z, 16.), seed = floor(vAux.z / 16.), lw = vAux.y / 50., hw = vAux.w / 10., cls = mod(vUvw.w + .5, 8.);
    float ends = min(vUvw.x, vUvw.z), fade = smoothstep(hw + 1., hw + 9., ends), busy = cls < 3.8 ? 1. : .6;
    float ln = v / lw + L * .5, id = floor(ln), cx = (fract(ln) - .5) * lw, inside = step(0., ln) * step(ln, L), edge = hw - abs(v);
    float fu = fwidth(u), fv = fwidth(v);
    float run = texture2D(uGrain, vec2(u * .009, id * .27 + seed * .13)).r, drop = texture2D(uGrain, vec2(u * .11, id * .37 + .2)).g;
    float oil = exp(-cx * cx / .16) * smoothstep(.25, .8, run * .6 + drop * .55) * inside, track = exp(-pow(abs(cx) - .84, 2.) / .06) * inside;
    c *= 1. - .42 * oil * fade * busy; c *= 1. + .11 * track * fade * busy; gRough -= (.2 * oil + .1 * track) * fade * busy; petalK = 1. - .55 * track * busy;
    // Repairs: squares cut by the water company, long trenches, sealed cracks.
    vec2 cell = vec2(floor(u / 13.), id); vec2 r = h2(cell + seed * 17.3); float pick = h1(cell * 1.7 + seed);
    if (pick > .74) {
      float b = box(vec2(fract(u / 13.) * 13. - 6.5 - (r.x - .5) * 6., cx - (r.y - .5) * .8), vec2(.7 + r.y * 2.4, .45 + r.x * .7)), t = max(fu, fv);
      float in0 = cover(b, .001, t) * inside * fade; in0 = clamp(-b / max(t, .002) + .5, 0., 1.) * inside * fade; c *= mix(1., pick > .87 ? .66 : 1.22, in0); c *= 1. - .5 * cover(abs(b), .025, t) * inside * fade;
    }
    float trench = (seed / 16. - .5) * hw * 1.3, tb = abs(v - trench - .3 * (n1.a - .5)); float on = smoothstep(.5, .52, texture2D(uGrain, vec2(u * .0021 + seed * .21, .37)).b) * step(3., mod(seed, 5.));
    c *= mix(1., .74, clamp((.42 - tb) / max(fv, .01) + .5, 0., 1.) * on * fade); c *= 1. - .35 * cover(abs(tb - .42), .02, fv) * on * fade;
    float wob = texture2D(uGrain, vec2(v * .05, floor(u / 9.) * .173)).r, tu = fract(u / 9.) * 9. - 4.5 - (wob - .5) * 2.6;
    float tar = cover(abs(tu), .022, fu) * step(.62, h1(vec2(floor(u / 9.), seed + 3.))) + cover(abs(fract(ln + .5) - .5 + (texture2D(uGrain, vec2(u * .03, seed * .3)).g - .5) * .07) * lw, .02, fv) * smoothstep(.45, .5, texture2D(uGrain, vec2(u * .006, seed * .7)).a) * .8;
    tar = min(tar, 1.) * fade * (1. - smoothstep(60., 160., far)); c = mix(c, vec3(.018), tar * .8); gRough = mix(gRough, .45, tar);
    // Gutter: dirt and shade next to the kerb.
    c *= mix(1., mix(.52, 1., smoothstep(0., .5, edge)) * mix(.9, 1., smoothstep(.3, 1.6, edge + n2.g)), fade); wetK += (1. - smoothstep(0., .7, edge)) * fade;
    // Manholes and storm drains.
    if (far < 120.) {
      float mu = floor(u / 37.); vec2 mr = h2(vec2(mu, seed * 3.1 + 1.)); float ml = floor(mr.y * L); vec2 md = vec2(u - (mu + .3 + .4 * mr.x) * 37., v - (ml + .5 - L * .5) * lw);
      if (mr.x > .35 && L > .5) {
        float d = length(md), t = max(fwidth(d), .002), collar = clamp((.52 - max(abs(md.x), abs(md.y))) / t + .5, 0., 1.) * step(.7, mr.x), lid = clamp((.335 - d) / t + .5, 0., 1.);
        c = mix(c, vec3(.2, .195, .18) * (.7 + .5 * n3.r), collar * fade); c = mix(c, vec3(.03), clamp((.37 - d) / t + .5, 0., 1.) * fade);
        vec2 g8 = abs(fract(md * 11.) - .5); float stud = smoothstep(.24, .16, max(g8.x, g8.y)) * step(d, .29) * step(.05, abs(d - .17));
        c = mix(c, vec3(.085, .08, .078) * (.75 + .9 * stud + .4 * n3.g), lid * fade); gRough = mix(gRough, .46 - .1 * stud, lid * fade); gMetal = lid * .6 * fade;
      }
      float du = floor(u / 29.), dr = h1(vec2(du, seed + sign(v) * 5.)); vec2 dd = vec2(u - (du + .5) * 29., edge - .34);
      if (dr > .45) { float b = box(dd, vec2(.46, .24)), t = max(fwidth(b), .002), in1 = clamp(-b / t + .5, 0., 1.) * fade, bar = step(.42, fract(dd.x * 15.)); c = mix(c, mix(vec3(.004), vec3(.07, .068, .065), max(bar, step(-.035, b))), in1); gRough = mix(gRough, .5, in1); }
    }
    // Topes: the speed bumps of every quiet street.
    if (vUvw.w > 7.5) {
      float s = abs(vUvw.x - vUvw.z) * .5, in2 = clamp((1.05 - s) / max(fu, .01) + .5, 0., 1.) * step(.25, edge), st = fract((v + (vUvw.x - vUvw.z) * .5) * .8), t = fwidth(v) * .8 + fu * .8;
      float bar = clamp((.25 - abs(st - .5)) / max(t, .01) + .5, 0., 1.); c = mix(c, mix(c * .8, vec3(.66, .36, .03) * (.55 + .6 * n3.r), bar * smoothstep(.2, .5, n3.g * .6 + n2.g * .5)), in2 * .92); c *= mix(1., .8 + .35 * smoothstep(1.05, .2, s), in2);
    }
  } else if (paint) {
    float v = vUvw.y, u = vUvw.x, fu = fwidth(u), k = 1.;
    vec3 ink = m == G_BUSLANE ? vec3(.43, .055, .034) : m == 11 ? vec3(.74, .37, .035) : vec3(.66, .655, .62);
    if (m == 10) k = mix(clamp((1.5 - abs(mod(u, 8.) - 1.5)) / max(fu, .01) + .5, 0., 1.), .375, smoothstep(3., 7., fu));
    else if (m == 12) k = mix(clamp((.25 - abs(fract(u) - .5)) / max(fu, .01) + .5, 0., 1.), .5, smoothstep(.5, 1.4, fu));
    else if (m == 11 && vAux.y < .5) { float a = abs(v - .5); k = mix(clamp((a - .16) / max(fwidth(v), .001) + .5, 0., 1.), .68, smoothstep(.4, 1., fwidth(v))); }
    float wear = smoothstep(.2, .52, n3.r * .55 + n2.a * .35 + n1.a * .25 + (m == 12 ? -.03 : .03)) * mix(.75, 1., n3.b);
    k *= mix(.18, .93, wear) * mix(1., .4, smoothstep(140., 420., far)) * (1. - smoothstep(480., 640., far)); 
    c = mix(c, ink * mix(.75, 1.05, n2.r), k); gRough = mix(gRough, .62, k); gBump = 1. - .5 * k;
  }
} else if (m == 1) {
  float v = q.y, on = step(.5, vUvw.w);
  if (layer == 1.) { // Concrete cast in squares.
    vec2 s = vec2(1.6, 1.55); vec2 qq = q - vec2(0., .22), id = floor(qq / s); float r = h1(id + floor(p / 60.));
    c *= mix(.8, 1.08, broad) * mix(.86, 1.12, r) * mix(.9, 1.08, n2.g); if (r > .94) c *= vec3(.7, .72, .76); if (r < .05) c *= vec3(1.12, 1.06, .96);
    float j = joint(qq, s, .009) * (1. - smoothstep(50., 120., far)); c *= 1. - .6 * j;
    float crack = smoothstep(.016, .003, abs(n2.b - .5) + .04 * abs(n3.g - .5)) * step(.62, h1(id + 9.)) * (1. - smoothstep(25., 70., far)); c *= 1. - .55 * crack;
    c *= 1. - .3 * smoothstep(.6, .8, n2.a) * smoothstep(.4, .7, n1.b); // Gum, stains, damp.
  } else if (layer == 2.) c *= mix(.78, 1.22, broad) * mix(.88, 1.14, n2.g) * vec3(1.02, 1., .98);
  else { c = mix(c, vec3(dot(c, vec3(.36, .5, .14))) * vec3(1.03, 1., .97), .42); c *= mix(.82, 1.1, broad) * mix(.92, 1.08, n2.g); float band = cover(abs(v - .75), .16, fwidth(v)); c = mix(c, vec3(.11, .108, .105) * (.8 + .5 * n3.r), band * on * .85); }
  c *= mix(1., mix(.8, 1., smoothstep(.2, .75, v)), on);
} else if (stone) {
  // World-space courses stay continuous across chunk boundaries. Stagger the
  // joints without taking derivatives of the discontinuous row offset.
  vec2 size = m == G_CANTERA ? vec2(1.6, .8) : vec2(.92, .46);
  vec2 tile = p / size, fw = fwidth(tile);
  tile.x += .5 * mod(floor(tile.y), 2.);
  vec2 edge = .5 - abs(fract(tile) - .5);
  float closeK = 1. - smoothstep(.35, 1.1, max(fw.x, fw.y));
  float grout = max(cover(edge.x, .006 / size.x, fw.x), cover(edge.y, .006 / size.y, fw.y)) * closeK;
  float rose = smoothstep(.28, .71, .73 * n1.a + .27 * n2.r);
  c *= mix(vec3(1.06, .98, .87), vec3(1.1, .76, .63), rose);
  c *= mix(.78, 1.08, broad) * (1. + .21 * (h1(floor(tile)) - .5) * closeK);
  c *= 1. - .42 * grout;
  if (m == G_CANTERA) {
    float band = joint(p, vec2(8.), .15);
    c = mix(c, vec3(.14, .102, .081) * (.82 + .38 * n3.r), band * .8);
  } else if (m == 2) {
    // Legacy yards include sheltered gardens. Tree cover encourages moss,
    // while open terraces retain broad patches of warm, weathered stone.
    float garden = smoothstep(.57, .74, .56 * n1.g + .34 * n2.a + .1 * n3.g + .22 * city4.b);
    vec3 leaves = mix(vec3(.155, .13, .062), vec3(.069, .139, .046), n2.b);
    c = mix(c, leaves * (.66 + .7 * n3.r), garden * .88);
    wetK *= 1. - garden;
  }
  gBump = .72; gRough = mix(gRough, .94, grout);
} else if (m == G_PLANTING) {
  float foliage = smoothstep(.35, .63, .55 * n2.g + .45 * n3.r);
  vec3 leaf = mix(vec3(.034, .086, .027), vec3(.135, .184, .051), n1.a);
  c = mix(c * vec3(.69, .62, .55), leaf * (.65 + .75 * n3.b), foliage);
  gBump = 1.35; gRough = .96;
} else if (m == G_SPORTS) {
  // Worn acrylic on asphalt. Optional normalized court UVs add sidelines,
  // centre line and circle without guessing a rectangle from clipped geometry.
  c = mix(vec3(.035, .18, .158), vec3(.064, .26, .21), broad) * (.86 + .24 * n3.r);
  c = mix(c, alb, .12 + .3 * smoothstep(.58, .78, n2.a));
  vec2 court = (vUvw.xy - .5) * vec2(28., 15.);
  float line = min(abs(box(court, vec2(12.8, 6.6))), max(abs(court.x), abs(court.y) - 6.6));
  line = min(line, abs(length(court) - 1.8));
  c = mix(c, vec3(.76, .73, .62), cover(line, .035, fwidth(line)) * (.62 + .32 * n3.b));
  gRough = .72; gBump = .28;
} else if (m == 3 || m == G_LAWN) {
  float lush = n1.r * .7 + n2.r * .4; vec3 dry = vec3(dot(c, vec3(.4, .5, .1))) * vec3(1.32, 1.12, .55);
  c = mix(c * vec3(1.02, 1., .95), dry, smoothstep(.42, .75, n1.b * .6 + n2.b * .45) * .62) * mix(.72, 1.18, lush);
  c = mix(c, c * vec3(.62, .92, .8), smoothstep(.56, .68, n2.a) * .7); // Clover and shade loving weeds.
  if (m == G_LAWN) {
    // Even irrigated turf with faint alternating mower passes.
    float mow = sin(dot(p, vec2(.39, 1.24))) * (1. - smoothstep(75., 185., far));
    c = mix(c, vec3(.103, .206, .057) * (.76 + .44 * n2.r), .48) * (1. + .044 * mow);
  }
  float bare = smoothstep(.66, .78, n2.g * .75 + n1.g * .3 + city4.b * .06);
  if (m == G_LAWN) bare *= .2;
  if (far < 160.) c = mix(c, texture(uAlbedo, vec3(q * .5, 7.)).rgb * .8, bare * .85); else c = mix(c, vec3(.1, .07, .045), bare * .7);
  #ifdef STREET_DETAIL
  // Darker roots and warmer tips. Reuse the ground samples so the
  // lawn, dry edges and clover still follow their local planting.
  float growth = smoothstep(.29,.71,.61*n2.b+.39*n1.g);
  vec3 turf = mix(vec3(.46,.63,.55),vec3(.96,.91,.72),growth);
  c *= mix(vec3(1.), turf*(.79+.39*n3.r), (1.-bare)*(.93-.42*uNight));
  #endif
  vec2 dp = fract(p / .55) - .5; vec2 di = floor(p / .55); float daisy = smoothstep(.05, .035, length(dp - (h2(di) - .5) * .8)) * step(.965, h1(di)) * smoothstep(.45, .6, n1.a) * (1. - smoothstep(18., 40., far)); c = mix(c, vec3(.75, .72, .55), daisy);
  petalK = .9; gBump = 1.5;
} else if (m == 4) { c *= mix(.6, 1., broad) * mix(.8, 1.12, n2.g); c = mix(c, vec3(dot(c, vec3(.33))) * vec3(1.45, .9, .72), .35 + .3 * n2.r); gBump = .7; }
else if (m == 5) {
  // Cross-wind ripples in world metres. Fade short wavelengths before they alias.
  vec2 wind = vec2(.017, .009) * uTime;
  vec2 swell = texture2D(uGrain, p * .087 + wind).rg + texture2D(uGrain, p * .13 - wind.yx).ba - 1.;
  vec2 chop = texture2D(uGrain, p * vec2(.33, .59) - wind * 1.7).rg - .5;
  float fine = 1. - smoothstep(16., 85., far);
  gDet = vec3(swell * .088 + chop * (.014 + .052 * fine), 0.);
  gRough = .078 + .036 * abs(swell.x); petalK = .13;
  c = mix(vec3(.009, .037, .036), vec3(.032, .074, .055), n2.r);
  vec3 eye = normalize(toEye), waterN = normalize(vec3(gDet.x, 1., gDet.y));
  vec3 ray = reflect(-eye, waterN);
  float fres = .045 + .955 * pow(1. - clamp(dot(eye, waterN), 0., 1.), 5.);
  #ifndef USE_ENVMAP
    gGlow = fres * mix(uHazeFar, uHazeSun, .15);
  #endif
  // The environment cube omits the sun and moon. Add their broken highlights here.
  float sunDot = clamp(dot(ray, uSunDir), 0., 1.);
  gGlow += uSunColor * (.18 * pow(sunDot, 120.) + 1.7 * pow(sunDot, 1450.)) * (.28 + fres);
  if (uNight > .02) {
    vec2 slope = ray.xz / max(.075, ray.y);
    float light = cityAt(p + 6.4 * slope).r;
    float fringe = cityAt(p + 5.6 * slope).r + cityAt(p + 7.2 * slope).r;
    float gleam = smoothstep(.035, .52, light) * light + .12 * fringe;
    gGlow += uNight * (vec3(1., .57, .22) * gleam * (.28 + 1.32 * fres)
      + vec3(.44, .63, 1.) * pow(sunDot, 680.) * (.18 + .48 * fine));
  }
} else if (m == 6) {
  if (centro > .5) { // The slab of the Zócalo: a large grid of dark stone.
    c = mix(c, vec3(dot(c, vec3(.33))), .4) * vec3(1.62, 1.5, 1.4) * mix(.82, 1.12, broad) * mix(.9, 1.08, n2.g);
    vec2 big = vec2(12.); float g1 = joint(q, big, .42); c = mix(c, c * .42, g1); c *= .9 + .2 * h1(floor(q / big) + 3.); c *= 1. - .45 * joint(q, vec2(2.), .012) * (1. - smoothstep(60., 150., far));
  } else if (reforma > .5) {
    c = mix(c, vec3(dot(c, vec3(.36, .5, .14))) * vec3(1.03, 1., .97), .42); c *= mix(.82, 1.1, broad) * mix(.9, 1.1, n2.g); float g1 = joint(q, vec2(6.), .17); c = mix(c, vec3(.12, .117, .115) * (.8 + .5 * n3.r), g1 * .8);
  } else { c *= mix(.76, 1.04, broad) * mix(.88, 1.1, n2.g); float g1 = joint(q, vec2(8.), .2); c = mix(c, c * .55, g1); }
  c *= 1. - .22 * smoothstep(.6, .8, n2.a);
} else { // Kerbs.
  float yel = smoothstep(.615, .625, texture2D(uGrain, floor(p / 9.) * .137).r) * (1. - reforma) * step(city4.b, 2.);
  c *= mix(.92, 1.2, n2.r) * mix(.9, 1.1, broad); if (centro > .5) c *= vec3(.62, .62, .63);
  float keep = smoothstep(.3, .5, n3.r * .7 + n2.g * .4); c = mix(c, vec3(.72, .4, .04) * (.7 + .5 * n3.g), yel * keep * .9);
  if (m == 8) { float y = clamp(vAt.y / .15, 0., 1.); c *= mix(.62, 1., smoothstep(0., .8, y)); c *= 1. - .5 * cover(abs(fract(vUvw.x) - .5), .012, fwidth(vUvw.x)); c = mix(c, vec3(.03), smoothstep(.45, .7, n3.b) * .5 * (1. - y)); }
  else c *= mix(.86, 1.06, n3.g);
}
// On Reforma the pink stone's filtered normals already trace the joints.
// Let grit collect there and polish the exposed faces under foot traffic.
if ((m == 1 || m == 6) && reforma > .5 && far < 32.) {
  vec2 slope = gDet.xy - .502;
  float seam = smoothstep(.0004, .009, dot(slope, slope));
  float grit = smoothstep(.4, .72, .65 * n2.a + .35 * n3.g);
  float nearK = 1. - smoothstep(8., 32., far);
  c *= 1. - nearK * (.08 * grit + seam * (.26 + .18 * grit));
  gRough -= .12 * nearK * (1. - seam) * (1. - grit);
  wetK += .5 * nearK * seam;
}
// Jacaranda petals, everywhere under the crowns.
float dens = city4.g * petalK;
#ifdef STREET_DETAIL
float coverPetals = 0.;
#endif
if (dens > .02 && m != 8) {
  float lay = petals(p, dens * .95, .085) + petals(p.yx + 3.1, dens * .8, .06) + petals(p + 9.7, dens * dens * .8, .05); float pt = .75 + .5 * n3.r;
  #ifdef STREET_DETAIL
  coverPetals = min(1.,lay);
  #endif
  c = mix(c, vec3(.30, .165, .62) * pt, min(1., lay)); c = mix(c, vec3(.27, .16, .52), dens * .05); gRough = mix(gRough, .8, min(1., lay));
}
// Shade of the crowns that do not cast a real shadow, moved with the sun.
float away = distance(vec3(p.x, 0., p.y), uNear.xyz), lowSun = max(uSunDir.y, .22); vec2 slant = uSunDir.xz / lowSun * 6.5;
float shade = cityAt(p + slant).b * smoothstep(uNear.w - 16., uNear.w - 2., away);
c *= 1. - .52 * shade * (1. - uNight * .6); c *= 1. - .14 * city4.b;
// Night: pools of light and a thin film that mirrors the lamps.
float wet = uNight * smoothstep(.35, .75, n1.g * .7 + n2.r * .35) * (asphalt ? 1. : m == 1 || m == 6 || stone || m == G_SPORTS ? .6 : 0.);
if (uNight > .01) {
  vec3 lampC = vec3(1., .62, .30); float pool = city4.r * smoothstep(90., 210., far + 40.); gGlow += c * lampC * pool * uNight * 1.5;
  if (m != 3 && m != 4 && m != 5 && m != G_LAWN && m != G_PLANTING) {
    vec3 v = -toEye / far, r = reflect(v, normalize(vec3((gDet.x - .5) * .16, 1., (gDet.y - .5) * .16))); vec2 hit = r.xz / max(r.y, .12) * 6.; float lampR = cityAt(p + hit).r, f = .04 + .96 * pow(1. - max(-v.y, 0.), 5.);
    gGlow += lampC * lampR * lampR * f * uNight * (.12 + .7 * wet) * (1. - smoothstep(120., 300., far));
  }
}
gRough = clamp(mix(gRough, gRough * .42, wet * wetK * .8), .05, 1.); c *= 1. - .25 * wet;
#ifdef STREET_WEAR
if ((m == 1 || m == 7) && far < 55.) {
  float wear = (1.-smoothstep(31.,55.,far));
  // Course direction follows the measured kerb on each approach.
  vec2 block = m==1 && vUvw.w>.5 ? q : p;
  vec2 repair = block * vec2(.78,.677);
  float lot = h1(floor(repair)+3.6);
  vec2 side = abs(fract(repair)-.5)+.093*(n3.rg-.5)+.121*(n2.rb-.5);
  float gap = max(side.x,side.y);
  float repairMask = step(.812,lot)*(1.-smoothstep(.421,.437,gap));
  float seam = (1.-smoothstep(.006,.025,abs(gap-.428)))*step(.812,lot);
  float grime = smoothstep(.47,.83,n2.r*.36+n3.g*.64);
  c *= 1. - wear*(.24*grime+.33*seam+.11*(1.-n2.b));
  c = mix(c,c*vec3(.65,.65,.61)+vec3(.018,.014,.011)*lot,wear*repairMask);
  gRough = mix(gRough,.78,repairMask*wear);
  #ifdef STREET_DETAIL
  if (wear*uScans > 0.) {
    vec2 slab = block*vec2(.79,.62);
    vec2 joint = abs(fract(slab+.003*(n3.xy-.5))-.5);
    float grout = smoothstep(.48,.499,max(joint.x,joint.y));
    float panel = h1(floor(slab));
    vec2 tex = block*.46;
    vec3 relief;
    vec3 aggregate = scanned(3.,tex+.04*(n2.rg-.5),relief);
    float grey = dot(aggregate,vec3(.28,.6,.12));
    aggregate = mix(vec3(grey),aggregate,.18);
    aggregate *= vec3(1.34,1.36,1.39)*(.84+.4*panel)*(1.-.58*grout);
    float canopy = smoothstep(.29,.63,n3.r*.25+n2.b*.35+n2.g*.4)*min(1.,city4.b*2.);
    aggregate *= (1.-.48*shade)*(1.-.39*canopy)*(.71+.42*n1.g)*(1.-.42*grime-.25*repairMask-.46*seam);
    float k = wear*uScans;
    // Bounce from the warm façades reaches the shaded pavement even
    // where the setting sun is hidden. Preserve the original flower layer.
    float sunset = smoothstep(.025,.13,uNight)*(1.-smoothstep(.19,.43,uNight));
    aggregate *= mix(vec3(1.),vec3(1.57,1.24,1.12),sunset);
    gGlow += k*sunset*aggregate*vec3(.149,.061,.021);
    // Keep local stone, inlaid bands, wet sheen and blossom coverage.
    if (m==1 && layer!=1.) {
      aggregate = c * (.62 + .8*grey);
    }
    c = mix(c,aggregate,k*.86*(1.-coverPetals)*(1.-wet*.66));
    c = mix(c,vec3(.405,.216,.84)*(.77+.49*n3.r),coverPetals*k*.61);
    gDet = mix(gDet,relief,k); gQ = mix(gQ,tex,k);
    gBump = mix(gBump,.88,k); gRough = mix(gRough,relief.z,k*(1.-wet));
  }
  #endif
}
#endif
diffuseColor.rgb = c;
`;
export const GROUND_NORMAL = /* glsl */ `
{ vec3 wn = normalize(vWn), dx = dFdx(vAt), dy = dFdy(vAt), T = vec3(1., 0., 0.), B = vec3(0., 0., 1.);
  if (m == 5) wn = normalize(vec3(gDet.x, 1., gDet.y));
  else {
    vec2 a = dFdx(gQ), b = dFdy(gQ); float det = a.x * b.y - a.y * b.x;
    if (abs(det) > 1e-9) { T = normalize((dx * b.y - dy * a.y) * sign(det)); B = normalize((dy * a.x - dx * b.x) * sign(det)); }
    vec2 k = (gDet.xy - .502) * 2. * gBump * (1. - smoothstep(60., 200., far)); wn = normalize(wn + T * k.x + B * k.y);
  }
  normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }
`;
