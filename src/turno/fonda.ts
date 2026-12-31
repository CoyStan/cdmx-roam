import {
  BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, MathUtils, Mesh, MeshBasicMaterial, Sphere, SRGBColorSpace, Vector3,
} from "three";
import { asset } from "../core/asset";
import { reducedMotion } from "../core/camera/boom";
import type { Game } from "../core/types";
import { cityCrowd, turnoSlot } from "../life/city-crowd";
import { linear } from "../life/people";
import { contactShadows } from "../v2/scenes/shadows";
import { furnitureMaterial, jets } from "../world/furniture-material";
import { fondaGeometry } from "./fonda-model";
import { cartContacts, FONDA, fromCart } from "./fonda-site";

const { smoothstep } = MathUtils;
function pulse(t: number, peak: number, end: number) {
  return smoothstep(t, 0, peak) * (1 - smoothstep(t, peak, end));
}

// Game listeners outlive the block. Keep just one pair per city and no
// reference to a streamed-out cook, mesh or input handler.
type Signal = "jump" | "horn";
const bells = new WeakMap<Game, { signal?: Signal }>();
function counterBell(g: Game) {
  const existing = bells.get(g);
  if (existing) return existing;
  const here: { signal?: Signal } = {};
  bells.set(g, here);
  g.on("jump", () => { if (g.mode === "walk" && !g.paused) here.signal = "jump"; });
  g.on("horn", down => { if (down && g.mode === "drive" && !g.paused) here.signal = "horn"; });
  return here;
}

function visitor(g: Game, busy?: () => boolean) {
  const bell = counterBell(g);
  bell.signal = undefined;
  const s = Math.sin(FONDA.heading), c = Math.cos(FONDA.heading);
  let greeted = false, dwell = 0;
  const visit = { hello: Infinity, laugh: Infinity, horn: false, update };
  function update(dt: number, opening: boolean) {
    const signal = bell.signal;
    bell.signal = undefined;
    const x = g.focus.x - FONDA.x, z = g.focus.z - FONDA.z;
    const d2 = x*x + z*z, front = x*s + z*c, walking = g.mode === "walk";
    if (d2 > (walking ? 5.6**2 : 10**2)) greeted = false;
    // A cut to the viewfinder owns even its first, zero-duration frame.
    // The host's activity checks are installed after the cart at boot.
    if (d2 > 10**2 || (!walking && g.mode !== "drive") || opening || g.missionDrive || g.handoff ||
        g.photo || g.audienceSpace || g.portraitSpace || (dt > 0 && !g.paused && busy?.())) {
      dwell = 0;
      visit.hello = visit.laugh = Infinity;
      return;
    }
    if (dt <= 0 || g.paused) return;
    visit.hello += dt;
    visit.laugh += dt;
    // Only the customer side. A slow approach on foot counts, but a
    // passing runner or a car rounding the corner doesn't.
    const close = front > .8 && d2 < (walking ? 3.5**2 : 7.5**2);
    if (signal && close && visit.laugh > 4 && (walking ? signal === "jump" : signal === "horn" && g.speed < 4)) {
      visit.laugh = 0;
      visit.horn = signal === "horn";
      greeted = true;
    }
    if (greeted) return;
    const approaching = close && walking && g.speed < 2 && Math.cos(g.heading - FONDA.heading) < -.6;
    dwell = close && (g.speed < .55 || approaching) ? dwell + dt : 0;
    if (dwell >= .3) {
      visit.hello = 0;
      greeted = true;
    }
  }
  return visit;
}

