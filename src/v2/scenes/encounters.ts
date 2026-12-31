import { reducedMotion } from "../../core/camera/boom";
import type { Role } from "../../life/crowd";
import type { Game } from "../../core/types";
import { prefs } from "../../ui/state";
import type { Swarm } from "../../world/furniture-material";
import type { Contact } from "./contacts";
import type { Batch } from "./batch";
import { contactShadows } from "./shadows";
import { signs, stops } from "./stands";
import type { stallActors } from "./actors";

const key = "cdmx-calle-v1";
function savedFlags() {
  // Only accept masks the v1 writer can produce. Bitwise coercion alone
  // would turn a damaged value such as -1 into four completed stops.
  const value = localStorage.getItem(key);
  return value && /^(?:[0-9]|1[0-5])$/.test(value) ? Number(value) : 0;
}

function ease(t: number) {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}

export const within = (x: number, z: number, r: number) => stops.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r);

export function encounters(g: Game, batch: Batch, actors: Awaited<ReturnType<typeof stallActors>>) {
  const shade = contactShadows();
  g.scene.add(shade.mesh);
  let flags = 0,
    active = -1,
    age = 10,
    t = 0,
    dirty = false;
  try {
    flags = savedFlags();
  } catch {
    /* private browsing */
  }
  const action = document.createElement("button");
  action.type = "button";
  action.hidden = true;
  action.style.cssText =
    "position:fixed;bottom:calc(7% + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);color:#fff5dd;background:#14242bef;border:1px solid #ffce77;border-radius:24px;padding:11px 17px;font:600 16px/1.25 system-ui;max-width:80vw;z-index:5;touch-action:manipulation;cursor:pointer";
  if (g.quality.mobile) action.style.bottom = "calc(22% + env(safe-area-inset-bottom))";
  action.dataset.street = "";
  action.setAttribute("aria-live", "polite");
  action.setAttribute("aria-keyshortcuts", "E");
  const dock = document.querySelector("#ui .hud .dock");
  if (dock) {
    action.style.cssText = "touch-action:manipulation";
    action.className = "pill";
  }
  (dock ?? document.body).append(action);
  const close = () => {
    if (!action.hidden) action.hidden = true;
  };
  g.on("mode", close);
  g.on("photo", close);
  g.on("pause", close);
  g.on("teleport", () => {
    active = -1;
    age = 10;
    close();
  });
  const done = () => !!(flags & (1 << active));
  const available = () => {
    if (active < 0 || g.mode !== "walk" || g.paused || g.photo || prefs.modal || g.action) return false;
    const p = stops[active];
    return (
      (g.focus.x - p.x) ** 2 + (g.focus.z - p.z) ** 2 < 3.15 ** 2 &&
      !document.querySelector(
        "#ui > .sheet:not([hidden]), #ui > dialog[open], .cdmx-tour:not([hidden]), .ms:not([hidden]):not([data-state=offer])",
      ) &&
      g.collider.sweep(g.focus.x, g.focus.z, p.x, p.z, g.focus.y + 1.2) === 1
    );
  };
  action.onclick = () => {
    action.blur();
    if (available() && !done()) g.emit("action");
  };
  g.on("action", () => {
    if (!available() || age < 3.5 || done()) return;
    flags |= 1 << active;
    age = 0;
    dirty = true;
    try {
      flags |= savedFlags();
      localStorage.setItem(key, String(flags));
    } catch {
      /* keep in memory */
    }
    (g as Game & { playCue?: (s: "success") => void }).playCue?.("success");
  });
  // Use identical positions for the rig, its contact shadow and its footprint.
  const staff = (i: number) => (i === 1 ? [-1.34, -0.25] : [0.06, -0.82]);
  const guest = (i: number) => [i === 1 ? 1.84 : i === 2 ? 1.56 : -1.56, i === 2 ? -0.51 : 0.22];
  const hasGuest = !g.quality.mobile && g.quality.tier !== "low";
  let cupX = 0, cupY = 0, cupZ = 0;
  function draw(dt: number, enabled: boolean) {
    actors.clear();
    shade.begin();
    if (!enabled) {
      close();
      active = -1;
      return;
    }
    t += dt;
    age += dt;
    const p = g.focus;
    const next = stops.findIndex((s) => (p.x - s.x) ** 2 + (p.z - s.z) ** 2 < 45 ** 2);
    if (next !== active) {
      age = 10;
      active = next;
      dirty = true;
    }
    const i = active;
    if (i < 0) {
      close();
      return;
    }
    const s = stops[i],
      won = done(),
      night = g.time === "noche",
      dusk = g.time === "atardecer";
    const lang = g.lang === "en" ? 1 : 0;
    if ((!won || age < 3.5) && available()) {
      if (action.disabled !== won) action.disabled = won;
      const text = age < 3.5 ? s.reply[lang] : (g.quality.mobile ? "" : "E  ·  ") + s.action[lang];
      if (action.textContent !== text) action.textContent = text;
      if (action.hidden) action.hidden = false;
    } else close();
    const sin = Math.sin(s.a),
      cos = Math.cos(s.a),
      h = g.collider.floor(s.x, s.z, 0.3);
    const put = (id: string, u: number, y: number, v: number, a = 0, w = 1, sy = 1, d = 1, roll = 0) =>
      batch.put(id, s.x + u * cos + v * sin, h + y, s.z - u * sin + v * cos, s.a + a, w, sy, d, 0, roll);
    const calm = reducedMotion();
    const elapsed = won ? (calm ? 10 : age) : 0;
    const k = ease(elapsed / 1.15);
    const react = Math.min(1, elapsed * 5, Math.max(0, 3.4 - elapsed));
    put("cart" + i, 0, 0, 0);
    const shadow = (u: number, v: number, w: number, d: number) =>
      shade.put(s.x + u * cos + v * sin, h, s.z - u * sin + v * cos, s.a, w, d);
    shadow(0, 0, 2.87, 1.54);
    for (const x of [-0.79, 0.79]) shadow(x, i < 2 ? 0.33 : 0.15, 0.68, 0.43);
    if (i === 2) shadow(1.43, 0.24, 1.24, 1.05);
    if (i === 3 && !won) shadow(1.31, 0.37, 1.17, 0.76);
    const sign = signs[i];
    put("board" + i + Number(elapsed > (i === 2 ? 1.86 : 1)), sign.x, sign.y, sign.z);
    const bulbs = night ? 3 : dusk ? 2 : 1;
    if (i === 1 || i === 3) {
      for (let b = 0; b < bulbs; b++)
        put("bulb", (b - (bulbs - 1) / 2) * 0.61, 2.02, i === 1 ? 0.136 : 0.54);
    }
    if (i === 0) {
      const height = dusk ? 4.42 : night ? 3.87 : 4.16;
      const swing = calm ? 0 : Math.sin(t * 1.65);
      const y = height + (2.17 - height) * k + 0.1 * swing;
      const x = 0.53 + (1 - k) * (0.32 + (calm ? 0 : 0.25 * Math.cos(t * 1.11)));
      const end = 1.17 + (1 - k) * (0.65 + 0.13 * swing);
      put("axolotl", x, y, 0.13, 0, 1, 1, 1, 0.09 * swing);
      put("ribbon", x, end, 0.13, 0, 1, y - end - 0.59);
      if (night) put("bulb", -0.61, 1.425, 0.04);
    } else if (i === 1) {
      // Clear the edge of the table before crossing it, then land by the clip.
      const leap = Math.sin(k * Math.PI);
      put("tabby", -0.687, 0.96, 0.19, 0.41 * k + (calm ? 0 : 0.28 * Math.sin(t * 1.2)));
      put("black", 1.32 - 0.575 * k * k, 0.96 * k + 0.7 * leap, 0.24, -0.49 - 0.4 * leap);
      if (won) put("card", 0.425, 1.298 + 0.57 * (1 - k), -0.11 + 0.97 * (1 - k), 0, 1, 1, 1, (1 - k) * 0.43);
    } else if (i === 2) {
      // The fixed crate is part of the counter. Its old slot moves the ladle.
      if (dusk || night) put("bulb", -0.61, 2.2, 0.54);
      if (night) put("bulb", 0.61, 2.2, 0.54);
      const lift = ease(elapsed / 0.3) - ease((elapsed - 1.13) / 0.32);
      const reach = ease((elapsed - 0.17) / 0.25) - ease((elapsed - 0.94) / 0.28);
      const tilt = ease((elapsed - 0.37) / 0.14) - ease((elapsed - 0.84) / 0.14);
      put("ladle", -0.408 - 0.307 * reach, 1.34 + 0.245 * lift, 0.265 * reach, 0, 1, 1, 1, 0.84 * tilt);
      // The same tapered gold strand serves as the short stream of atole.
      if (tilt > 0.65) put("ribbon", -0.79, 1.19, 0.265, 0, 0.64, 0.34, 0.64);
      const serve = ease((elapsed - 0.94) / 1.07);
      cupX = -0.79 + 2.22 * ease(serve);
      cupY = 0.959 + 0.59 * Math.sin(serve * Math.PI);
      cupZ = 0.265 - 0.025 * serve + 0.18 * Math.sin(serve * Math.PI);
      put("cup", cupX, cupY, cupZ);
    } else {
      put("bundle", 1.31 - 0.82 * k * k, 0.005 + 1.056 * k + 0.66 * Math.sin(k * Math.PI), 0.37 - 0.29 * k);
      if (elapsed > 1.06) put("rug", 0.52, 1.089, 0.46, 0, 1, Math.max(0.01, ease((elapsed - 1.06) / 0.68)));
    }
    const person = (slot: number, id: number, u: number, v: number, turn: number, role: Role) => {
      shadow(u, v, 0.79, 0.61);
      actors.show(slot, id, s.x + u * cos + v * sin, s.z - u * sin + v * cos, s.a + turn, role, t + slot, react, elapsed);
    };
    const [u, v] = staff(i),
      [u1, v1] = guest(i);
    const dx = p.x - s.x, dz = p.z - s.z;
    const idle = i === 1 ? 1.06 : i === 2 ? -0.28 : 0;
    const toward = react ? Math.atan2(dx * cos - dz * sin - u, Math.max(0.5, dx * sin + dz * cos - v)) : idle;
    person(0, i, u, v, idle + (toward - idle) * react, i === 2 ? "cook" : i === 0 ? "look" : night ? "wait" : "listen");
    if (hasGuest)
      person(
        1,
        4,
        u1,
        v1,
        i === 1 ? -1.51 : i === 2 ? -0.37 : 1.45,
        i === 1 && !night ? "photo" : i === 2 && won ? "eat" : dusk ? "listen" : "look",
      );
  }
  return {
    draw,
    changed() {
      const v = dirty;
      dirty = false;
      return v;
    },
    contacts(add: Contact) {
      if (active < 0) return;
      const p = stops[active],
        s = Math.sin(p.a),
        c = Math.cos(p.a);
      const person = ([u, v]: number[]) => add(p.x + c * u + s * v, p.z - s * u + c * v, 0.24);
      person(staff(active));
      if (hasGuest) person(guest(active));
      for (const u of [-0.61, 0, 0.61]) add(p.x + c * u, p.z - s * u, 0.431);
      if (active === 2) add(p.x + c * 1.43 + s * 0.24, p.z - s * 1.43 + c * 0.24, 0.349);
      if (active === 3 && !done()) add(p.x + c * 1.31 + s * 0.37, p.z - s * 1.31 + c * 0.37, 0.295);
    },
    light(glow: Swarm, pool: Swarm, steam: Swarm) {
      if (active < 0) return;
      const p = stops[active],
        s = Math.sin(p.a),
        c = Math.cos(p.a),
        h = g.collider.floor(p.x, p.z, 0.3);
      if (active !== 0 || g.time === "noche") {
        const depth = active === 1 ? 0.136 : 0.54;
        const x = p.x + (active === 0 ? -0.61 * c : depth * s),
          z = p.z + (active === 0 ? 0.61 * s : depth * c);
        glow.push(x, h + (active === 0 ? 1.41 : 2.013), z, 0.55, 0.55, 0.35, 0.12, 4);
        pool.push(x, h + 0.022, z, p.a, 3.35, 2.6, 0.1, 4);
      }
      if (active === 2) {
        for (const u of [-0.408, 0.38])
          steam.push(p.x + u * c, h + 1.35, p.z - u * s, 1, 0.28, 0, 0.22, g.time === "dia" ? 0.66 : 1.16);
        if (done() && age > 0.54)
          steam.push(p.x + cupX * c + cupZ * s, h + cupY + 0.26, p.z - cupX * s + cupZ * c, 1, 0.11, 0, 0.11, 0.46);
      }
    },
  };
}
