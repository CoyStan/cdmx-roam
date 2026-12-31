// All the vehicles of the city in one batched draw: player, traffic, parked
// cars and buses share an atlas. Wheels, steering, suspension, paint and lamps
// are animated in the vertex shader from a small data texture, seven texels each.
import { BatchedMesh, BufferAttribute, BufferGeometry, Color, DataTexture, FloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NearestFilter, NoColorSpace, RGBAFormat, SRGBColorSpace, TextureLoader, Vector2, type Material, type Texture } from "three";
import { dress, env, detailedStreets } from "../core/env";
import { reducedMotion } from "../core/camera/boom";
import { params } from "../core/config";
import { readPack } from "../core/pack";
import { asset } from "../core/asset";
import type { createPatrol } from "./patrol";
import type { Game } from "../core/types";
import { specOf, type Spec } from "./catalog";
import { fitPlates, finishShader, PLATE, plates, seat, SURFACES, LAMPS } from "../v2/vehicles/cdmx_traffic_variants";
import { finishCoupe, COUPE_FINISH } from "./coupe";
import { QUAD, Quads } from "./quads";
import { MOTO } from "../life/moto";
import { createRearView } from "./rearview";

type P3 = [number, number, number];
type Meta = { lods: [number, number, number, number][]; lo: P3; hi: P3; hubs: [number, number, number, number][]; anchors?: { headlights: [P3, P3]; taillights: [P3, P3]; exhaust: P3; lightbar?: { left_red: P3; right_blue: P3 }; taxi_sign?: P3 } };
export type Kind = {
  id: string; geometry: number[]; length: number; width: number; height: number;
  front: number; rear: number; // Axles, z.
  nose: number; tail: number; // Body ends, z.
  radius: number; head: [P3, P3]; stop: [P3, P3]; exhaust: P3; bar: boolean; sign: P3 | null; spec: Spec;
  discs: { z: number; r: number }[];
};
export type CarState = "ai" | "parked" | "player";
export class Car {
  x = 0; y = 0; z = 0; heading = 0; pitch = 0; roll = 0; heave = 0; spin = 0; steer = 0;
  speed = 0; lights = 0; brake = 0; flash = 0;
  left = 0; right = 0; // 1 follows the flasher. 2 is an individually timed pulse.
  // Render state only. Steering, route choice and collisions remain in the simulation.
  blend = false; wheelAngle = 0; lastSpin = 0; turnTimer = 0; indicator = 0; turnHeld = 0;
  own = false; // The player left it here.
  stored = false; // Keep the slot while a race borrows its stretch of road.
  beams = true; near = 1e9; lod = -1; dirty = true; dusk = 0.12 + Math.random() * 0.25; tag = "";
  vx = 0; vz = 0; spinRate = 0; // Knocked by a crash.
  ai: unknown = null; trailer: Car | null = null; ghost = false; // A trailer is not a car by itself.
  constructor(public kind: Kind, readonly slot: number, public state: CarState, public paint: Color, public gloss: number) {}
  /** Distance from a point to the box of the body. */
  reach(x: number, z: number) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading), dx = x - this.x, dz = z - this.z, f = dx * s + dz * c, r = -dx * c + dz * s, k = this.kind;
    return Math.hypot(Math.max(0, Math.abs(r) - k.width / 2), Math.max(0, f - k.nose, k.tail - f));
  }
}
export interface Fleet {
  kinds: Record<string, Kind>; cars: Set<Car>; quads: Quads;
  /** Cars that nobody drives keep rolling when hit. */
  add(kind: string, state: CarState, paint?: PaintTone): Car | null;
  remove(car: Car): void;
  /** Writes matrices, levels of detail, lamps and marks. Once per frame, after everybody moved. */
  commit(dt: number): void;
  night(): number;
  /** A scripted driver moves after traffic, before contacts and rendering. */
  pilot?: (dt: number) => void;
  patrol?: ReturnType<typeof createPatrol>;
  /** Camera cuts can hide an occluder without stopping traffic or deleting contacts. */
  omitFromShot?: (car: Car) => boolean;
  rearView?: ReturnType<typeof createRearView>;
  traffic: { clear(x: number, z: number, r: number, except?: Car): void } | null;
}
/** hex, gloss: 0 solid, 1 metallic. */
export type PaintTone = [string, number];
const TONES: [string, number, number][] = [["#dedcd4", .15, 20], ["#aaafb2", .82, 18], ["#525b62", .78, 14], ["#181b21", .45, 12], ["#315561", .63, 6], ["#91352f", .52, 4], ["#67634f", .74, 3], ["#7d0f16", 0.4, 7], ["#15305c", 0.7, 7], ["#b3b0a5", 1, 5], ["#3a2f2a", 0.8, 2], ["#24443b", 0.7, 2], ["#b0451b", 0.5, 1]];
const VOCHOS: [string, number, number][] = [["#d9d3bf", 0, 4], ["#8fb8c4", 0, 4], ["#b02a1e", 0, 3], ["#d8a21c", 0, 3], ["#2f6b4a", 0, 2], ["#1f4a7d", 0, 2]];
export function pickTone(seed: number, vocho = false): PaintTone {
  const list = vocho ? VOCHOS : TONES; let t = seed * list.reduce((a, v) => a + v[2], 0);
  for (const [c, m, w] of list) if ((t -= w) <= 0) return [c, m];
  return [list[0][0], list[0][1]];
}