function lettering() {
  // One atlas for the cloth banner and the enamel menu facing the kerb.
  // Paint a fallback so the first frame never shows a blank rectangle.
  const sheet = document.createElement("canvas");
  sheet.width = 640;
  sheet.height = 320;
  const ctx = sheet.getContext("2d")!;
  ctx.textAlign = "center";
  ctx.fillStyle = "#881626";
  ctx.fillRect(0, 0, 640, 160);
  ctx.fillStyle = "#fff1ce";
  ctx.font = "bold italic 80px serif";
  ctx.fillText("Fonda La Roma", 320, 103, 580);
  ctx.fillStyle = "#10433e";
  ctx.fillRect(0, 160, 640, 160);
  ctx.fillStyle = "#ffd062";
  ctx.font = 'italic 700 86px Turno, "Barlow Condensed", sans-serif';
  ctx.fillText("CHILAQUILES", 320, 249, 565);
  ctx.fillStyle = "#fff4d5";
  ctx.font = '600 38px "Barlow Condensed", sans-serif';
  ctx.fillText("VERDES  •  ROJOS  •  CAFÉ DE OLLA", 320, 296, 545);

  const map = new CanvasTexture(sheet);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const image = new Image();
  image.decoding = "async";
  image.onload = () => {
    ctx.drawImage(image, 0, 0, 640, 160);
    map.needsUpdate = true;
  };
  image.src = asset("ui/fonda.webp");
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([
    -1.8, 1.97, 1.009, 1.8, 1.97, 1.009, 1.8, 2.87, 1.009, -1.8, 2.87, 1.009,
    -1.32, .21, .735, 1.32, .21, .735, 1.32, .79, .735, -1.32, .79, .735,
  ], 3));
  geometry.setAttribute("uv", new Float32BufferAttribute([
    0, .506, 1, .506, 1, 1, 0, 1,
    0, 0, 1, 0, 1, .494, 0, .494,
  ], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const panel = new Mesh(geometry, new MeshBasicMaterial({ map, color: 0xfff2dc }));
  return {
    panel,
    dispose() {
      image.onload = null;
      panel.material.dispose();
      geometry.dispose();
      map.dispose();
    },
  };
}

function kitchenSteam(y: number, small: boolean) {
  const steam = jets(8);
  const { mesh, b } = steam;
  // Jet billboards expand along camera left and up. Mirror their local X
  // once so the quads face the lens, retaining the city's single-sided shader.
  mesh.geometry.scale(-1, 1, 1);
  mesh.geometry.boundingSphere = new Sphere(new Vector3(FONDA.x, y + 1.48, FONDA.z), 1);
  mesh.frustumCulled = true;
  // Warm highlights under the awning, independent of the shared sky colour.
  // Only this material's reference is replaced. Other stalls keep their light.
  const uniforms = mesh.material.uniforms;
  uniforms.uHazeFar = { value: new Color(1.36, 1.34, 1.27) };
  if (reducedMotion()) uniforms.uTime = { value: 2.3 };

  // Keep the café low below Beto's chin. Paired narrow tendrils at the sides
  // of the cazuela leave a gap around the ladle even at the crest of a puff.
  function wisp(u: number, height: number, coffee = false) {
    const p = coffee ? fromCart(.075 + u, .455) : fromCart(-.348 + u, .402);
    steam.push(p.x, y + (coffee ? 1.264 : 1.119), p.z, 1, .028, 0, .028, height);
  }
  steam.begin();
  wisp(-.095, .54);
  wisp(.094, .43);
  wisp(.034, .238, true);
  wisp(-.064, .45);
  wisp(-.026, .19, true);
  // Extra wisps only in Vera's close-ups, still one draw on either tier.
  wisp(.072, .38);
  wisp(-.109, .49);
  wisp(.055, .215, true);
  steam.end();
  const heights = b.slice();
  let last = -1;
  function update(distanceSq: number, visit: ReturnType<typeof visitor>, puff?: number) {
    mesh.visible = distanceSq < 27*27;
    if (!mesh.visible) return;
    const portrait = puff !== undefined;
    mesh.geometry.instanceCount = portrait ? steam.count : small || distanceSq > 12*12 ? 3 : 5;
    // The photographed plume rises on the same 4.5 s beat as the shutter
    // meter. Save attribute uploads once the rider leaves the viewfinder.
    const scale = portrait ? .29 + .71*puff*puff : .78;
    const t = visit.laugh;
    const echo = !portrait && t < 1.08 && t > (visit.horn ? .12 : .24) && !reducedMotion();
    if (scale === last && !echo) return;
    for (let i = 3; i < b.length; i += 4) b[i] = heights[i]*scale;
    if (echo) {
      // One puff as the visitor lands, two beats in reply to a beep.
      // Only touch the two pot wisps present on both tiers.
      const left = visit.horn ? pulse(t - .12, .2, .58) : pulse(t - .24, .23, .79);
      const right = visit.horn ? pulse(t - .46, .2, .62) : left;
      b[3] += heights[3] * .54 * left;
      b[7] += heights[7] * .65 * right;
    }
    mesh.geometry.getAttribute("aB").needsUpdate = true;
    last = echo ? -1 : scale;
  }
  return { mesh, update };
}

export function createFonda(g: Game, prepareProp?: (mesh: Mesh) => void, busy?: () => boolean) {
  const { x, z, heading } = FONDA, y = g.collider.floor(x, z, .3);
  const cart = new Mesh(fondaGeometry(), furnitureMaterial());
  cart.position.set(x, y, z);
  cart.rotation.y = heading;
  cart.name = "Fonda La Roma";
  const small = g.quality.mobile || g.quality.tier === "low";
  cart.castShadow = !small;
  cart.receiveShadow = true;
  const sign = lettering();
  cart.add(sign.panel);
  prepareProp?.(cart);

  const shade = contactShadows(), steam = kitchenSteam(y, small);
  const cook = fromCart(-.13, -.21);
  const counter = fromCart(0, .42), flowers = fromCart(1.4, .897);
  shade.begin();
  shade.put(counter.x, y, counter.z, heading, 4.12, 1.53);
  shade.put(cook.x, y, cook.z, heading, .86, .74);
  shade.put(flowers.x, y, flowers.z, heading, .74, .56);
  // The cart stays in the world for missed turns. Once the player rides
  // away the two world-space effects can drop out with the rest of it.
  shade.mesh.computeBoundingSphere();
  shade.mesh.frustumCulled = true;
  g.scene.add(cart, shade.mesh, steam.mesh);
  const contacts = cartContacts(g), visit = visitor(g, busy);

  const slot = turnoSlot(g, "cook");
  let vendor: Awaited<ReturnType<typeof cityCrowd>> | undefined;
  let age = 3, disposed = false, who = -1;
  let previous: Game["missionDrive"];
  cityCrowd(g).then(crowd => {
    if (disposed) return;
    who = crowd.bodies.findIndex(b => b.id === "taquero");
    if (who < 0) return;
    crowd.dress(slot, who, linear(0xf0c458), linear(0x183333), linear(0xac4338), 0);
    vendor = crowd;
    update(0);
  }, () => { /* The stand can open even if the optional pedestrian pack failed. */ });

  function update(dt: number) {
    if (disposed) return;
    if (g.missionDrive?.kind === "turno" && previous !== g.missionDrive) age = 0;
    previous = g.missionDrive;
    age += dt;
    contacts.update();
    const dx = g.camera.position.x - cook.x, dz = g.camera.position.z - cook.z;
    const d2 = dx*dx + dz*dz;
    shade.mesh.visible = d2 < 33*33;
    visit.update(dt, age < 2.27);
    steam.update(d2, visit, g.portraitSpace?.steam);
    if (!vendor) return;
    if (d2 > 39*39 || d2 < .85) {
      vendor.mesh.setVisibleAt(slot, false);
      return;
    }
    // A quick goodbye to the rider, then back to the next order.
    const t = Math.max(0, Math.min(1, (2.27 - age) / .76));
    const wave = vendor.clip(who, "wave");
    let gesture: "wave" | "laugh" = "wave";
    let greeting = g.portraitSpace?.wave ?? t*t*(3 - 2*t);
    let frame = g.portraitSpace?.wave !== undefined ? wave.n * (.43 + .14 * Math.sin(age * 6)) : Math.min(wave.n, age * wave.fps);
    // Give a hand already in the air time to come down. The laugh clip
    // brings it back to his chest, then lifts his shoulders on the beat.
    const { hello, laugh, horn } = visit;
    if (laugh >= .2 && laugh < 1.6) {
      gesture = "laugh";
      const breath = reducedMotion() ? 0 : pulse(laugh - .42, .17, .48) + (horn ? .85*pulse(laugh - .74, .17, .49) : 0);
      frame = vendor.clip(who, gesture).n * (.75*smoothstep(laugh, .2, .47) + .25*breath);
      greeting = smoothstep(laugh, .2, .51) * (1 - smoothstep(laugh, 1.08, 1.6));
    } else if (hello < 1.6) {
      const calm = reducedMotion();
      frame = wave.n * (calm ? .35 : hello / 1.6);
      greeting = smoothstep(hello, 0, calm ? .55 : .34) * (1 - smoothstep(hello, 1.08, 1.6));
      if (laugh < .2) greeting *= 1 - smoothstep(laugh, 0, .2);
    }
    vendor.pose(slot, "cook", age * vendor.clip(who, "cook").fps, gesture, frame, greeting);
    vendor.place(slot, cook.x, y, cook.z, heading - .17 + .19*greeting,
      vendor.bodies[who].scale, d2 > 19*19 ? 2 : small && !g.portraitSpace ? 1 : 0, true);
    vendor.flush();
  }
  return {
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      contacts.dispose();
      vendor?.mesh.setVisibleAt(slot, false);
      g.scene.remove(cart, shade.mesh, steam.mesh);
      sign.dispose();
      shade.mesh.dispose();
      for (const mesh of [cart, shade.mesh, steam.mesh]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
