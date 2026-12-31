// Metres, Y up. Install with systems.push(createLivingDetails(context)).
import {
  AdditiveBlending, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  Group, InstancedMesh, MathUtils, Matrix4, MeshStandardMaterial, ShaderMaterial, Vector3,
} from "three";
import { dress } from "../../core/env";
import type { Game } from "../../core/types";
import { halos, jets } from "../../world/furniture-material";
import { Kit } from "../../world/furniture-models";
import type { V2BuildContext } from "../types";

const { sin, cos, PI } = Math;
const fiesta = [0xf01787, 0xffae12, 0x02d3ca, 0xace633, 0x9942eb];
const iron = 0x20413d, straw = 0xffcd79;
type Point = [number, number, number];
type Clock = { uTime: { value: number }; uNight: { value: number } };

// One complete span per instance. The cord and paper share the same sag
// and wind field. Only the free edges get the second, faster wave.
function garland(clock: Clock, count: number) {
  const k = new Kit(), sheets = 14, cord: Point[] = [];
  const height = (x: number) => 5.64 + .94*(x/7)**2;
  for (const x of [-7, 7]) {
    k.pipe([[x, -.14, 0], [x, 6.59, 0]], .073, .043, 5, iron)
      .lathe(x, 0, [[0, 6.57], [.16, 6.76], [0, 6.97]], 6, straw, 1);
  }
  for (let x = -7; x <= 7; x++) cord.push([x, height(x), 0]);
  k.pipe(cord, .02, .02, 3, 0x604738, 2);
  const uv = new Array(k.pos.length/3*2).fill(0);
  for (let i = 0; i < sheets; i++) {
    const start = k.pos.length/3;
    const rgb = new Color(fiesta[i%5]).toArray().map(c => Math.round(255*Math.sqrt(c)));
    for (const v of [0, .5, 1]) for (const u of [0, 1]) {
      const x = i-7 + .06 + .88*u;
      k.pos.push(x, height(x)-v*.72, 0);
      k.nor.push(0, 0, 127);
      k.tone.push(...rgb, i+3);
      uv.push(u, v);
    }
    for (const a of [start, start+2]) k.idx.push(a,a+2,a+1, a+1,a+2,a+3);
  }
  const geometry = k.geometry();
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  const material = dress(new MeshStandardMaterial({ side: DoubleSide, roughness: .88 }), "living-paper", s => {
    Object.assign(s.uniforms, clock);
    const vars = "varying vec2 vCut; varying vec3 vPaint; flat varying float vPart;";
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      uniform float uTime; attribute vec4 tone; ${vars}`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        vCut = uv; vPaint = tone.rgb*tone.rgb; vPart = floor(tone.a*255.+.5);
        float wind = uTime*1.35 + dot(instanceMatrix[3].xz, vec2(.17,.23));
        float flap = .31*sin(1.7*wind + position.x*.86)
                   + .16*sin(3.1*wind + vPart*1.63 + uv.x*1.7 + uv.y*2.);
        if (vPart > 2.5) objectNormal = vec3(.12*sin(wind+position.x), sin(flap), cos(flap));`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if (vPart > 1.5) transformed.z += .16*(1.-position.x*position.x/49.)*sin(wind+position.x*.32);
        transformed.yz += .72*uv.y*vec2(1.-cos(flap), sin(flap));`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      ${vars}`)
      .replace("#include <color_fragment>", `
        diffuseColor.rgb = vPaint;
        if (vPart > 2.5) {
          // Scalloped fringe, punched diamonds and a folded-paper rosette.
          vec2 p = vCut - vec2(.5,.47);
          float tooth = fract(vCut.x*8.)-.5;
          if (vCut.y > .995-.29*tooth*tooth) discard;
          float r = length(p);
          float petals = mix(6.,8.,mod(vPart,2.));
          float a = atan(p.y,p.x+.00001)*petals;
          vec2 border = abs(vec2(tooth*.125, abs(p.y)-.35));
          if (r < .045 || abs(r-.182) < .079*cos(a)
              || border.x+border.y < .037
              || abs(abs(p.x)-.414)+abs(fract(vCut.y*8.)-.5)*.125 < .034) discard;
        }`)
      .replace("#include <emissivemap_fragment>", `
        totalEmissiveRadiance += vPaint * (vPart == 1. ? 2.8*uNight : .13 + .09*uNight);`);
  });
  return new InstancedMesh(geometry, material, count);
}

