// The monuments. Every light model shares one batched draw, and the closest ones
// swap to their detailed version.
import { BatchedMesh, BufferAttribute, BufferGeometry, type Material, Matrix4, Mesh, MeshStandardMaterial } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dress } from "../core/env";
import { PLACES } from "../core/config";
import { asset } from "../core/asset";
import type { Game, System } from "../core/types";
import type { loadV2Packs } from "../v2/loadV2Packs";
import { LIFT, type Field, type SurfaceLayer, World } from "./collide";

export type Hero = { id: string; name: string; x: number; z: number; heading: number; height: number; radius: number; tris: number; lod1: boolean; hill?: boolean; field: Field };
export type PropSet = { id: string; name: string; places: [number, number, number, number][] };
export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

// Code -1 only says polished. Near-black polish is glazing on these, where at least a twentieth of the model is glass; on any other it is ironwork, doors or bronze.
const DARK_GLASS = new Set(["auditorio_bb_condesa", "biblioteca_central_unam", "bolsa_mexicana_valores", "cineteca_nacional", "edificio_el_moro", "edificio_la_nacional", "edificio_sears_bellas_artes", "estadio_olimpico_unam", "gran_hotel_cdmx",
  "mitikah", "punto_chapultepec", "teatro_telcel_polanco", "torre_bbva", "torre_diana", "torre_hsbc", "torre_latinoamericana", "torre_virreyes", "wtc_cdmx"]);
// Polished quartz and steel that the pigment alone would pass for glazing.
const SOLID = new Set(["estela_de_luz"]);
const polish = (id: string) => SOLID.has(id) ? 2 : DARK_GLASS.has(id) ? 0 : 1;

/** One indexed geometry with position, normal, color (linear) and panel (surface code). `solid` marks polished panels as never glazed: 1 the near-black ones, 2 all. */
export async function modelGeometry(url: string, solid = 0): Promise<BufferGeometry> {
  const { scene } = await loader.loadAsync(asset(url)), parts: BufferGeometry[] = [], materials = new Set<Material>();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      const g = (o.geometry as BufferGeometry).applyMatrix4(o.matrixWorld);
      if (g.hasAttribute("_panel")) { g.setAttribute("panel", g.getAttribute("_panel")); g.deleteAttribute("_panel"); }
      parts.push(g);
      for (const m of [o.material].flat()) if (m) materials.add(m);
    }
  });
  const g = parts.length > 1 ? mergeGeometries(parts) : parts[0], n = g.getAttribute("position").count, c = g.getAttribute("color");
  const plain = new BufferGeometry().setIndex(g.getIndex());
  const copy = (k: string, s: number) => {
    const a = g.getAttribute(k), o = new Float32Array(n * s);
    if (a) for (let i = 0; i < n; i++) for (let q = 0; q < s; q++) o[i * s + q] = a.getComponent(i, q);
    return new BufferAttribute(o, s);
  };
  plain.setAttribute("position", copy("position", 3)); plain.setAttribute("normal", copy("normal", 3)); plain.setAttribute("panel", copy("panel", 1));
  if (solid) {
    const k = plain.getAttribute("panel").array as Float32Array;
    for (let i = 0; i < n; i++) {
      if (k[i] !== -1) continue;
      const r = c ? c.getComponent(i, 0) : 1, b = c ? c.getComponent(i, 2) : 1, lum = c ? .3 * r + .6 * c.getComponent(i, 1) + .1 * b : 1;
      // The mark still rounds to -1, so a face shared with plain polish blends to nothing but polish.
      if (solid > 1 || (lum < .15 && r - b < .04 && b - r < .045)) k[i] = -1.3;
    }
  }
  const rgb = new Uint8Array(n * 3).fill(255); if (c) for (let i = 0; i < n * 3; i++) rgb[i] = Math.round(255 * Math.sqrt(Math.max(0, c.getComponent((i / 3) | 0, i % 3)))); // Gamma 2 keeps the dark tones.
  plain.setAttribute("tone", new BufferAttribute(rgb, 3, true));
  g.dispose();
  if (parts.length > 1) for (const part of parts) part.dispose();
  for (const m of materials) m.dispose();
  return plain;
}

