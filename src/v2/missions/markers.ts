import { CanvasTexture, Group, Mesh, MeshBasicMaterial, RingGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from "three";
import type { Game } from "../../core/types";
import type { Navigator, Point } from "../../core/navigation";
import type { MapActivity } from "../../ui/map";
import { finishLine } from "./finish";
import { stories, type Story } from "./stories";

type Motif = Story["id"] | "cat" | "twin" | "pair" | "activity";
const ink = "#17182d", cream = "#fff4d8", gold = "#ffcc56", pink = "#ec287d";

// Small, hand-drawn paper signs for the starting points and each route.
function makeSign(kind: Motif) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.scale(2, 2);
  c.lineCap = c.lineJoin = "round";
  function shape(path: string, fill: string, stroke = ink, width = 3) {
    const p = new Path2D(path);
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p); }
  }
  function dot(x: number, y: number, r: number, fill: string) {
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill();
  }
  function face(cat: boolean, second: boolean) {
    if (cat) {
      shape("M27 51 L27 16 L51 31 Q64 28 77 31 L102 16 L101 51 Q118 89 64 90 Q10 89 27 51Z", second ? "#eba846" : cream, ink, 5);
      shape("M35 32 L45 38 L35 44 M94 32 L83 38 L94 44", "#f08b8b", "");
      shape("M52 33 L53 42 M64 32 L64 45 M76 33 L75 42", "", second ? "#ae542b" : "#89829a", 5);
      shape("M17 66 L36 68 M16 77 L34 74 M94 68 L112 65 M93 74 L112 78", "", ink, 3);
      shape("M59 64 L69 64 L64 70Z", pink, "", 0);
      shape("M53 72 Q57 79 64 71 Q71 79 75 72", "");
    } else {
      shape("M62 81 Q82 96 64 106 T68 125", "", cream, 2);
      shape("M64 80 L56 96 L72 96Z", pink);
      for (let flip = 0; flip < 2; flip++) {
        c.save();
        if (flip) { c.translate(128, 0); c.scale(-1, 1); }
        shape("M37 47 C5 7 5 35 20 48 C-3 38 3 62 21 61 C2 75 21 82 34 68Z", pink);
        c.restore();
      }
      shape("M26 61 C21 5 107 3 102 60 C99 94 31 94 26 61Z", second ? gold : "#ff9fbc", ink, 4);
      shape("M39 39 Q45 29 55 28", "", cream, 6);
      shape("M55 64 Q64 75 73 64", "");
    }
    for (const x of [45, 83]) {
      dot(x, 55, 5, ink); dot(x + 1, 53, 1.6, "white");
      if (!cat) dot(x + (x < 64 ? -4 : 4), 65, 4, "#f65d87");
    }
  }
  if (kind === "cat" || kind === "pair" || kind === "twin") {
    if (kind !== "cat") c.scale(.68, .68);
    face(kind !== "twin", false);
    if (kind !== "cat") { c.translate(60, 53); face(kind === "pair", true); }
  } else if (kind === "reforma") face(false, false);
  else if (kind === "activity") {
    dot(64, 59, 53, ink); dot(64, 59, 48, "#6ef1cd");
    shape("M49 35L91 59L49 83Z", ink);
  }
  else {
    dot(64, 59, 53, ink); dot(64, 59, 48, gold);
    if (kind === "taxi") {
      shape("M54 26H74V39H54Z", cream);
      shape("M23 64L35 36H93L105 64V85H23Z", pink, ink, 4);
      shape("M34 58L41 42H87L94 58Z", "#7ce3de");
      shape("M28 86V92H43V86M85 86V92H100V86", ink);
      for (const x of [37, 91]) dot(x, 73, 6, cream);
      shape("M53 74H75", "", ink, 5);
    } else if (kind === "night") {
      shape("M34 94V28", "", ink, 6);
      for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) {
        c.fillStyle = (x + y) % 2 ? cream : ink;
        c.fillRect(37 + x * 15, 30 + y * 15, 15, 15);
      }
      shape("M57 87H93M69 96H85", "", pink, 5);
    } else if (kind === "centro") {
      shape("M31 42 H46 L52 33 H76 L82 42 H97 Q102 42 102 49 V78 Q102 84 96 84 H32 Q26 84 26 78 V49 Q26 42 31 42Z", cream, ink, 4);
      dot(64, 62, 20, ink); dot(64, 62, 15, "#53cdc7"); dot(64, 62, 10, ink); dot(59, 57, 4, cream); dot(92, 51, 4, pink);
    } else {
      shape("M79 53 C116 44 110 82 77 80", "", ink, 9);
      shape("M30 51 H88 L84 76 Q83 91 60 91 Q37 91 35 76Z", "#df4765", ink, 4);
      shape("M34 62 L45 72 L58 62 L71 72 L85 62", "", cream, 4);
      shape("M47 41 C38 32 55 31 47 23 M66 41 C57 32 74 31 66 23", "", ink, 4);
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export function createMarkers(g: Game, activities: readonly MapActivity[], nav: Navigator) {
  const group = new Group();
  group.name = "CDMX · Misiones";
  const maps: Partial<Record<Motif, CanvasTexture>> = {};
  const texture = (kind: Motif) => maps[kind] ??= makeSign(kind);
  const sign = new Sprite(new SpriteMaterial({ map: texture("reforma"), depthWrite: false, depthTest: false, toneMapped: false }));
  const ring = new Mesh(new RingGeometry(.91, 1, 64), new MeshBasicMaterial({
    color: gold, transparent: true, depthWrite: false, toneMapped: false,
  }));
  sign.renderOrder = 110;
  ring.rotation.x = -Math.PI / 2;
  const arch = finishLine();
  group.add(sign, ring, arch);
  group.visible = false;
  g.scene.add(group);

  // An absolutely positioned sibling of the radar canvases inherits hide,
  // resize, and atlas tap behaviour. Keep the radar's last pulse canvas last.
  const radar = document.querySelector<HTMLElement>("#ui .cdmx-radar");
  const layer = document.createElement("span");
  layer.className = "ms-pins";
  layer.setAttribute("aria-hidden", "true");
  layer.hidden = true;
  const pins: HTMLElement[] = [];
  const luz = document.createElement("b");
  luz.hidden = true;
  luz.textContent = "L";
  layer.append(luz);
  radar?.prepend(layer);
  let delay = 0, lastX = NaN, lastZ = NaN, lastHeading = NaN;
  let lastGoal: Point | undefined;
  function position(pin: HTMLElement, point: Point, s: number, c: number, reach: number) {
    const x = point.x - g.focus.x, z = point.z - g.focus.z, square = x*x + z*z;
    const hidden = square > reach * reach;
    if (pin.hidden !== hidden) pin.hidden = hidden;
    if (hidden) return;
    const d = Math.sqrt(square);
    const k = Math.min(39, Math.max(pin === luz ? 14 : 13, d * 54 / 800 * 100 / 136)) / (d || 1);
    const left = Math.round((50 + (s*z-c*x)*k) * 10) / 10 + "%";
    const top = Math.round((d || pin === luz ? 50 - (s*x+c*z)*k : 63) * 10) / 10 + "%";
    if (pin.style.left !== left) pin.style.left = left;
    if (pin.style.top !== top) pin.style.top = top;
  }
  // Idle signs only. Work in the radar canvas's 136 units. Reuse the
  // projection slots and write each DOM position once, after resolving pairs.
  const ui = radar?.closest("#ui");
  const slots: { u: number; v: number; d: number; r: number }[] = [];
  let lastGPS: Point | null = null, lastTouch = false, lastWalk = false;
  function starts(s: number, c: number, gps: Point | null, touch: boolean, walking: boolean) {
    // Include the white outline and leave room for 0.1% rounding.
    const pad = touch ? 8 * 136 / 84 : 9.16;
    const low = 12.5 + pad + .4, high = .39 * 136;
    let tx = Infinity, ty = Infinity, label = Infinity;
    if (gps) {
      const x = gps.x - lastX, z = gps.z - lastZ, d = Math.hypot(x, z);
      const k = d ? Math.min(41, Math.max(17, d * 54 / 800)) / d : 0;
      tx = (s*z - c*x)*k; ty = (-s*x - c*z)*k;
      label = walking || ty > 0 ? -36 : 36;
    }
    for (let i = 0; i < pins.length; i++) {
      const point = i < stories.length ? stories[i].start : activities[i - stories.length].startInfo;
      const x = point.x - lastX, z = point.z - lastZ, square = x*x + z*z;
      const a = slots[i] ??= { u: 0, v: 0, d: 0, r: 0 };
      a.r = 0;
      // The pink GPS dot already represents this start.
      if (square > 900 ** 2 || (gps && gps.x === point.x && gps.z === point.z)) continue;
      a.d = Math.sqrt(square);
      a.u = a.d ? (s*z - c*x) / a.d : 0;
      a.v = a.d ? (-s*x - c*z) / a.d : 1;
      a.r = Math.min(high, Math.max(low, a.d * 54 / 800));
      for (let j = 0; j < i; j++) {
        const b = slots[j];
        if (!b.r || (a.u*a.r - b.u*b.r)**2 + (a.v*a.r - b.v*b.r)**2 >= (pad*2 + .4)**2) continue;
        // Only two current starts can collide. Keep both on their bearings.
        a.r = a.d < b.d ? low : high;
        b.r = a.d < b.d ? high : low;
      }
    }
    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i], a = slots[i];
      if (a.r && gps) {
        // Give the route, its pulse and its distance readout precedence.
        const clear = (r: number) => {
          const u = a.u*r, v = a.v*r;
          if ((u-tx)**2 + (v-ty)**2 < (pad+9.5)**2 ||
            (Math.abs(u) < 28+pad && Math.abs(v-label) < 9+pad)) return false;
          for (let j = 0; j < pins.length; j++) {
            const b = slots[j];
            if (a !== b && b.r && (u-b.u*b.r)**2 + (v-b.v*b.r)**2 < (pad*2+.4)**2) return false;
          }
          return true;
        };
        if (!clear(a.r)) a.r = clear(high) ? high : clear(low) ? low : 0;
      }
      if (pin.hidden !== !a.r) pin.hidden = !a.r;
      if (!a.r) continue;
      const left = Math.round(500 + a.u*a.r*1000/136) / 10 + "%";
      const top = Math.round(500 + a.v*a.r*1000/136) / 10 + "%";
      if (pin.style.left !== left) pin.style.left = left;
      if (pin.style.top !== top) pin.style.top = top;
    }
  }
  function radarPins(dt: number, goal?: Point, rival?: Point) {
    if (!radar || radar.hidden) return;
    const count = stories.length + activities.length;
    const gps = !goal && nav.snapshot.route ? nav.snapshot.destination : null;
    const walking = !!gps && !!nav.snapshot.walkingM, touch = !!ui?.classList.contains("fingers");
    if (!layer.hidden && lastGoal === goal && pins.length === count &&
        lastGPS === gps && lastTouch === touch && lastWalk === walking) {
      if (!goal && lastX === g.focus.x && lastZ === g.focus.z && lastHeading === g.heading) return;
      if ((delay -= dt) > 0 && Math.abs(lastX - g.focus.x) < 4 && Math.abs(lastZ - g.focus.z) < 4) return;
    }
    delay = .05;
    lastGoal = goal;
    lastGPS = gps; lastTouch = touch; lastWalk = walking;
    lastX = g.focus.x; lastZ = g.focus.z; lastHeading = g.heading;
    if (layer.hidden) layer.hidden = false;
    while (pins.length < count) pins.push(layer.appendChild(document.createElement("i")));
    while (pins.length > count) pins.pop()!.remove();
    const s = Math.sin(g.heading), c = Math.cos(g.heading);
    if (rival) position(luz, rival, s, c, Infinity);
    else if (!luz.hidden) luz.hidden = true;
    if (goal) {
      position(pins[0], goal, s, c, 32);
      for (let i = 1; i < count; i++) if (!pins[i].hidden) pins[i].hidden = true;
      return;
    }
    starts(s, c, gps, touch, walking);
  }
  return {
    radarPins,
    rivalHide() { if (!luz.hidden) luz.hidden = true; },
    suspend() {
      group.visible = false;
      if (!layer.hidden) layer.hidden = true;
    },
    finish() {
      group.visible = arch.visible = true;
      ring.visible = false;
      sign.material.opacity = 0;
    },
    hide() { group.visible = false; },
    balloon(x: number, y: number, z: number, size: number, t: number) {
      group.visible = true;
      arch.visible = ring.visible = false;
      sign.material.opacity = 1;
      sign.material.map = texture("reforma");
      sign.material.rotation = .14 * Math.sin(t * 3);
      sign.scale.setScalar(size);
      sign.position.set(x, y, z);
    },
    show(point: Point, kind: Motif, d: number, t: number, radius: number, height?: number, finish = false) {
      const cat = height !== undefined;
      const bounce = Math.sin(t * 2.6);
      group.visible = true;
      arch.visible = finish && d < 210;
      ring.visible = !cat && !arch.visible;
      ring.position.set(point.x, .24, point.z);
      ring.scale.setScalar(radius * (.96 + .04 * bounce));
      ring.material.opacity = .72 + .18 * bounce;
      // A billboard directly over the player can clip through the camera.
      // Keep the ground ring and fade the sign during the final few metres.
      sign.material.opacity = arch.visible && d < 110 ? 0 : cat ? 1 : Math.min(1, Math.max(0, (d - 3) / 5));
      sign.material.map = texture(kind);
      // Signs and postcard stickers stay legible behind trees and traffic.
      sign.material.rotation = .065 * Math.sin(t * 2);
      const scale = cat ? Math.max(1.6, d * .094) : Math.max(2.25, d * .084);
      sign.scale.setScalar(scale);
      sign.position.set(point.x, height ?? 2.7 + scale * .58 + .23 * bounce, point.z);
    },
    dispose() {
      layer.remove();
      group.removeFromParent();
      arch.material.map?.dispose();
      arch.material.dispose();
      arch.geometry.dispose();
      sign.material.dispose();
      ring.material.dispose();
      ring.geometry.dispose();
      for (const map of Object.values(maps)) map.dispose();
    },
  };
}