const VERTEX = /* glsl */ `
  attribute vec4 hub; uniform highp sampler2D uCar;
  varying vec3 vLocal, vBodyN; flat varying float vStyle; flat varying vec4 vPaint, vLamp, vSignal;
  flat varying vec4 vSeat; flat varying vec3 vLocalEye, vCorners;
  vec4 carD, carH, contacts; float carWheel;
  void carRead(mat4 carMatrix){
    int i = int(getIndirectIndex(gl_DrawID)); int cap = textureSize(uCar, 0).y * 32;
    ivec2 at = ivec2((i % 32) * 7, (i % cap) / 32);
    carD = texelFetch(uCar, at, 0); carH = texelFetch(uCar, at + ivec2(1, 0), 0); vPaint = texelFetch(uCar, at + ivec2(2, 0), 0); vSignal = texelFetch(uCar, at + ivec2(3, 0), 0);
    contacts = texelFetch(uCar, at + ivec2(4, 0), 0);
    vSeat = texelFetch(uCar, at + ivec2(5, 0), 0);
    vLocalEye = transpose(mat3(carMatrix)) * (cameraPosition - carMatrix[3].xyz);
    vec4 detail = texelFetch(uCar, at + ivec2(6, 0), 0);
    vCorners = detail.yzw;
    float fade = detail.x;
    vLamp = carH; vLamp.x = i < cap ? fade : -fade; vStyle = floor(hub.w / 4.); carWheel = hub.w - vStyle * 4.;
  }
  // An open seat has no cabin. Its unused Z coordinate encodes road speed.
  bool scooter(){ return vSeat.z <= -2.; }
  vec2 steerBar(vec2 p){
    float a = clamp(carD.y * ${MOTO.steeringRatio}, -${MOTO.handleLimit}, ${MOTO.handleLimit});
    float s = sin(a), c = cos(a);
    return vec2(c*p.x+s*p.y, -s*p.x+c*p.y);
  }
  vec3 carTurn(vec3 p, float point){
    if (carWheel > .5) {
      float s = sin(carD.x), c = cos(carD.x); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z);
      if (carWheel > 1.5) { s = sin(carD.y); c = cos(carD.y); p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); }
    } else {
      if (hub.x == 4. && scooter()) {
        vec2 pivot = vec2(0., point*hub.z*.0005);
        vec2 v = p.xz - pivot;
        float s = sin(carD.y), c = cos(carD.y);
        p.xz = pivot + vec2(c*v.x + s*v.y, -s*v.x + c*v.y);
      } else if (hub.x >= 2. && scooter()) {
        if (hub.x == 3.) {
          // carPlace has already moved the chassis into its pitch frame.
          vec3 origin = vec3(0., ${MOTO.dialY - MOTO.pitchPivot}, ${MOTO.dialZ}) * point;
          vec3 n = vec3(0., -sin(${MOTO.dialTilt}), cos(${MOTO.dialTilt}));
          // Sweep from zero to 140 km/h in the dial's tilted plane.
          float a = 4.24 * min(1., (-vSeat.z - 2.) * 3.6/140.) - 2.12;
          vec3 v = p - origin;
          p = origin + cos(a)*v + sin(a)*cross(n,v) + (1.-cos(a))*n*dot(n,v);
        }
        vec2 pivot = vec2(0., point * ${MOTO.barZ});
        p.xz = steerBar(p.xz - pivot) + pivot;
      }
      float s = sin(carD.z), c = cos(carD.z); p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z);
    }
    if (carWheel < .5 || scooter()) {
      float s = sin(carD.w), c = cos(carD.w); p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    }
    return p;
  }
  vec3 carFrame(vec3 p){
    if (hub.y != 0.) {
      // Two wheel turns per crank revolution. Solve a two-link leg in the
      // sagittal plane, keeping the shoe on the pedal and hip on the saddle.
      float side = sign(hub.y), part = abs(hub.y);
      vec2 travel = side * .153 * vec2(cos(carD.x*.5)-1., sin(carD.x*.5));
      if (part == 1.) p.yz += travel * hub.z;
      else if (part == 2. || (part == 4. && hub.z == 1.)) p.yz += travel;
      else if (part == 4. || hub.z == 1.) {
        vec2 hip = vec2(1.004,-.233), ankle = vec2(.406+side*.153,-.156)+travel;
        vec2 leg = ankle-hip;
        vec2 knee = hip + leg*.5 + normalize(vec2(leg.y,-leg.x))*sqrt(max(.0,.39*.39-.25*dot(leg,leg)));
        p.yz += knee - vec2(.612+side*.119,.024+side*.106);
      }
    }
    // Pitch around the frame. A two-wheeler banks around the contact
    // patches, so its helmet, rear rack, fork and both tyres stay in line.
    vec3 o = vec3(0., ${MOTO.pitchPivot}, 0.);
    vec3 q = p - o;
    if (scooter()) o.xy = vec2(-sin(carD.w),cos(carD.w)) * o.y;
    return carTurn(q, 1.) + o + vec3(0., carH.x, 0.);
  }
  vec3 carPlace(vec3 p){
    vec3 result = vec3(0.);
    if (carWheel > .5) {
      vec3 h = hub.xyz * ${(1 / 2000).toFixed(6)};
      vec2 axle = carWheel > 1.5 ? contacts.xy : contacts.zw;
      vec3 hubCentre = scooter() ? vec3(-sin(carD.w)*h.y, cos(carD.w)*h.y, h.z) : h;
      result = carTurn(p - h, 1.) + hubCentre + vec3(0.,h.x >= 0. ? axle.x : axle.y,0.);
    } else if (scooter() && hub.x < 0.) {
      // The sign of seat.x still controls the rider. Magnitude 2 selects
      // the camera kit (-2) instead of the insulated delivery box (-1).
      if ((hub.x == -2.) == (abs(vSeat.x) == 2.)) result = carFrame(p);
    } else if (hub.x != 1. || vSeat.x >= 0.) {
      result = carFrame(p);
    }
    return result;
  }`;