// BatchedMesh takes the first model's attribute types and normalization. Use
// the same layout even for missing normals (zero-filled by modelGeometry).
function packSkyline(geo: BufferGeometry) {
  const normals = geo.getAttribute("normal").array;
  const packed = new Int16Array(normals.length);
  for (let i = 0; i < normals.length; i += 3) {
    const x = normals[i], y = normals[i + 1], z = normals[i + 2];
    let u = Math.round(x * 32767), w = Math.round(z * 32767);
    // The shader normalizes again. On vertical walls a tiny turn can move
    // an entire curved panel across a cell boundary. Try one step shorter
    // and keep the direction with the smaller cross product.
    if (y === 0 && x !== 0 && z !== 0) {
      const a = Math.round(x * 32766), b = Math.round(z * 32766);
      if (Math.abs(x * b - z * a) < Math.abs(x * w - z * u)) { u = a; w = b; }
    }
    packed[i] = u; packed[i + 1] = Math.round(y * 32767); packed[i + 2] = w;
  }
  geo.setAttribute("normal", new BufferAttribute(packed, 3, true));

  // The light models use integer codes from -6 to 4. Restore the loader's
  // one fractional mark in the vertex shader, before interpolation.
  const codes = geo.getAttribute("panel").array, panel = new Int8Array(codes.length);
  for (let i = 0; i < codes.length; i++) panel[i] = codes[i] === Math.fround(-1.3) ? -128 : codes[i];
  geo.setAttribute("panel", new BufferAttribute(panel, 1));
}