// The hand, strings, knots and latex share one draw. A nonzero tone ID
// identifies a balloon and its tether, with zero displacement at the fist.
function globero(clock: Clock, count: number) {
  const k = new Kit(), skin = 0xb36a46, denim = 0x283856, shirt = 0x0c9e99;
  const hand: Point = [.4, 1.27, .18];
  for (const s of [-1, 1]) {
    k.pipe([[s*.094,.87,0],[s*.15,.1,s*.07]], .1, .078, 5, denim)
      .box(s*.15,.064,s*.07+.055,.166,.122,.28,0x442b23)
      .box(s*.048,1.566,.135,.026,.034,.018,0x30222b);
  }
  k.lathe(0,0,[[.18,.76],[.228,1.27],[.09,1.39]],8,shirt)
    .lathe(0,0,[[.196,.84],[.202,.905]],8,0xdd2553)
    .pipe([[-.176,1.27,0],[-.29,1.04,0],[-.27,.83,.12]],.085,.062,5,skin)
    .pipe([[.17,1.27,0],[.29,1.065,.03],hand],.085,.052,5,skin)
    .ball(...hand,.073,5,3,skin)
    .ball(-.27,.83,.12,.069,5,3,skin)
    .ball(0,1.54,0,.149,8,5,skin,0,1.25)
    .lathe(0,0,[[0,1.65],[.292,1.67],[.154,1.694],[.126,1.804],[0,1.81]],8,straw)
    .lathe(0,0,[[.16,1.69],[.15,1.73]],8,0xc51c53)
    .box(0,1.49,.141,.066,.013,.012,0x77342b)
    .box(0,1.36,.13,.19,.085,.095,0xe63752);
  const colors = [...fiesta, 0xff4231, 0x3983ff];
  for (let i = 0; i < 12; i++) {
    // Two staggered rings under a single tall balloon.
    const a = i < 6 ? i*PI/3 : (i-5.5)*2*PI/5;
    const reach = i < 6 ? .477 : i < 11 ? .39 : 0;
    const x = .53 + reach*cos(a), z = .16 + reach*sin(a);
    const y = (i < 6 ? 2.42 : i < 11 ? 2.93 : 3.37) + .046*sin(3*a);
    const r = .208 + .013*cos(i*2.4), knot = y-1.28*r, tint = colors[i%colors.length];
    k.pipe([hand, [x,knot,z]], .005, .006, 3, 0xffedd4, i+1)
      .lathe(x,z,[[.037,knot-.043],[0,knot+.015]],3,tint,i+1)
      .ball(x,y,z,r,8,4,tint,i+1,1.28);
  }
  const material = dress(new MeshStandardMaterial(), "living-globero", s => {
    Object.assign(s.uniforms, clock);
    const vars = "varying vec3 vPaint; flat varying float vGloss;";
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      uniform float uTime; attribute vec4 tone; ${vars}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float id = floor(tone.a*255.+.5);
        vPaint = tone.rgb*tone.rgb;
        vGloss = step(.5,id);
        float breeze = uTime*1.18 + dot(instanceMatrix[3].xz,vec2(.14,.09));
        float bob = 1.63*breeze + id*2.4;
        transformed += vGloss*smoothstep(1.30,1.95,position.y) *
          vec3(.118*sin(breeze)+.027*cos(bob), .058*sin(bob), .073*cos(breeze)+.025*sin(bob));`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      ${vars}`)
      .replace("#include <color_fragment>", "diffuseColor.rgb = vPaint;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.86,.195,vGloss);")
      .replace("#include <emissivemap_fragment>", `
        float rim = 1. - max(0.,dot(normal,normalize(vViewPosition)));
        totalEmissiveRadiance += vPaint * (.08*uNight + vGloss*(.12+.48*rim*rim));`);
  });
  return new InstancedMesh(k.geometry(), material, count);
}

