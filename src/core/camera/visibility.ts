import { Mesh, Vector2, Vector3, Vector4, type Material, type Object3D } from "three";
import { detailedStreets } from "../env";
import type { Car } from "../../drive/fleet";
import type { Game } from "../types";

// The colour batches share dress()'s world-space vRay. Fade just the pixels
// between the lens and the subject. Never hide a batch, change shadows or
// force a camera correction for a passing vehicle.
const batches = new Set(["cdmx-vehicle", "cdmx-vehicle+", "cdmx-vehicle-m", "cdmx-vehicle+-m", "cdmx-plant0", "cdmx-life-crowd", "cdmx-furniture", "cdmx-facade-detail"]);

// The circular aperture includes the neighbouring lane. Limit vehicle
// cutouts to rays through the player's rounded footprint. An ellipse
// follows the bumper taper, including during slides and camera orbits.
function vehicleSpan(out: Vector4, ray: Vector4, car?: Car) {
  out.set(0, 0, 0, 0);
  if (!car) return;
  const range = Math.hypot(ray.x, ray.z);
  if (range < .25) return;
  const x = ray.x / range, z = ray.z / range;
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  const along = fx * x + fz * z, across = fz * x - fx * z;
  // Solve for the two tangent slopes in the ground plane. If the boom
  // compresses into the car, retain the full near-camera aperture.
  const l2 = (car.kind.length * .5) ** 2, w2 = (car.kind.width * .5) ** 2;
  const depth = range * range - l2 * along * along - w2 * across * across;
  if (!(depth > .0625)) return;
  const skew = (w2 - l2) * along * across;
  const extent = Math.sqrt(skew * skew + depth * (l2 * across * across + w2 * along * along));
  out.set(x, z, (skew - extent) / depth, (skew + extent) / depth);
}

// A follow lens can sit inside a passing car. Clearing only a round
// aperture then leaves detached tyres around the player's feet. Fade
// that one body as the near plane enters it. Keep other traffic solid.
function lensCover(out: Vector2, g: Game) {
  out.set(-1, 1);
  if (g.firstPerson || (g.mode !== "walk" && g.mode !== "drive")) return;
  const eye = g.camera.position;
  let last: Car | null = null;
  for (const disc of g.collider.dynamic) {
    const car = disc.owner as Car | null;
    if (!car?.kind || car === last || car.state === "player") continue;
    last = car;
    const dx = eye.x-car.x, dz = eye.z-car.z, dy = eye.y-car.y;
    if (dy < -.2 || dy > car.kind.height+1 || Math.abs(dx)>10 || Math.abs(dz)>10) continue;
    const c = Math.cos(car.heading), s = Math.sin(car.heading);
    const gap = Math.max(dy-car.kind.height, Math.abs(dx*c-dz*s)-car.kind.width*.5,
      Math.abs(dx*s+dz*c)-car.kind.length*.5);
    const opacity = Math.max(0,(gap-.2)/.74);
    if (opacity < out.y) out.set(car.slot,opacity);
  }
}