/** Stone, bronze, glass and night light for the models that carry a surface code per vertex. */
export function heroMaterial() {
  return dress(new MeshStandardMaterial({ roughness: 0.8, metalness: 0 }), "hero", (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float panel; attribute vec3 tone; varying float vPanel; varying vec3 vTone, vAt, vN;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPanel = panel; vTone = tone * tone; vN = normal; vec4 at4 = vec4(position, 1.);
        #ifdef USE_BATCHING
          if (panel == -128.) vPanel = -1.3;
          at4 = batchingMatrix * at4; vN = mat3(batchingMatrix) * vN;
        #endif
        vAt = (modelMatrix * at4).xyz; vN = normalize(mat3(modelMatrix) * vN);`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying float vPanel; varying vec3 vTone, vAt, vN;
      float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      vec3 heroGlow; float heroRough, heroMetal;
      // Monuments are floodlit from the ground.
      vec3 heroFlood(vec3 c, float y, float up){ return c * uNight * mix(vec3(1., .66, .34), vec3(1., .82, .58), smoothstep(0., 40., y)) * (1.05 * exp(-y * .028) + .3) * (.35 + .65 * (1. - up)) * .85; }`)
      .replace("#include <color_fragment>", `
        float k = floor(vPanel + .5); vec3 c = vTone; heroGlow = vec3(0.); heroRough = .82; heroMetal = 0.;
        vec3 an = abs(vN); vec2 w = an.y > .7 ? vAt.xz : vec2(dot(vAt.xz, vec2(-vN.z, vN.x)) / max(length(vN.xz), .01), vAt.y);
        float lum = dot(c, vec3(.3, .6, .1)), glassy = smoothstep(.02, .10, c.b - c.r) * step(lum, .30);
        float grain = vn(w * 5.) * .5 + vn(w * 19.) * .3 + vn(w * .35) * .5;
        if (k == -5.) { c *= .7 + .6 * vn(vAt.xz * 1.7 + vAt.y); heroRough = .9; }
        else if (k == -6.) { heroGlow = c * (.15 + 3.4 * uNight); heroRough = .4; }
        else if (k == -7.) { heroMetal = .92; heroRough = .24; c = max(c, vec3(.55, .34, .06)); }
        else if (k == -1. || k >= 10. || (glassy > .5 && an.y < .5)) {
          vec2 cell = vec2(1.6, k >= 50. ? 3.0 : 3.6), q = w / cell, id = floor(q), f = fract(q);
          float fw = fwidth(q.x) + fwidth(q.y), r = h21(id + floor(vAt.xz / 40.));
          float bar = k >= 10. ? 1. - smoothstep(.04, .04 + fw, min(f.x, 1. - f.x)) * smoothstep(.1, .1 + fw, f.y) : 0.;
          // Code -1 only says polished: marble, cladding and metal carry it as well as glass.
          // A room can light up behind cool or near-black pigment on a wall, and nowhere else.
          float pane = 1.;
          if (k == -1. && !(glassy > .5 && an.y < .5)) pane = (1. - smoothstep(.5, .7, an.y)) * max(smoothstep(.045, .075, c.b - c.r), (1. - smoothstep(.09, .15, lum)) * (1. - smoothstep(.015, .04, c.r - c.b)));
          // Violet is painted steel: no room shines through a lattice. Nor through polish the loader marked solid.
          if (k == -1.) pane *= (1. - smoothstep(0., .03, c.r - c.g) * smoothstep(.045, .075, c.b - c.r)) * smoothstep(-1.25, -1.1, vPanel);
          // After dusk the rest is one floodlit stone instead of a mirror of the dark sky.
          float solid = (1. - pane) * smoothstep(.16, .6, uNight);
          vec3 stone = c * (.84 + .2 * grain) * (an.y < .5 ? .78 + .22 * smoothstep(0., 3.5, vAt.y) : 1.);
          c = mix(c * (.62 + .3 * r), c * 1.25 + .03, bar * (1. - smoothstep(.3, 1.2, fw)));
          heroRough = mix(.07 + .06 * r, .45, bar); heroMetal = mix(.72, .3, bar);
          // Rooms sit on a fixed grid in space. One read off the shading normal tears on a curved or faceted facade.
          vec3 qr = vAt / cell.xyx, room = floor(qr), fr = fract(qr), rim = min(fr, 1. - fr);
          float fwr = fwidth(qr.x) + fwidth(qr.y) + fwidth(qr.z), rr = h21(vec2(room.x + room.z * 13.7, room.y) + floor(vAt.xz / 40.));
          // Each floor keeps its own share of late rooms. Mullions and the slab frame every one, lit from the ceiling.
          float late = h21(vec2(room.y * 3.7 + 1.3, floor(vAt.x / 40.) + 7. * floor(vAt.z / 40.)));
          float lit = step(.86 - .4 * late * late, h21(vec2(room.x + room.z * 13.7, room.y) * 1.7 + 3.1)) * (1. - bar);
          lit *= mix(1., smoothstep(.02, .05 + fwr, rim.x), smoothstep(.3, .6, an.z)) * mix(1., smoothstep(.02, .05 + fwr, rim.z), smoothstep(.3, .6, an.x));
          lit *= smoothstep(.16, .22 + fwr, fr.y) * smoothstep(0., .04 + fwr, 1. - fr.y) * (.6 + .4 * fr.y);
          heroGlow = mix(vec3(1., .62, .27), vec3(.85, .9, 1.), step(.8, rr)) * mix(lit * (.35 + .65 * fract(rr * 7.3)), .11, smoothstep(.4, 1.4, fwr)) * uNight * 1.15;
          heroGlow = heroGlow * pane + heroFlood(stone, vAt.y, an.y) * (1. - pane);
          c = mix(c, stone, solid); heroRough = mix(heroRough, .84, solid); heroMetal *= 1. - solid;
        } else {
          c *= .84 + .2 * grain;
          #if defined(STREET_DETAIL) && !defined(USE_BATCHING)
          // The castle terrace is part of its model, above the ground
          // tiles. Keep the original stone colour and inset border.
          vec2 hill = vAt.xz - vec2(-1513.71,723.71);
          if (dot(hill,hill) < 14500. && vAt.y > 34.) {
            float foot = vAt.y - 42.42;
            if (an.y > .95 && vAt.y < 43.18 && c.r >= c.g && lum > .2) {
              vec2 p = mat2(.924,.383,-.383,.924) * hill * vec2(1.08,1.8);
              p.x += .5 * mod(floor(p.y),2.);
              vec2 seam = abs(fract(p) - .5);
              float mortar = smoothstep(.468,.5,max(seam.x,seam.y));
              c *= .58 + .2*h21(floor(p)) + .15*grain
                 - .3*mortar*(1.-smoothstep(5.,18.,vViewPosition.z));
            } else if (an.y < .5 && foot > -.8) {
              c *= .78 + .22*grain - .31*(1.-smoothstep(.1,1.38,foot));
            }
          }
          #endif
          float rows = k == -3. ? .62 : k == -2. ? 4. : 0.;
          if (rows > 0. && an.y < .6) { float j = abs(fract(w.y / rows) - .5) * 2.; c *= 1. - .28 * smoothstep(.93, 1., j) * (1. - smoothstep(.02, .2, fwidth(w.y) / rows)); }
          if (an.y < .5) c *= .78 + .22 * smoothstep(0., 3.5, vAt.y);
          float gold = smoothstep(.12, .3, c.r - c.b) * smoothstep(.3, .6, c.r) * step(c.b, c.g * .62); heroMetal = gold * .65; heroRough = mix(.84, .34, gold);
          heroGlow = heroFlood(c, vAt.y, an.y);
        }
        diffuseColor.rgb = c;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = heroRough;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = heroMetal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += heroGlow;");
  });
}

export async function createLandmarks(g: Game, heroes: Hero[], packs: Awaited<ReturnType<typeof loadV2Packs>>): Promise<System> {
  const world = g.collider instanceof World ? g.collider : undefined;
  const lightFloor = new Map<number, SurfaceLayer>(), sharpFloor = new Map<number, SurfaceLayer>();
  const material = heroMaterial(), place = heroes.map((h) => new Matrix4().makeRotationY((-h.heading * Math.PI) / 180).setPosition(h.x, LIFT, h.z));
  const maxResident = g.quality.maxLandmarks, bounded = typeof maxResident === "number" && maxResident > 0;
  const initV = bounded ? 360_000 : 700_000, initI = bounded ? 720_000 : 1_500_000;
  const batch = new BatchedMesh(heroes.length, initV, initI, material); batch.name = "landmarks"; batch.castShadow = batch.receiveShadow = true; batch.frustumCulled = false; batch.sortObjects = false; g.scene.add(batch);
  const slot = heroes.map(() => -1), geoIds = heroes.map(() => -1), vertCounts = new Int32Array(heroes.length), idxCounts = new Int32Array(heroes.length);
  const detail = new Map<number, Mesh>(), pending = new Set<number>(), failed = new Set<number>(); let usedV = 0, usedI = 0, loaded = 0, busy = 0, clock = 0;
  const away = (h: Hero) => Math.hypot(h.x - g.focus.x, h.z - g.focus.z);
  const maxBusy = bounded ? 2 : 4;
  function evictLight(i: number) {
    if (slot[i] < 0) return;
    lightFloor.get(i)?.(false);
    lightFloor.delete(i);
    if (geoIds[i] >= 0) batch.deleteGeometry(geoIds[i]);
    usedV -= vertCounts[i];
    usedI -= idxCounts[i];
    vertCounts[i] = idxCounts[i] = 0;
    slot[i] = geoIds[i] = -1;
    loaded--;
  }
  function pruneLight(forceCount?: number) {
    if (!bounded) return;
    const evictReach = g.quality.chunkRadius + 650;
    let removed = false;
    for (let i = 0; i < heroes.length; i++) {
      if (slot[i] < 0 || heroes[i].hill || detail.has(i)) continue;
      if (away(heroes[i]) - heroes[i].radius > evictReach) { evictLight(i); removed = true; }
    }
    const target = forceCount ?? maxResident!;
    if (loaded > target) {
      const resident: [number, number][] = [];
      for (let i = 0; i < heroes.length; i++) {
        if (slot[i] < 0 || heroes[i].hill || detail.has(i)) continue;
        resident.push([away(heroes[i]) - heroes[i].height * 4, i]);
      }
      resident.sort((a, b) => b[0] - a[0]);
      for (const [, i] of resident) {
        if (loaded <= target) break;
        evictLight(i);
        removed = true;
      }
    }
    if (removed && (batch.unusedVertexCount < 60_000 || batch.unusedIndexCount < 120_000)) batch.optimize();
  }
  async function light(i: number) {
    busy++; pending.add(i);
    try {
      const h = heroes[i], geo = await modelGeometry(`landmarks/${h.id}${h.lod1 ? ".lod1" : ""}.glb`, polish(h.id)), nv = geo.getAttribute("position").count, ni = geo.getIndex()!.count;
      // Drop stale async loads if the user teleported away while downloading on mobile.
      if (bounded && !h.hill && away(h) - h.radius > g.quality.chunkRadius + 650) { geo.dispose(); return; }
      if (bounded && loaded >= maxResident!) pruneLight(Math.max(1, maxResident! - 1));
      if (bounded && (nv > batch.unusedVertexCount || ni > batch.unusedIndexCount)) batch.optimize();
      if (nv > batch.unusedVertexCount || ni > batch.unusedIndexCount) {
        // Keep the initial reservation small. After two expansions even the
        // complete catalogue fits, regardless of travel or completion order.
        if (bounded) {
          batch.setGeometrySize(Math.max(usedV + nv + 60_000, Math.ceil(initV * 1.25)),
            Math.max(usedI + ni + 120_000, Math.ceil(initI * 1.25)));
        } else {
          const full = usedV + nv > 1_000_000 || usedI + ni > 1_800_000;
          batch.setGeometrySize(Math.max(full ? 1_300_000 : 1_000_000, usedV + nv + 200_000),
            Math.max(full ? 2_230_000 : 1_800_000, usedI + ni + 400_000));
        }
      }
      // Both old plazas extend into Reforma. When the detailed mesh leaves
      // view, keep the permanent V2 walls for drivers still on that street.
      const useContours = (h.id === "senado_republica" || h.id === "torre_caballito") &&
        packs.entries.get(h.id)?.contours?.length;
      if (world && !useContours) {
        const proxy = new Mesh(geo, material);
        proxy.applyMatrix4(place[i]);
        const floor = world.addLandmarkSurfaces(proxy, "", [], h);
        floor(!detail.has(i) && !packs.active.has(h.id));
        lightFloor.set(i, floor);
      }
      packSkyline(geo);
      const id = batch.addGeometry(geo);
      geoIds[i] = id; vertCounts[i] = nv; idxCounts[i] = ni;
      usedV += nv; usedI += ni; loaded++;
      slot[i] = batch.addInstance(id); batch.setMatrixAt(slot[i], place[i]); if (detail.has(i) || packs.active.has(h.id)) batch.setVisibleAt(slot[i], false); geo.dispose();
    } catch (e) { failed.add(i); console.warn("landmark", heroes[i].id, e); }
    finally { busy--; pending.delete(i); }
  }
  async function sharp(i: number) {
    busy++; pending.add(i);
    try {
      const geo = await modelGeometry(`landmarks/${heroes[i].id}.glb`, polish(heroes[i].id));
      // A camera move or budget cut may have revoked this asynchronous request.
      if (packs.selectedDetails.has(heroes[i].id)) {
        const m = new Mesh(geo, material);
        m.applyMatrix4(place[i]); m.castShadow = m.receiveShadow = true;
        if (world) sharpFloor.set(i, world.addLandmarkSurfaces(m, "", [], heroes[i]));
        lightFloor.get(i)?.(false);
        detail.set(i, m); g.scene.add(m);
        if (slot[i] >= 0) batch.setVisibleAt(slot[i], false);
      } else geo.dispose();
    } catch (e) { failed.add(i + 1000); console.warn("landmark", e); }
    busy--; pending.delete(i);
  }
  const near = g.quality.tier === "high" ? 260 : g.quality.tier === "medium" ? 150 : 70, most = bounded ? (g.quality.tier === "high" ? 3 : 2) : (g.quality.tier === "high" ? 6 : 3);
  const square = PLACES.find(p => p.id === "zocalo")!;
  const maxDraws = g.quality.mobile ? 18 : 52;
  let budget = g.quality.mobile ? 16 : 24, spent = 0, spare = 0;
  // The ones around the player first, then whatever stands out on the skyline.
  const order = () => heroes.map((h, i) => { const d = away(h); return [d < 420 ? d - 9000 : d - h.height * 9, i] as const; }).sort((a, b) => a[0] - b[0]);
  // The summit is a travel destination. Keep its ground ready even when
  // the skyline is culled, just as we do for street-level collision.
  const initialCount = bounded ? 8 : 14;
  await Promise.all(order().filter(([, i], rank) => rank < initialCount || heroes[i].hill).map(([, i]) => light(i)));
  // The first streamed close-up uses the same material as the skyline,
  // but a different program without USE_BATCHING. Compile it in the
  // scene-wide warm-up with borrowed geometry, before the first ride.
  const template = new Mesh(batch.geometry, material);
  template.name = "Landmark detail · shader warm-up";
  template.visible = false;
  batch.add(template);
  g.on("teleport", () => {
    // The player or car updates the focus later in the same event dispatch.
    queueMicrotask(() => {
      clock = 0;
      pruneLight();
      const burst = bounded ? 4 : 8;
      for (const [d, i] of order().slice(0, burst)) if (d < 0 && slot[i] < 0 && !pending.has(i) && !failed.has(i)) void light(i);
    });
  });
  return {
    name: "landmarks",
    update(dt) {
      if (template.parent) template.removeFromParent();
      if ((clock -= dt) > 0) return; clock = 0.12;
      pruneLight();
      // The previous frame includes post, shadows and our selected models.
      // Leave two calls in reserve. Cut immediately and restore detail slowly.
      const calls = g.renderer.info.render.calls;
      const capacity = Math.min(maxDraws, Math.max(0, 98 - calls + spent));
      spare = capacity > budget ? spare + 1 : 0;
      budget = Math.min(capacity, budget + (spare >= 4 ? 2 : 0));
      if (spare >= 4) spare = 0;
      // The cathedral is across a large open plaza. Reserve one of the
      // existing detail slots here, without increasing the draw budget.
      const inSquare = g.quality.tier !== "low" && Math.abs(g.focus.x - square.x) < 94 &&
        g.focus.z >= square.z - 152 && g.focus.z <= square.z + 38;
      const gap = (h: Hero) => inSquare && h.id === "catedral_metropolitana" ? -1 : away(h) - h.radius;
      const candidates = heroes.filter((h, i) => {
        // Replacements retain only their batched LOD1, even on builder failure.
        return !packs.entries.has(h.id) && h.lod1 && slot[i] >= 0 && !failed.has(i + 1000) &&
          gap(h) < near + (detail.has(i) ? 60 : 0);
      }).sort((a, b) => gap(a) - gap(b));
      spent = budget - packs.select(budget, candidates.slice(0, most));
      const loadReach = g.quality.chunkRadius + (bounded ? 450 : 900);
      if (busy < maxBusy && (!bounded || loaded < maxResident!)) {
        const n = order().find(([d, i]) => slot[i] < 0 && !pending.has(i) && !failed.has(i) && (bounded ? away(heroes[i]) - heroes[i].radius < loadReach : d < loadReach));
        if (n) void light(n[1]);
      }
      heroes.forEach((h, i) => {
        const wanted = packs.selectedDetails.has(h.id), mesh = detail.get(i);
        if (mesh && !wanted) {
          sharpFloor.get(i)?.(false); sharpFloor.delete(i);
          g.scene.remove(mesh); mesh.geometry.dispose(); detail.delete(i);
        }
        if (slot[i] >= 0) {
          const visible = !packs.active.has(h.id) && !detail.has(i) && away(h) - h.radius < 500 + h.height * 60;
          batch.setVisibleAt(slot[i], visible);
          lightFloor.get(i)?.(visible || (!!h.hill && !detail.has(i)));
        }
        if (wanted && !mesh && !pending.has(i) && busy < maxBusy) void sharp(i);
      });
    },
  };
}
