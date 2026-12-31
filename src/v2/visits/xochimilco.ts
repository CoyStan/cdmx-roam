import {
  Color, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, PerspectiveCamera, Scene, Vector2, Vector3,
} from "three";
import { project } from "../../core/region";
import { drawLanding, landing, Model } from "../landmarks/sur_iconos";
import type { VisitFactory } from "./types";
import { addBanks, dressBoat, makePole } from "./xochimilco/scenery";
import { landingPaint } from "./xochimilco/paint";
import { makeControls } from "./xochimilco/controls";

const { clamp, damp } = MathUtils;
const reach = 6;

export const createVisit: VisitFactory = options => {
  const scene = new Scene(), camera = new PerspectiveCamera(55, 1, .06, 115);
  const { lat, lon, yaw } = landing;
  scene.userData = { lat, lon, ...project(lat, lon) };
  const berth = new Group();
  berth.rotation.y = yaw;
  scene.add(berth);
  const night = options.time === "noche", dusk = options.time === "atardecer";
  scene.background = new Color(night ? 0x121e46 : dusk ? 0xf5ad78 : 0x94cff6);
  const sun = new DirectionalLight(night ? 0x92bdff : dusk ? 0xffab69 : 0xffedd4, night ? .85 : dusk ? 4.8 : 5);
  sun.position.set(-6, dusk ? 3 : 11, 8);
  scene.add(sun, new HemisphereLight(night ? 0x9bc6ff : 0xdceaff, dusk ? 0xffba81 : 0xf3d7ba, night ? .54 : dusk ? 1.55 : 2.35));

  const shore = new Model(), boat = new Model();
  drawLanding(shore, boat);
  addBanks(shore);
  dressBoat(boat);

  const eye = new Vector3(), target = new Vector3(), motion = new Vector2();
  const paint = landingPaint(eye, motion, options.time);
  const docks = new Mesh(shore.geometry(), paint), reforma = new Mesh(boat.geometry(), paint);
  docks.name = "Embarcadero";
  reforma.name = "REFORMA";
  const pole = new Mesh(makePole(), paint);
  pole.name = "Pértiga";
  reforma.add(pole);
  berth.add(docks, reforma);

  let disposed = false, travel = 0, speed = 0, stroke = 0, azimuth = 0, pitch = 0, portrait = 0;
  const input = makeControls(options, reach);
  let aboard = false;
  function aim() {
    // The two camera stations stay in front of the arch. Turn in place from
    // the bow, or follow a clear arc over open water outside the boat.
    const z = 1.35 + travel;
    if (aboard !== input.aboard) {
      aboard = input.aboard;
      azimuth = pitch = 0;
    }
    if (aboard) {
      const a = azimuth + .17;
      eye.set(7.39, 2.08, z + .59);
      target.set(eye.x + Math.sin(a), eye.y - .24 + pitch, eye.z + Math.cos(a));
    } else {
      const a = .55 + azimuth, radius = 8.8 - travel * .4;
      eye.set(7.4 + radius * Math.sin(a), 3.65 + pitch * 4 + portrait * .56, z + radius * Math.cos(a));
      target.set(7.4, 1.61, z - .19);
    }
    camera.position.copy(eye).applyQuaternion(berth.quaternion);
    camera.lookAt(target.applyQuaternion(berth.quaternion));
    const fov = aboard ? 63 + portrait*14 : 51 + portrait*21;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  function update(dt: number) {
    if (disposed || options.signal.aborted) return;
    dt = clamp(dt, 0, .1);
    const push = input.read(dt);
    // The surveyed sweep is a translation in berth coordinates. Never apply
    // the boat's slight yaw to its velocity or move its root with the waves.
    const remaining = push > 0 ? reach - travel : travel;
    const cruise = Math.min(1.08, Math.sqrt(remaining * 1.7));
    speed = damp(speed, push * cruise, push ? 2.6 : 1.85, dt);
    if (!push && Math.abs(speed) < .006) speed = 0;
    travel = clamp(travel + speed * dt, 0, reach);
    if (travel === 0 || travel === reach) speed = 0;
    reforma.position.z = travel;
    stroke += speed * dt * 3.55;
    const lift = Math.max(0, -Math.cos(stroke));
    pole.position.set(8.84, 1.91 + .12 * lift, -6.25);
    pole.rotation.set(.48 * Math.sin(stroke), 0, .22);
    motion.set(travel, speed);
    azimuth = damp(azimuth, input.yaw, 9, dt);
    pitch = damp(pitch, input.pitch, 9, dt);
    aim();
    input.show(travel, speed);
  }
  update(0);
  return {
    scene, camera, update, release: input.release,
    key: input.key,
    resize(width, height) {
      if (disposed) return;
      camera.aspect = Math.max(1, width) / Math.max(1, height);
      portrait = clamp((1.25 - camera.aspect) / .8, 0, 1);
      aim();
      camera.updateProjectionMatrix();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      input.dispose();
      for (const mesh of [docks, reforma, pole]) mesh.geometry.dispose();
      paint.dispose();
      scene.clear();
    },
  };
};
