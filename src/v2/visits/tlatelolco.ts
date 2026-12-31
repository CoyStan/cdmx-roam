import { Box3, MathUtils, PerspectiveCamera, Raycaster, Vector2, Vector3 } from "three";
import type { VisitFactory } from "./types";
import { overlay } from "./tlatelolco/overlay";
import { buildScene } from "./tlatelolco/scene";

const { clamp, DEG2RAD, RAD2DEG } = MathUtils;
const vertical = new Vector3(0, 1, 0);

// Eyes stay on the paving. Bearings are clockwise from local -Z, before
// applying the mesh's authored rotation. Each detail has its own sightline.
const views = [
  { eye: [-20, 2.04, 16.5], bearing: -22, pitch: 6, ceiling: 15, wide: 38, tall: 72 },
  { eye: [10, 2.03, 21.5], bearing: 25, pitch: 24, ceiling: 46, wide: 63, tall: 78 },
  { eye: [7.1, 2.05, -42], bearing: 171, pitch: 30, ceiling: 57, wide: 72, tall: 80 },
  { eye: [-61, 2.08, 13], bearing: 82, pitch: 26, ceiling: 43, wide: 74, tall: 98 },
];
const details = [
  new Box3(new Vector3(-34, .4, -16), new Vector3(-20, 7.8, 2.5)),
  new Box3(new Vector3(24, 11.9, -2.7), new Vector3(30, 17.8, -2.1)),
  new Box3(new Vector3(5.7, 57, 27), new Vector3(46.3, 91.4, 28.2)),
];

export const createVisit: VisitFactory = options => {
  const { controls, signal } = options;
  const site = buildScene(options.time);
  const yaw = site.plaza.rotation.y;
  const camera = new PerspectiveCamera(55, 1, .25, 240);
  const ui = overlay(options, select);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const found = [false, false, false];
  const held = new Set<string>();
  const eye = new Vector3(), point = new Vector3(), ray = new Raycaster();
  let width = 1, height = 1, index = 0;
  let bearing = 0, pitch = 0, zoom = 1, focusing = false;
  let next = 0, fade = 0;
  let pointer: { id: number; x: number; y: number; dragged: boolean } | undefined;

  function pose() {
    const view = views[index];
    const portrait = clamp((1.38 - camera.aspect) / .88, 0, 1);
    const headroom = index === 1 || index === 3 ? clamp((640 - height) / 24, 0, 12) : 0;
    const fov = MathUtils.lerp(view.wide + headroom, view.tall, portrait);
    camera.fov = fov * zoom;
    camera.rotation.set(pitch * DEG2RAD, yaw - bearing * DEG2RAD, 0, "YXZ");
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  function release() {
    held.clear();
    if (pointer && controls.hasPointerCapture(pointer.id)) controls.releasePointerCapture(pointer.id);
    pointer = undefined;
  }

  function open(i: number) {
    index = i;
    const view = views[index];
    eye.fromArray(view.eye);
    camera.position.copy(eye).applyAxisAngle(vertical, yaw);
    bearing = view.bearing;
    pitch = view.pitch;
    zoom = 1;
    focusing = false;
    ui.aim.hidden = true;
    ui.show(index, found);
    pose();
  }

  // Cut between fixed positions under an opaque frame. Never interpolate
  // through the excavations, lanterns or the church, even on a slow device.
  function select(i: number) {
    release();
    next = i;
    if (still || index === i) open(i);
  }

  function pan(x: number, y: number) {
    const view = views[index];
    const span = index === 3 ? 52 : 34;
    bearing = clamp(bearing + x, view.bearing - span, view.bearing + span);
    pitch = clamp(pitch + y, -6, view.ceiling);
    focusing = false;
    pose();
  }

  // Test the visible surface, not the air in front of a sloping stair.
  // Give distant details a minimum touch radius in CSS pixels.
  function observe(x: number, y: number) {
    if (fade || next !== index || !details[index]) return;
    const detail = details[index];
    ray.setFromCamera(new Vector2(2 * x / width - 1, 1 - 2 * y / height), camera);
    const hit = ray.intersectObject(site.plaza, false)[0];
    detail.getCenter(point).applyAxisAngle(vertical, yaw).project(camera);
    const distance = Math.hypot((point.x + 1) * width / 2 - x, (1 - point.y) * height / 2 - y);
    if (distance > 23 && (!hit || !detail.containsPoint(site.plaza.worldToLocal(hit.point)))) {
      ui.show(index, found, true);
      return;
    }
    found[index] = true;
    ui.show(index, found);
    held.clear();
    ui.aim.hidden = true;
    focusing = true;
    if (still) focus(1);
  }

  function focus(t: number) {
    details[index].getCenter(point).sub(eye);
    const dx = Math.atan2(point.x, -point.z) * RAD2DEG - bearing;
    const dy = Math.atan2(point.y, Math.hypot(point.x, point.z)) * RAD2DEG - pitch;
    const dz = (index === 2 ? .51 : .7) - zoom;
    if (Math.abs(dx) + Math.abs(dy) + 100 * Math.abs(dz) < .04) t = 1;
    bearing += dx * t;
    pitch += dy * t;
    zoom += dz * t;
    focusing = t < 1;
    pose();
  }

  controls.addEventListener("pointerdown", e => {
    if (e.button || pointer || fade || next !== index || (e.target as Element).closest("button")) return;
    ui.aim.hidden = true;
    controls.setPointerCapture(e.pointerId);
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
  }, { signal });
  controls.addEventListener("pointermove", e => {
    if (pointer?.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
    if (!pointer.dragged && Math.hypot(dx, dy) < 6) return;
    pointer.dragged = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    const speed = camera.fov / height;
    pan(-dx * speed, dy * speed);
  }, { signal });
  controls.addEventListener("pointerup", e => {
    if (pointer?.id !== e.pointerId) return;
    const tap = !pointer.dragged && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 8;
    release();
    if (tap) {
      const bounds = controls.getBoundingClientRect();
      observe(e.clientX - bounds.left, e.clientY - bounds.top);
    }
  }, { signal });
  for (const type of ["pointercancel", "lostpointercapture"] as const) {
    controls.addEventListener(type, e => { if (pointer?.id === e.pointerId) release(); }, { signal });
  }

  open(0);
  return {
    scene: site.scene, camera, release,
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      camera.aspect = width / height;
      pose();
    },
    update(dt) {
      if (next !== index || fade > 0) {
        fade = clamp(fade + (next === index ? -1 : 1) * dt * 6, 0, 1);
        ui.fade.style.opacity = String(fade);
        if (fade === 1 && next !== index) open(next);
      } else if (held.size) {
        const speed = Math.min(dt, .08) * camera.fov * .66;
        const axis = (a: string, b: string) => Number(held.has("Arrow" + a)) - Number(held.has("Arrow" + b));
        pan(axis("Right", "Left") * speed, axis("Up", "Down") * speed);
      } else if (focusing) {
        focus(1 - Math.exp(-dt * 8));
      }
    },
    key(e) {
      if (e.type === "keyup") { held.delete(e.code); return; }
      if (e.altKey || e.metaKey || e.ctrlKey || fade || next !== index) return;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)) {
        e.preventDefault();
        held.add(e.code);
        ui.aim.hidden = index === 3;
      } else if (e.code === "KeyF" && !e.repeat) {
        e.preventDefault();
        observe(width / 2, height / 2);
      }
    },
    dispose() {
      release();
      ui.dispose();
      site.dispose();
    },
  };
};