function fade(material: Material, key: string, subject: { value: Vector4 }, slot: { value: number }, eye: { value: Vector3 }, span: { value: Vector4 }, cover: { value: Vector2 }) {
  const compile = material.onBeforeCompile;
  material.customProgramCacheKey = () => key + "-sightline";
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.uSubject = subject;
    shader.uniforms.uDriverSlot = slot;
    shader.uniforms.uFollowEye = eye;
    // The fleet's fourth seat component is the stable car slot, shared by
    // both meshes during an LOD crossfade. Exclude it while occupied.
    const vehicle = key.startsWith("cdmx-vehicle");
    if (vehicle) {
      shader.uniforms.uVehicleSpan = span;
      shader.uniforms.uLensCover = cover;
    }
    if (key === "cdmx-plant0" && detailedStreets) {
      // Hide only the tree rooted between the lens and the player. A
      // per-pixel hole would leave half a trunk floating over the player.
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `
        #include <common>
        uniform vec4 uSubject;
        uniform vec3 uFollowEye;`).replace("#include <project_vertex>", `
        #include <project_vertex>
        if (gone < 12. && uSubject.w > 0. && distance(cameraPosition, uFollowEye) < .001) {
          vec2 ray = uSubject.xz, base = root.xz - cameraPosition.xz;
          float t = dot(base,ray) / max(.001,dot(ray,ray));
          if (t > -.04 && t < 1. && length(base - t*ray) < .31 + .42*t) vFade = 1.;
        }`);
      return;
    }
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `
      #include <common>
      uniform vec4 uSubject;
      ${vehicle ? "uniform vec4 uVehicleSpan; uniform vec2 uLensCover;" : ""}
      uniform vec3 uFollowEye;
      uniform float uDriverSlot;`).replace("#include <clipping_planes_fragment>", `
      #include <clipping_planes_fragment>
      if (uSubject.w > 0. && distance(cameraPosition, uFollowEye) < .001 ${vehicle ? "&& vSeat.w != uDriverSlot" : ""}) {
        ${vehicle ? `
        if (vSeat.w == uLensCover.x) {
          float mask = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))));
          if (mask >= uLensCover.y) discard;
        }` : ""}
        float depth = dot(vRay, uSubject.xyz);
        float range2 = dot(uSubject.xyz, uSubject.xyz);
        if (depth > 0. && depth < range2) {
          float t = depth / max(range2, .001);
          float gap = length(vRay - uSubject.xyz * t);
          float radius = mix(.19, uSubject.w, t);
          float edge = smoothstep(radius, radius * 1.6, gap);
          ${vehicle ? `
          if (uVehicleSpan.w > 0.) {
            float forward = dot(vRay.xz, uVehicleSpan.xy);
            float side = dot(vRay.xz, vec2(-uVehicleSpan.y, uVehicleSpan.x));
            float inset = min(side - forward * uVehicleSpan.z, forward * uVehicleSpan.w - side);
            edge = max(edge, 1. - smoothstep(0., .18, inset));
          }
          // A bus can pass right through the follow camera. At that range
          // the small aperture leaves the entire screen inside a panel.
          // Clear the centre and keep the outer edge as a motion cue.
          float nearLens = 1. - smoothstep(.55, 1.55, length(vRay));
          edge *= 1. - nearLens;
          if (edge < .01) discard;` : ""}
          float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))));
          if (grain > .075 + .925 * edge) discard;
        }
      }`);
  };
  material.needsUpdate = true;
}

export function createSightline(g: Game) {
  const subject = { value: new Vector4(0, 0, 0, 0) }, slot = { value: -1 };
  const span = { value: new Vector4(0, 0, 0, 0) }, cover = { value: new Vector2(-1,1) };
  // A mission may replace the follow pose later in the frame. Its camera
  // must not inherit the aperture of the displaced gameplay lens.
  const followEye = { value: new Vector3() };
  let installed = false;
  function install(root: Object3D) {
    root.traverse(node => {
      if (!(node instanceof Mesh) || Array.isArray(node.material) || node.material.transparent) return;
      const key = node.material.customProgramCacheKey();
      if (batches.has(key)) fade(node.material, key, subject, slot, followEye, span, cover);
    });
  }
  return {
    prepareOpaque: install,
    clear() { subject.value.w = 0; },
    update() {
      // The host creates the transition before the fleet and crowd exist.
      if (!installed) {
        // Transparent effects (including the high-altitude airliner) do
        // not block the rider. Keep the shader they compiled on the title.
        install(g.scene);
        installed = true;
      }
      // During a portrait the follow target is the photographer, often
      // behind the subject. That sightline would cut through the print.
      if (g.portraitSpace) {
        subject.value.w = 0;
        return;
      }
      const f = g.focus, eye = g.camera.position;
      followEye.value.copy(eye);
      lensCover(cover.value, g);
      const car = g.mode === "drive" ? g.collider.dynamic.find(d => (d.owner as Car | null)?.state === "player")?.owner as Car | undefined : undefined;
      slot.value = car?.slot ?? -1;
      // A low scooter beside the walker should remain visible after dismount.
      const walking = g.missionDrive?.kind === "turno" || g.action?.vehicleId === "moto" ? .55 : .8;
      subject.value.set(f.x - eye.x, f.y - eye.y + (car ? car.kind.height * .55 : 1.12), f.z - eye.z,
        car ? Math.max(1.35, car.kind.width * .8) : g.mode === "walk" ? walking : 0);
      vehicleSpan(span.value, subject.value, g.firstPerson ? undefined : car);
    },
  };
}