function animate(s: { vertexShader: string; uniforms: Record<string, unknown> }, car: { value: Texture }) {
  s.uniforms.uCar = car;
  s.vertexShader = s.vertexShader.replace("#include <batching_pars_vertex>", "#include <batching_pars_vertex>\n" + VERTEX)
    .replace("#include <batching_vertex>", "#include <batching_vertex>\ncarRead(batchingMatrix);")
    .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvBodyN = objectNormal; objectNormal = carTurn(objectNormal, 0.);")
    .replace("#include <begin_vertex>", "vLocal = position; vec3 transformed = carPlace(position);");
}

// The host owns the fleet. A mission can borrow a slot without making
// the vehicle subsystem a required dependency of every Game.
const fleets = new WeakMap<Game, Fleet>();
export function fleetFor(g: Game) { return fleets.get(g); }
// The walker ticks before driving. Place the rig on the final chassis
// transform here, after physics, so hands never lag behind the grips.
export const motoRiders = new WeakMap<Game, (car: Car, dt: number) => void>();

export async function createFleet(g: Game): Promise<Fleet> {
  const load = new TextureLoader(), high = g.quality.tier === "high", mobile = g.quality.mobile;
  const [pack, color, normal, orm] = await Promise.all([
    readPack<{ pos: Int16Array; nor: Int8Array; uv: Uint16Array; hub: Int16Array; idx: Uint16Array }>("vehicles/fleet.bin"),
    load.loadAsync(asset(mobile ? "vehicles/color_m1024.webp" : "vehicles/color.webp")),
    load.loadAsync(asset(mobile ? "vehicles/normal_half.webp" : "vehicles/normal.webp")),
    load.loadAsync(asset(mobile ? "vehicles/orm_half.webp" : "vehicles/orm.webp")),
  ]);
  for (const t of [color, normal, orm]) { t.flipY = false; t.anisotropy = high ? 8 : 4; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.colorSpace = t === color ? SRGBColorSpace : NoColorSpace; }
  // Keep both LOD banks aligned to whole 32-car texture rows. Leave
  // headroom for trailers, garage cars, races and the player's vehicle.
  const rows = g.quality.tier === "high" ? 9 : g.quality.tier === "medium" ? 6 : 4;
  const cap = rows * 32, data = new Float32Array(224 * rows * 4);
  const carTexture = new DataTexture(data, 224, rows, RGBAFormat, FloatType); carTexture.minFilter = carTexture.magFilter = NearestFilter; carTexture.needsUpdate = true; const uCar = { value: carTexture as Texture };

  const plateMap = plates(mobile);
  // Share one continuous phase across the lenses, glow and road reflections.
  const emergencyPulse = { value: 0 };
  const rearView = high && !mobile ? createRearView(g) : undefined;
  const o = { map: color, normalMap: normal, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, normalScale: new Vector2(0.85, 0.85) };
  const material = dress(high ? new MeshPhysicalMaterial({ ...o, clearcoat: 1, clearcoatRoughness: 0.06 }) : new MeshStandardMaterial(o), "vehicle" + (high ? "+" : "") + (mobile ? "-m" : ""), (s) => {
    animate(s, uCar); s.uniforms.uPlates = { value: plateMap };
    s.uniforms.uEmergencyPulse = emergencyPulse;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uEmergencyPulse;\n" + SURFACES)
      .replace("#include <map_fragment>", `
        // Complementary screen-door coverage for the two adjacent meshes.
        if (vLamp.x != 0.) {
          float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))));
          if ((noise < abs(vLamp.x)) == (vLamp.x > 0.)) discard;
        }
        vec3 tx = texture2D(map, vMapUv).rgb, om = texture2D(roughnessMap, vRoughnessMapUv).rgb; carPaint = 0.; carFlat = 0.;
        if (vStyle > .5 && vStyle < 3.) {
          float detail = om.r / .7; carPaint = smoothstep(.2, .45, om.r);
          if (vStyle > 1.5) { // Delivery van: steel sides where the bus had windows.
            float side = step(.6, abs(vBodyN.x)) * step(vLocal.z, 1.7) + step(.6, -vBodyN.z) * step(vLocal.z, -2.6);
            carFlat = min(side, 1.) * smoothstep(1.28, 1.3, vLocal.y) * (1. - smoothstep(2.84, 2.86, vLocal.y)); carPaint = max(carPaint, carFlat); detail = mix(detail, 1., carFlat);
            float rib = abs(fract(vLocal.z / .62) - .5) * 2.; detail *= 1. - .22 * carFlat * smoothstep(.94, .98, rib) * step(.6, abs(vBodyN.x));
          }
          tx = mix(tx, vPaint.rgb * min(detail, 1.12), carPaint);
        }
        ${finishShader(mobile)}
        ${COUPE_FINISH}
        // Painted scooter panels share the street reflections with car
        // paint. Keep the food case, saddle and helmet strap matte.
        if (surface == 10.) {
          om.gb = vec2(.225,.18);
          if (vSeat.z <= -2. && abs(vSeat.x) == 2.) {
            // Jade enamel with a rising ivory pinstripe on the rear cowl.
            vec3 jade = vec3(.004,.205,.166);
            float curve = abs(vLocal.y - .567 + .13*(vLocal.z + .42));
            float aa = max(.001, fwidth(curve));
            float stripe = (1.-smoothstep(.011-aa,.011+aa,curve))*step(vLocal.z,0.);
            tx = mix(jade, vec3(1.,.87,.62), stripe);
            diffuseColor.rgb = tx * mix(.72,1.,smoothstep(.1,.75,vLocal.y));
          }
        }
        if (vSeat.z <= -2. && surface == 4.) {
          vec2 lens = vec2(vLocal.x,(vLocal.y-.676)*1.65);
          float bezel = smoothstep(.078,.112,max(abs(lens.x),abs(lens.y)));
          float core = 1.-smoothstep(.02,.11,length(lens));
          tx *= .87+.16*core-.43*bezel;
          tx.g += .04*core;
          diffuseColor.rgb = tx;
          om.g = .19;
        }
        // Inactive mirrors and compact devices use the sky and pavement.
        if (vSeat.z <= -2. && surface == 2. && abs(vLocal.x) > .22 && vLocal.y > 1.18) {
          vec3 n = normalize(transpose(mat3(viewMatrix))*vNormal);
          vec3 reflected = reflect(normalize(vRay), n);
          float h = smoothstep(-.025,.073,reflected.y);
          vec3 sky = mix(uHazeFar,vec3(.11,.25,.39),smoothstep(.015,.21,reflected.y));
          vec3 road = mix(vec3(.168,.143,.127),vec3(.06,.08,.085),smoothstep(-.14,.03,reflected.y));
          tx = mix(road,sky,h)*(.88-.58*uNight);
          diffuseColor.rgb = tx;
        }
        #ifdef STREET_WEAR
        float spray = 1.-smoothstep(.15,.79+.09*sin(vLocal.z*19.),vLocal.y);
        float fleck = fract(52.982*fract(dot(floor(vLocal.zy*75.),vec2(.0671,.00584))));
        float paintMask = max(carPaint, surface == 1. || surface == 10. ? 1. : 0.);
        float roadDust = spray*(.26+.31*fleck)*paintMask;
        #ifdef STREET_DETAIL
        roadDust *= .49;
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.123,.094,.073),roadDust);
        #ifdef STREET_DETAIL
        // Keep the seams and curved panels of the fleet atlas. The sky
        // rolls over the shoulders, the rocker panel picks up road dust.
        if (paintMask>0.) {
          vec3 n = normalize(transpose(mat3(viewMatrix))*vNormal);
          vec3 r = reflect(normalize(vRay),n);
          float band = smoothstep(-.11,.17,r.y)*(1.-smoothstep(.29,.62,r.y));
          float rim = pow(1.-abs(dot(n,normalize(vRay))),3.);
          // Break up the bright sky band as the car passes shop fronts.
          vec3 hit = cameraPosition+vRay+12.*r;
          float panes = smoothstep(.17,.23,abs(fract((hit.x+hit.z)*.19)-.5));
          float horizon = (.026+.042*rim)*band*(1.-.9*uNight)*(.64+.36*panes);
          if (surface == 10.) horizon *= 2.65;
          diffuseColor.rgb += vec3(.75,.87,1.)*paintMask*horizon;
        }
        if (vStyle==${PLATE}.) {
          vec2 edge = min(vMapUv,1.-vMapUv);
          float border = 1.-smoothstep(.009,.031,min(edge.x*2.,edge.y));
          diffuseColor.rgb *= 1.-.69*border;
        }
        #endif
        #endif`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(om.g, .34 + .06 * vPaint.a, carPaint);")
      .replace("#include <lights_fragment_begin>", `
        #ifdef STREET_DETAIL
          float paint = paintMask;
          material.roughness = mix(material.roughness,.34+.15*spray,paint);
          if (surface == 10.) material.roughness = .225+.09*spray;
          material.roughness = mix(material.roughness,.235,localGlass);
          #ifdef USE_CLEARCOAT
            material.clearcoat *= 1.-.87*localGlass;
          #endif
          material.specularColor *= 1.-.23*paint;
          material.specularColorBlended *= 1.-.23*paint;
          material.diffuseColor *= 1.-.12*paint;
          #ifdef USE_CLEARCOAT
            material.clearcoat *= 1.-.62*paint;
            material.clearcoatRoughness += .16*paint;
          #endif
        #endif
        #include <lights_fragment_begin>`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = mix(om.b, vPaint.a * .62, carPaint);")
      .replace("#include <normal_fragment_maps>", `
        vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz; float lampMask = mapN.z; mapN.xy = (mapN.xy * 2. - 1.) * normalScale * (1. - carFlat); mapN.z = sqrt(max(0., 1. - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN);`)
      .replace("#include <emissivemap_fragment>", `
        lampMask = smoothstep(.12, .7, lampMask);
        if (coupeLamp >= 0.) lampMask = coupeLamp;
        float endPanel = smoothstep(0.,.24,vLocal.z > 0. ? vLocal.z-vSignal.z : vSignal.w-vLocal.z);
        float lensY = vLocal.z > 0. ? vCorners.y : vCorners.z;
        if (vLocal.y < 1.45) lampMask *= endPanel * (1.-smoothstep(.12,.2,abs(vLocal.y-lensY)));
        if (lampMask > .01 && vStyle < 3.) {
          vec3 lampC = tx;
          if (vLocal.y > 1.45 && vStyle < .5 && abs(vLocal.z) < .8) { // Roof: taxi sign or light bar.
            float blue = step(lampC.r, lampC.b);
            float pulse = .5 + (1. - 2. * blue) * uEmergencyPulse;
            float bar = step(.5, abs(lampC.r - lampC.b) / max(max(lampC.r, lampC.b), .01));
            totalEmissiveRadiance += lampMask * mix(vec3(1., .8, .5) * vLamp.y * 1.5 * lampC, lampC * lampC * vLamp.w * pulse * 16., bar);
          } else if (vLocal.z > 0.) totalEmissiveRadiance += lampMask * vec3(1., .9, .74) * (lampC + .15) * vLamp.y * 7.;
          else totalEmissiveRadiance += lampMask * vec3(1., .035, .02) * (vLamp.y * .78 + vLamp.z * 3.1);
        }
        float blink = step(.5, fract(uTime * 1.45));
        vec2 offset = vec2(abs(vLocal.x)-vCorners.x,vLocal.y-lensY) / vec2(.114,.047);
        float turnLamp = vLocal.x > 0. ? vSignal.x : vSignal.y;
        float corner = endPanel * (1.-smoothstep(.72,1.,length(offset)));
        totalEmissiveRadiance = mix(totalEmissiveRadiance,vec3(3.6,.92,.018),corner * (turnLamp > 1.5 ? 1. : blink * turnLamp));
        ${LAMPS}`)
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat = vStyle >= 3. ? (surface == 10. ? 1. : surface == 2. ? .75 : .28) : max(carPaint, 1.-smoothstep(.3,.62,om.g));
        #endif`);
    rearView?.bind(s);
  });
  const depth = new MeshDepthMaterial(); depth.onBeforeCompile = (s) => animate(s, uCar); depth.customProgramCacheKey = () => "cdmx-vehicle-depth";
  const verts = pack.arrays.pos.length / 3, batch = new BatchedMesh(2 * cap, verts + 16 * Object.keys(pack.meta).length, pack.arrays.idx.length + 24 * Object.keys(pack.meta).length, material as Material);
  batch.name = "vehicles"; batch.customDepthMaterial = depth; batch.castShadow = batch.receiveShadow = true; batch.frustumCulled = false; batch.sortObjects = false; g.scene.add(batch);
  const kinds: Record<string, Kind> = {};
  for (const [id, m] of Object.entries<Meta & { source: string }>(pack.meta)) {
    const geometry = m.lods.map(([v0, vn, i0, n], level) => {
      const pos = new Float32Array(vn * 3); for (let i = 0; i < vn * 3; i++) pos[i] = pack.arrays.pos[v0 * 3 + i] / 2000;
      const geo = new BufferGeometry().setIndex(new BufferAttribute(pack.arrays.idx.slice(i0, i0 + n), 1)); geo.setAttribute("position", new BufferAttribute(pos, 3));
      geo.setAttribute("normal", new BufferAttribute(pack.arrays.nor.slice(v0 * 4, (v0 + vn) * 4), 4, true)); geo.setAttribute("uv", new BufferAttribute(pack.arrays.uv.slice(v0 * 2, (v0 + vn) * 2), 2, true)); geo.setAttribute("hub", new BufferAttribute(pack.arrays.hub.slice(v0 * 4, (v0 + vn) * 4), 4));
      if (id === "deportivo" && level < 2) finishCoupe(geo);
      if (level < 2) fitPlates(id, geo);
      const at = batch.addGeometry(geo); geo.dispose(); return at;
    });
    const spec = specOf(id), a = (m.anchors ?? pack.meta[m.source]?.anchors) as NonNullable<Meta["anchors"]>, lift = (p: P3): P3 => [p[0], p[1] + (id === "suv" ? 0.13 : 0), Math.max(m.lo[2] + 0.06, Math.min(m.hi[2] - 0.06, p[2]))];
    const zs = m.hubs.map((h) => h[2]), width = Math.min(spec.width, m.hi[0] - m.lo[0]), length = m.hi[2] - m.lo[2], r = width / 2 + 0.03, n = Math.max(2, Math.ceil((length - 2 * r) / (r * 1.25)) + 1);
    kinds[id] = { id, geometry, length, width, height: m.hi[1], front: Math.max(...zs), rear: Math.min(...zs), nose: m.hi[2], tail: m.lo[2], radius: Math.abs(m.hubs[0][1]), head: a.headlights.map(lift) as [P3, P3], stop: a.taillights.map(lift) as [P3, P3], exhaust: a.exhaust, bar: id === "patrulla_ssc", sign: id === "taxi_rosa" || id === "vocho_clasico" ? a.taxi_sign! : null, spec, discs: Array.from({ length: n }, (_, i) => ({ z: m.hi[2] - r - ((length - 2 * r) * i) / (n - 1), r })) };
  }
  const quads = new Quads(high ? 1500 : 900); g.scene.add(quads.mesh);
  const cars = new Set<Car>(), spare: number[] = [], matrix = new Matrix4(), tint = new Color(), look = { low: [10, 29], medium: [13, 36], high: [17, 47] }[g.quality.tier], reach = { low: 190, medium: 260, high: 340 }[g.quality.tier];
  for (let i = cap - 1; i >= 0; i--) { const slot = batch.addInstance(0); batch.setVisibleAt(slot, false); spare.push(slot); }
  // One companion instance per slot shares all pose and material data. It
  // participates only in the short transition bands, never in the shadow pass.
  for (let i = 0; i < cap; i++) batch.setVisibleAt(batch.addInstance(0), false);
  const shadow = batch.onBeforeShadow;
  batch.onBeforeShadow = function(...args) {
    for (const car of cars) if (car.lod >= 0 && car.lod < 2) {
      if (car.blend) this.setVisibleAt(car.slot + cap, false);
      if (car.near > 12) this.setGeometryIdAt(car.slot, car.kind.geometry[2]);
    }
    shadow.apply(this, args);
  };
  batch.onAfterShadow = function() {
    for (const car of cars) if (car.lod >= 0 && car.lod < 2) {
      if (car.blend) this.setVisibleAt(car.slot + cap, true);
      if (car.near > 12) this.setGeometryIdAt(car.slot, car.kind.geometry[car.lod]);
    }
  };
  spare.sort((a, b) => b - a);
  const night = () => { const t = Math.max(0, Math.min(1, (env.uNight.value - 0.05) / 0.5)); return t * t * (3 - 2 * t); };

  const fleet: Fleet = {
    kinds, cars, quads, night, traffic: null, rearView,
    add(id, state, tone) {
      const slot = spare.pop(), kind = kinds[id]; if (slot === undefined || !kind) { if (slot !== undefined) spare.push(slot); return null; }
      const [hex, gloss] = tone ?? pickTone(Math.random(), id === "vocho"), car = new Car(kind, slot, state, tint.set(hex).clone(), gloss);
      cars.add(car); return car;
    },
    remove(car) { if (!cars.delete(car)) return; if (car.trailer) { fleet.remove(car.trailer); car.trailer = null; } batch.setVisibleAt(car.slot, false); batch.setVisibleAt(car.slot + cap, false); car.lod = -1; spare.push(car.slot); },
    commit(dt) {
      const ride = g.vehicle === "moto" ? motoRiders.get(g) : undefined;
      const bike = g.deliveryBike?.();
      const personal = bike && g.personalMoto?.() ? bike : undefined;
      const cam = g.camera.position, dark = night(), t = env.uTime.value;
      emergencyPulse.value = reducedMotion() ? 0 : .42 * Math.sin(t * 7.5);
      const ease = 1 - Math.exp(-8 * dt);
      let moved = false;
      for (const car of cars) {
        const k = car.kind, d = car.near = Math.max(.01, Math.hypot(car.x - cam.x, (car.y - cam.y) * 1.3, car.z - cam.z));
        const player = car.state === "player", live = car.state !== "parked";
        const moto = k.id === "moto";
        if (moto && player) ride?.(car, dt);
        // Keep Luz's car clear of the two-mesh dither band at the
        // portrait, on the grid and alongside the player at the split.
        const detail = car.tag === "turno-luz" || car.tag === "atajo-luz" ? Math.max(0, d-14) : d;
        const lod = car.stored || d >= reach || fleet.omitFromShot?.(car) ? -1 : player || detail < look[0] ? 0 : detail < look[1] ? 1 : 2;
        const i = car.slot * 28, other = car.slot + cap;
        // A purchase, a new shift or changing bikes can also affect a
        // stationary scooter. Refresh it without rebuilding the batch.
        if (moto && (car === personal) !== (Math.abs(data[i+20]) === 2)) car.dirty = true;
        const fade = !player && lod >= 0 && lod < 2 && k.geometry[lod] !== k.geometry[lod + 1]
          ? Math.max(0, 1 - (look[lod] - detail) / (lod ? 9 : 5)) : 0;
        if (lod !== car.lod) {
          batch.setVisibleAt(car.slot, lod >= 0);
          if (lod >= 0) batch.setGeometryIdAt(car.slot, k.geometry[lod]);
          car.dirty = true; car.lod = lod;
        }
        if (car.blend !== (fade > 0)) {
          car.blend = fade > 0; batch.setVisibleAt(other, car.blend);
          if (car.blend) car.dirty = true;
        }
        if (lod < 0) continue;
        if (car.blend && car.dirty) batch.setGeometryIdAt(other, k.geometry[lod + 1]);
        if (data[i + 24] !== fade) { data[i + 24] = fade; moved = true; }
        const s = Math.sin(car.heading), c = Math.cos(car.heading);
        car.lights = live ? car.lights + ((dark > car.dusk ? 1 : 0) - car.lights) * ease : 0;
        const track = k.id === "ecobici" || k.id === "moto" ? 0 : k.spec.axles.face - k.radius * .34;
        if (car.dirty || live) {
          car.dirty = false; moved = true;
          // Player spin uses the handling radius. Integrate its delta at the
          // measured tyre radius, including reverse, wraparound and brake lock.
          const delta = car.spin - car.lastSpin;
          if (player) {
            car.wheelAngle += (Math.abs(delta) > 3000 ? delta - Math.sign(delta) * Math.PI * 2000 : delta) * k.spec.wheelRadius / k.radius;
            // A tap to centre the car shouldn't flash the opposite
            // indicator halfway through a slide or every lane correction.
            const intent = Math.abs(car.steer) > .085 ? Math.sign(car.steer) : 0;
            const held = intent ? Math.max(0, car.turnHeld * intent) + dt : 0;
            car.turnHeld = held * intent;
            if (held >= .14) { car.indicator = intent; car.turnTimer = .7; }
            else if ((car.turnTimer -= dt) <= 0) car.indicator = 0;
          } else if (live) car.wheelAngle = car.spin;
          else car.wheelAngle += (car.vx * s + car.vz * c) * dt / k.radius;
          car.lastSpin = car.spin;
          data[i] = car.wheelAngle; data[i + 1] = car.steer; data[i + 2] = car.pitch; data[i + 3] = car.roll;
          data[i + 4] = car.heave; data[i + 5] = car.lights; data[i + 6] = car.trailer ? 0 : car.brake; data[i + 7] = car.flash;
          data[i + 8] = car.paint.r; data[i + 9] = car.paint.g; data[i + 10] = car.paint.b; data[i + 11] = car.gloss;
          data[i + 12] = player ? +(car.indicator > 0) : car.left; data[i + 13] = player ? +(car.indicator < 0) : car.right;
          data[i + 14] = k.nose - .75; data[i + 15] = k.tail + .6;
          const driver = seat(k.id);
          const seated = live && !(moto && player && ride);
          data[i+20] = driver ? driver[0] : car === personal ? (seated ? 2 : -2) : seated ? 0 : -1;
          data[i+21] = driver ? (live ? driver[1] : -driver[1]) : 0;
          data[i+22] = driver ? driver[2] : moto ? -2 - Math.abs(car.speed) : 0;
          data[i+23] = car.slot;
          data[i+25] = k.width * .402; data[i+26] = k.head[0][1]; data[i+27] = k.stop[0][1];
          if (lod < 2) {
            for (let w = 0; w < 4; w++) {
              const x = w & 1 ? -track : track, z = w < 2 ? k.front : k.rear;
              const floor = g.collider.floor(car.x + c*x + s*z, car.z - s*x + c*z, car.y);
              data[i+16+w] = Math.max(-.28, Math.min(.28,floor - car.y));
            }
            if (!player && track) {
              const fl=data[i+16], fr=data[i+17], rl=data[i+18], rr=data[i+19];
              data[i+4] += (fl+fr+rl+rr)*.25;
              data[i+2] += Math.atan2((rl+rr-fl-fr)*.5,Math.max(1,k.front-k.rear));
              data[i+3] += Math.atan2((fl+rl-fr-rr)*.5,2*track);
            }
          } else data.fill(0,i+16,i+20);
          matrix.makeRotationY(car.heading).setPosition(car.x, car.y, car.z);
          batch.setMatrixAt(car.slot, matrix);
          if (car.blend) batch.setMatrixAt(other, matrix);
        }
        const y = car.y + 0.035;
        const place = (kind: number, px: number, py: number, pz: number, w: number, l: number, r: number, gg: number, b: number, a: number) => {
          // Both lights bank with the bike. The headlight also turns
          // with the fork. Contact shadows stay on the road.
          if (moto && kind === QUAD.HALO) {
            if (pz > 0) {
              const turn = Math.max(-MOTO.handleLimit, Math.min(MOTO.handleLimit, car.steer*MOTO.steeringRatio));
              const sx = Math.sin(turn), cx = Math.cos(turn), dz = pz - MOTO.barZ;
              pz = MOTO.barZ + cx*dz - sx*px;
              px = cx*px + sx*dz;
            }
            const sy = Math.sin(car.pitch), cy = Math.cos(car.pitch), sr = Math.sin(car.roll), cr = Math.cos(car.roll);
            const dy = py - MOTO.pitchPivot, h = MOTO.pitchPivot + cy*dy - sy*pz;
            pz = sy*dy + cy*pz;
            py = sr*px + cr*h + car.heave;
            px = cr*px - sr*h;
          } else if (kind === QUAD.HALO && k.id === "deportivo") {
            // Brake lights follow the pitched shell, including road camber.
            const sp = Math.sin(data[i+2]), cp = Math.cos(data[i+2]);
            const sr = Math.sin(data[i+3]), cr = Math.cos(data[i+3]);
            const h = cp*py - sp*pz;
            pz = sp*py + cp*pz;
            py = sr*px + cr*h + data[i+4];
            px = cr*px - sr*h;
          }
          quads.add(kind, car.x + c * px + s * pz, car.y + py, car.z - s * px + c * pz, w, l, kind === QUAD.HALO ? 0 : car.heading, r, gg, b, a);
        };
        if (d < 130) {
          const mid = (k.nose + k.tail) / 2;
          // The scooter has daylight under the frame. Reuse the soft
          // elliptical light falloff as contact shade, with zero emission.
          const shade = moto ? .53 : detailedStreets ? .88 : .62;
          quads.add(moto ? QUAD.POOL : QUAD.SHADOW, car.x + s*mid, y, car.z + c*mid,
            k.width * 1.42, k.length * (moto ? 1.34 : 1.16), car.heading, 0, 0, 0, shade*Math.min(1,(130-d)/30));
        }
        if (d < 20) {
          // Roma's zebra paint sits up to 30 mm over the road. Keep the
          // scooter's soft tyre contact visible across the raised stripes.
          const lift = moto ? .036 : .022;
          for (let w = 0; w < 4; w += track ? 1 : 2) {
            place(moto ? QUAD.POOL : QUAD.SHADOW, w & 1 ? -track : track, data[i+16+w]+lift, w < 2 ? k.front : k.rear,
              k.radius * (moto ? 2.1 : 1.24), k.radius * (moto ? 3.3 : 1.6), 0,0,0,(moto ? .74 : .53) * Math.min(1,(20-d)/6));
          }
        }
        if (car.ghost && !car.trailer && k.id !== "remolque") continue;
        const L = car.lights, vx = (cam.x - car.x) / d, vz = (cam.z - car.z) / d, ahead = vx * s + vz * c, big = Math.min(1.9, 1 + d / 130);
        if (L > 0.03 && k.id !== "remolque") {
          const face = Math.max(0, ahead), glow = L * (0.18 + face * face * 0.95);
          if (ahead > -0.15 && d < 320) for (const p of k.head) place(QUAD.HALO, p[0], p[1], p[2] + 0.12, 1.5 * big, 1.5 * big, 1.9 * glow, 1.6 * glow, 1.2 * glow, 0);
          if (car.beams && d < 150) { const f = L * dark * 0.5 * Math.min(1, (150 - d) / 40); place(QUAD.BEAM, 0, 0.035, k.nose + 8.2, 9.5, 17, f, f * 0.86, f * 0.62, 0); }
        }
        if (k.id !== "metrobus" || !car.trailer) {
          const stop = car.brake * (0.35 + 0.65 * dark), red = L * 0.34 + stop;
          if (red > 0.04 && ahead < 0.2 && d < 260) for (const p of k.stop) place(QUAD.HALO, p[0], p[1], p[2] - 0.06, (0.8 + stop * 0.5) * big, (0.8 + stop * 0.5) * big, 1.5 * red, 0.05 * red, 0.03 * red, 0);
          if (dark > 0.2 && red > 0.05 && d < 90) place(QUAD.POOL, 0, 0.035, k.tail - 1.2, 3.6, 4, 0.32 * red * dark, 0.012 * red, 0.008 * red, 0);
        }
        if (k.sign && L > 0.05 && d < 160) place(QUAD.HALO, k.sign[0], k.sign[1], k.sign[2], 0.9, 0.9, 0.5 * L, 0.42 * L, 0.26 * L, 0);
        if (car.flash > 0.02 && k.bar && d < 320) for (let q = 0; q < 2; q++) {
          const intensity = .5 + (q ? -1 : 1) * emergencyPulse.value;
          const e = car.flash * intensity * (.45 + .55 * dark), r = q ? .1 : 1.6, b = q ? 2 : .08, side = q ? -.42 : .42;
          place(QUAD.HALO, side, 1.62, -0.17, 2.6 * big, 2.6 * big, r * e, 0.12 * e, b * e, 0);
          if (d < 140) { const w = e * (0.08 + 0.3 * dark); place(QUAD.POOL, side * 9, 0.04, 0, 17, 21, r * w, 0.04 * w, b * w, 0); }
        }
        // Both scooter indicators emit directly from their amber lenses
        // (surface 9). A car-width halo would float outside the body.
        // A quick reply has its own clock. Parked cars with ordinary
        // hazards (including Luz at the handoff) still need the flasher.
        const pulse = data[i+12] > 1.5 || data[i+13] > 1.5;
        if (!moto && (data[i+12] || data[i+13]) && d < 120 && (pulse || (t * 1.45) % 1 >= .5)) {
          const size = pulse ? 1.26 : .55, light = pulse ? 3 - dark : 1;
          for (let side = 0; side < 2; side++) if (data[i+12+side]) {
            const x = (side ? -1 : 1) * data[i+25];
            // Amber bounce by the rear tyre carries the reply down the
            // row even when the nearest Vocho hides the next one's lenses.
            if (pulse && d < 36 && side === 1) {
              const a = (.34 + .14 * dark) * Math.min(1, (36 - d) / 8);
              place(QUAD.POOL, x * 1.92, .036, k.tail + .12, 2.9, 3.2, a, .32 * a, .004, 0);
            }
            if (ahead > -.12) place(QUAD.HALO,x,k.head[side][1],k.head[side][2]+.05,size,size,.74*light,.26*light,.012,0);
            if (ahead < .12) place(QUAD.HALO,x,k.stop[side][1],k.stop[side][2]-.05,size,size,.74*light,.26*light,.012,0);
          }
        }
      }

      if (moved) carTexture.needsUpdate = true;
    },
  };
  if (params.has("qa")) Object.assign(window, { __fleet: fleet });
  fleets.set(g, fleet);
  return fleet;
}