function uplights(clock: Clock, count: number) {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: clock,
    vertexShader: `
      varying vec3 vNormalView, vEye, vTint;
      varying float vHeight;
      void main() {
        vec4 p = modelViewMatrix * instanceMatrix * vec4(position,1.);
        vEye = -p.xyz;
        vNormalView = normalMatrix * mat3(instanceMatrix) * vec3(normal.x,0.,normal.z);
        vHeight = uv.y;
        vTint = instanceColor;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float uNight;
      varying vec3 vNormalView, vEye, vTint;
      varying float vHeight;
      void main() {
        float face = max(0.,dot(normalize(vNormalView),normalize(vEye)));
        float beam = face*face*(1.-smoothstep(.05,1.,vHeight))/(1.+3.*vHeight);
        gl_FragColor = vec4(vTint,.31*beam*smoothstep(.08,.85,uNight));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new InstancedMesh(new CylinderGeometry(.29,.018,1,10,1,true).translate(0,.5,0), material, count);
}

export function createLivingDetails(context: V2BuildContext) {
  const group = new Group(), clock = { uTime: { value: 0 }, uNight: { value: context.env.uNight.value } };
  group.name = "CDMX living details";
  // Baked monuments are mounted at pavement height in loadV2Packs. Sampling
  // their collision field at the centre can return a step or plinth instead.
  function site(lat: number, lon: number, pavement?: number) {
    const { x, z } = context.project(lat, lon);
    return new Vector3(x, pavement ?? context.elevation(x,z), z);
  }
  const spans: Matrix4[] = [];
  function avenue(lat: number, lon: number, heading: number, width: number, spacing: number) {
    const centre = site(lat,lon);
    for (const row of [-1.5,-.5,.5,1.5]) {
      const x = centre.x + row*spacing*sin(heading), z = centre.z + row*spacing*cos(heading);
      spans.push(new Matrix4().makeRotationY(heading).scale(new Vector3(width/14,1,1))
        .setPosition(x,context.elevation(x,z),z));
    }
  }
  avenue(19.43368,-99.13775,1.418,12,10); // Calle Madero
  avenue(19.34962,-99.1625,1.52,14,9);    // Plaza Hidalgo, south of the kiosk
  avenue(19.418836,-99.1569686,1.777,10.8,9); // Álvaro Obregón median
  avenue(19.440535,-99.138994,1.49,16,7); // Garibaldi, beside the bandstand

  const vendors = [
    [19.4357074,-99.1439016,2.12], // Alameda Central
    [19.4115633,-99.1697255,1.26], // Parque México
    [19.4230618,-99.176422,.46],   // Chapultepec entrance
    [19.3495635,-99.1634863,-2.45], // Jardín Centenario
  ].map(([lat,lon,heading]) => new Matrix4().makeRotationY(heading).setPosition(site(lat,lon)));

  const diana = site(19.42513106,-99.17163437,.13);
  const cibeles = site(19.42002276,-99.16631241,.13);
  const coyotes = site(19.3497,-99.1636);
  const cantaros = site(19.41148306,-99.16957141,.13).add(new Vector3(-2,0,1));
  // Jets start in the outer basin and land clear of the plinth. A second
  // ring alternates upright plumes with low drifting mist at the splash line.
  const fountains = [
    { at:diana, level:.98, from:9.7, to:5.6, height:3.3, arcs:12, plumes:4 },
    { at:cibeles, level:.68, from:7.7, to:5.08, height:1.57, arcs:9, plumes:3 },
    { at:coyotes, level:1.12, from:5.96, to:3.99, height:1.42, arcs:6, plumes:3 },
    { at:cantaros, level:.35, from:2.85, to:1.88, height:.84, arcs:6, plumes:3 },
  ];
  const spray = jets(fountains.reduce((n,f) => n+f.arcs+2*f.plumes,0));
  function fountain({ at, level, from, to, height, arcs, plumes }: typeof fountains[number]) {
    const y = at.y+level, vy = Math.sqrt(2*9.8*height), speed = (to-from)*9.8/(2*vy);
    for (let i = 0; i < arcs; i++) {
      const a = i*2*PI/arcs, dx = sin(a), dz = cos(a);
      spray.push(at.x+from*dx,y,at.z+from*dz,0,speed*dx,vy,speed*dz,.069);
    }
    for (let i = 0; i < plumes; i++) {
      const a = i*2*PI/plumes + PI/arcs, dx = sin(a), dz = cos(a);
      spray.push(at.x+to*dx,y,at.z+to*dz,0,0,vy*1.13,0,.093);
      spray.push(at.x+to*dx,y,at.z+to*dz,1,.95,0,.95,1.12);
    }
  }

  const amber = new Color(0xffb252), magenta = new Color(0xff3987);
  const beams: Matrix4[] = [], tints: Color[] = [], lamps: Vector3[] = [];
  function ring(at: Vector3, radius: number, base: number, height: number, offset = 0) {
    for (let i = 0; i < 8; i++) {
      const a = i*PI/4+offset;
      const foot = new Vector3(at.x+radius*sin(a),at.y+base,at.z+radius*cos(a));
      beams.push(new Matrix4().makeRotationY(a).multiply(new Matrix4().makeRotationX(-.23))
        .scale(new Vector3(height,height,height)).setPosition(foot));
      tints.push(i%4 === 1 ? magenta : amber);
    }
  }
  ring(site(19.427,-99.167668,.13),13,.65,21,PI/8); // Ángel de la Independencia
  ring(site(19.428871,-99.163722,.13),6.9,1.02,9); // Glorieta del Ahuehuete
  ring(site(19.431080,-99.159020,.13),7.7,.66,12,.459-PI/2+PI/8); // Cuauhtémoc
  ring(diana,4.65,1.1,10);
  ring(cibeles,4.08,1.27,5.8);
  for (const span of spans) for (const x of [-7,7])
    lamps.push(new Vector3(x,6.76,0).applyMatrix4(span));
  for (const x of [-9.7,9.7]) for (const z of [-8.3,8.3]) for (const s of [-1,0,1])
    lamps.push(new Vector3(x+.63*s,s ? 4.49 : 5.14,z).add(coyotes));

  const paper = garland(clock,spans.length), sellers = globero(clock,vendors.length);
  const cones = uplights(clock,beams.length), glow = halos(lamps.length+beams.length);
  paper.name = "Papel picado";
  sellers.name = "Globeros";
  cones.name = "Heritage uplights";
  spray.mesh.name = "Fountain sprays and mist";
  glow.mesh.name = "Lantern halos";
  const meshes = [paper,sellers,cones,spray.mesh,glow.mesh];
  for (const mesh of meshes) mesh.frustumCulled = false;
  for (const effect of [spray,glow]) Object.assign(effect.mesh.material.uniforms,clock);
  group.add(...meshes);
  context.game.scene.add(group);

  // Compact visible instances only after a four metre move or quality change.
  // Animation advances independently, without rebuilding matrices each frame.
  let cx = Infinity, cz = Infinity, radius = 0;
  const near = (x: number, z: number) => (x-cx)**2 + (z-cz)**2 < radius*radius;
  function fill(mesh: InstancedMesh, placements: Matrix4[], colors?: Color[]) {
    mesh.count = 0;
    for (let i = 0; i < placements.length; i++) {
      const m = placements[i], e = m.elements;
      if (!near(e[12],e[14])) continue;
      mesh.setMatrixAt(mesh.count,m);
      if (colors) {
        const c = colors[i];
        mesh.setColorAt(mesh.count,c);
        glow.push(e[12],e[13],e[14],1.7,c.r,c.g,c.b,4);
      }
      mesh.count++;
    }
    mesh.visible = mesh.count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  function update(dt: number, nightFactor: number | Game = context.env.uNight.value) {
    clock.uTime.value += dt;
    const n = typeof nightFactor === "number" ? MathUtils.clamp(nightFactor,0,1) : context.env.uNight.value;
    clock.uNight.value = n;
    const { camera, quality } = context.game, { x, z } = camera.position;
    if ((x-cx)**2 + (z-cz)**2 >= 16 || radius !== quality.propRadius) {
      cx = x;
      cz = z;
      radius = quality.propRadius;
      glow.begin();
      fill(paper,spans);
      fill(sellers,vendors);
      fill(cones,beams,tints);
      for (const p of lamps) if (near(p.x,p.z)) glow.push(p.x,p.y,p.z,1.23,1,.53,.19,4);
      glow.end();
      spray.begin();
      for (const f of fountains) if (near(f.at.x,f.at.z)) fountain(f);
      spray.end();
    }
    cones.visible = n > .08 && cones.count > 0;
    glow.mesh.visible = n > .12 && glow.count > 0;
  }

  update(0);
  return {
    name: "livingDetails", group, update,
    dispose() {
      group.removeFromParent();
      for (const mesh of meshes) {
        if (mesh instanceof InstancedMesh) mesh.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
