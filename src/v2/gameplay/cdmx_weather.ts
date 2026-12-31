// Install after the atmosphere and camera systems with systems.push(createCdmxWeather(context)).
import {
  Color, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial,
} from "three";
import type { Game } from "../../core/types";
import { reducedMotion } from "../../core/camera/boom";
import type { V2BuildContext } from "../types";

const labels = {
  clear: { es: "Despejado", en: "Clear skies", accent: "#94e6d8" },
  rain: { es: "Lluvia de Tarde CDMX", en: "CDMX Afternoon Rain", accent: "#95cdff" },
  haze: { es: "Bruma Volcánica · Hora Dorada", en: "Volcanic Haze · Golden Hour", accent: "#ffc567" },
};
export type CdmxWeatherMode = keyof typeof labels;
const DROPS = 900, MOTES = 360;

// The pause panel is built before the weather system. Resolve the live
// controller when settings open so G and touch always share one mode.
const controllers = new WeakMap<Game, Pick<ReturnType<typeof createCdmxWeather>, "getMode" | "setMode">>();
export const weatherFor = (game: Game) => controllers.get(game);

// One static quad and a seed per instance. Whole trips through the volume per
// 128 s keep the clock wrap seamless, even after hours on the road.
function createParticles() {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0,
  ], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = new Float32Array(DROPS * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  geometry.setAttribute("seed", new InstancedBufferAttribute(seeds, 4));

  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { phase: { value: 0 }, rain: { value: true }, strength: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float phase, strength;
      uniform bool rain;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vec3 span = vec3(24., 16., 24.);
        float size = seed.w;
        float wave = 6.2831853 * (phase * (9. + floor(size * 8.)) + seed.y);
        vec3 travel = rain
          ? vec3(12., -86. - floor(size * 45.), 5.) * phase
          : vec3(2., 1., -1.) * phase + .026 * sin(vec3(wave, wave + 2., wave + 4.));
        // Subtract the eye before wrapping, so particles stay anchored in
        // world space through turns, driving, elevation changes and teleports.
        vec3 q = fract(seed.xyz + travel - cameraPosition / span) - .5;
        vec3 p = mat3(viewMatrix) * (q * span);
        float edge = max(max(abs(q.x), abs(q.y)), abs(q.z));
        vAlpha = strength * smoothstep(.85, 2.8, -p.z) * (1. - smoothstep(.36, .5, edge));
        vUv = position.xy;
        if (rain) {
          vec3 tail = mat3(viewMatrix) * vec3(-.17, 1., -.07);
          vec2 side = vec2(tail.y, -tail.x) / max(length(tail.xy), .001);
          p += tail * position.y * (.19 + .27 * size);
          p.xy += side * position.x * (.006 + .0012 * abs(p.z));
          vAlpha *= .33 + .32 * size;
        } else {
          p.xy += position.xy * (.013 + .036 * size * size);
          vAlpha *= (.65 + .35 * sin(wave * 2.)) * (.4 + .6 * size);
        }
        gl_Position = projectionMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform bool rain;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        if (rain) {
          float streak = (1. - smoothstep(.1, 1., abs(vUv.x))) * (1. - vUv.y * vUv.y);
          gl_FragColor = vec4(.64, .81, 1., vAlpha * streak * (.78 - .22 * vUv.y));
        } else {
          float r2 = dot(vUv, vUv);
          float core = 1. - smoothstep(0., .16, r2);
          float halo = 1. - smoothstep(0., 1., r2);
          gl_FragColor = vec4(2.6, 1.32 + core * .6, .25 + core * .45, vAlpha * (.65 * core + .35 * halo));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = "CDMX weather";
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  return mesh;
}

// The dome and dressed city materials share the same haze. Tint only during
// the main scene pass so time-of-day blends and reflection captures always
// see their own original values. No new lights, shadow passes or scene fog.
function createTint({ game, env }: V2BuildContext) {
  const { scene, sun, sky } = game;
  const dome = scene.getObjectByName("sky");
  const colors = dome instanceof Mesh && dome.material instanceof ShaderMaterial
    ? dome.material.uniforms : undefined;
  const layers: { color: Color; base: Color; rain: Color; haze: Color; overcast?: Color }[] = [];
  function layer(color: Color | undefined, rain: Color, haze: Color, overcast?: Color) {
    if (color?.isColor) layers.push({ color, base: new Color(), rain, haze, overcast });
  }
  const cool = new Color(.48, .65, .85), rose = new Color(1.4, .82, .98);
  const cloud = new Color(.26, .38, .55), amber = new Color(1.26, .82, .53);
  layer(colors?.uZenith?.value, cool, rose, new Color(.065, .079, .1));
  layer(colors?.uMid?.value, cool, rose, new Color(.145, .157, .175));
  layer(colors?.uCloudLit?.value, cloud, amber, new Color(.13, .15, .17));
  layer(colors?.uCloudAmb?.value, cool, rose, new Color(.055, .065, .08));
  layer(colors?.uGlow?.value, cloud, amber, new Color(.015, .017, .02));
  layer(colors?.uDisc?.value, new Color(.02, .03, .045), amber, new Color(.04, .045, .05));
  layer(sky.color, new Color(.78, .88, .98), new Color(1.12, .9, .96), new Color(1.1, 1.25, 1.4));
  const white = new Color(1, 1, 1);
  layer(colors?.uCirrus?.value, white, white, new Color(.15, .17, .19));
  layer(sky.groundColor, white, white, new Color(.98, .96, .94));
  const direct = new Color(.43, .54, .69), honey = new Color(1.08, .83, .62);
  layer(sun.color, direct, honey, new Color(.103, .117, .13));
  layer(env.uSunColor.value, direct, honey, new Color(.24, .27, .3));

  const far = env.uHazeFar.value, horizon = env.uHazeSun.value;
  const oldFar = new Color(), oldHorizon = new Color(), target = new Color();
  const roseMist = new Color(.72, .28, .46), blueMist = new Color(.19, .26, .36);
  const sunset = new Color(1.52, .63, .19), overcast = new Color(.34, .41, .53);
  const tint = { storm: 0, strength: 0, flash: 0, dispose };
  let amount = 0, shadow = 0, applied = false;
  function restore() {
    if (!applied) return;
    for (let i = 0; i < layers.length; i++) layers[i].color.copy(layers[i].base);
    far.copy(oldFar);
    horizon.copy(oldHorizon);
    env.uHazeAmount.value = amount;
    sun.shadow.intensity = shadow;
    applied = false;
  }

  const before = scene.onBeforeRender, after = scene.onAfterRender;
  const begin: typeof before = (renderer, world, camera, geometry, material, group) => {
    before.call(scene, renderer, world, camera, geometry, material, group);
    if (camera !== game.camera || applied) return;
    const { storm, strength, flash } = tint;
    applied = true;
    // Replace the blue daylight gradient under storm cloud. The evening
    // and night palettes already include the lower sun and street lights.
    const daylightRain = storm * strength * Math.max(0, 1 - env.uNight.value * 6.45);
    shadow = sun.shadow.intensity;
    sun.shadow.intensity *= 1 - .68 * daylightRain;
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      l.base.copy(l.color);
      l.color.copy(l.haze).lerp(l.rain, storm).multiply(l.base).lerp(l.base, 1 - strength);
      if (l.overcast) l.color.lerp(l.overcast, daylightRain);
    }
    oldFar.copy(far);
    oldHorizon.copy(horizon);
    amount = env.uHazeAmount.value;
    env.uHazeAmount.value += strength * (.00024 + .00028 * storm);
    const light = 1 - .83 * env.uNight.value;
    far.lerp(target.copy(roseMist).lerp(blueMist, storm).multiplyScalar(light), .74 * strength);
    horizon.lerp(target.copy(sunset).lerp(overcast, storm).multiplyScalar(light), .86 * strength);
    // The dome's directional gradient carries the distant sheet flash.
    if (flash > 0) {
      target.setRGB(.46, .55, .74).multiplyScalar(flash);
      horizon.add(target);
      far.add(target.multiplyScalar(.17));
    }
  };
  const end: typeof after = (renderer, world, camera, geometry, material, group) => {
    if (camera === game.camera) restore();
    after.call(scene, renderer, world, camera, geometry, material, group);
  };
  scene.onBeforeRender = begin;
  scene.onAfterRender = end;
  function dispose() {
    restore();
    if (scene.onBeforeRender === begin) scene.onBeforeRender = before;
    if (scene.onAfterRender === end) scene.onAfterRender = after;
  }
  return tint;
}

function createToast() {
  if (typeof document === "undefined") return;
  const el = document.createElement("div"), key = document.createElement("kbd"), text = document.createElement("span");
  el.setAttribute("role", "status");
  el.style.cssText = `position:fixed;top:calc(var(--t,0px) + 94px);left:50%;transform:translateX(-50%);
    display:flex;align-items:center;gap:10px;max-width:92vw;width:max-content;padding:8px 17px 8px 10px;
    border-radius:40px;background:rgba(13,17,28,.83);border:1px solid var(--edge,#ffffff26);
    font:600 17px/1.2 "Barlow Condensed",sans-serif;color:var(--cream,#fff);pointer-events:none;
    box-shadow:0 4px 18px #10141f33;opacity:0;transition:opacity .16s`;
  key.textContent = "G";
  key.setAttribute("aria-hidden", "true");
  el.append(key, text);
  (document.querySelector("#ui .hud") ?? document.body).append(el);
  let timer: number | undefined;
  return {
    show(mode: CdmxWeatherMode, lang: Game["lang"]) {
      key.style.color = labels[mode].accent;
      text.textContent = labels[mode][lang];
      el.style.opacity = "1";
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { el.style.opacity = "0"; }, 2500);
    },
    dispose() { window.clearTimeout(timer); el.remove(); },
  };
}

export function createCdmxWeather(context: V2BuildContext) {
  const { game } = context;
  let mode: CdmxWeatherMode = "clear", disposed = false;
  let particles: ReturnType<typeof createParticles> | undefined;
  let tint: ReturnType<typeof createTint> | undefined;
  let toast: ReturnType<typeof createToast>;
  let phase = 0, untilFlash = 0;

  function setMode(next: CdmxWeatherMode) {
    if (disposed || next === mode) return;
    mode = next;
    if (mode === "clear") {
      particles?.removeFromParent();
      tint?.dispose();
      tint = undefined;
      return;
    }
    particles ??= createParticles();
    tint ??= createTint(context);
    const rain = mode === "rain";
    if (!tint.strength) tint.storm = rain ? 1 : 0;
    tint.flash = 0;
    untilFlash = 6 + Math.random() * 5;
    particles.geometry.instanceCount = rain ? DROPS : MOTES;
    particles.material.uniforms.rain.value = rain;
    particles.material.uniforms.strength.value = 0;
    particles.position.copy(game.camera.position);
    if (!particles.parent) game.scene.add(particles);
  }

  function cycleWeather() {
    if (disposed) return;
    setMode(mode === "clear" ? "rain" : mode === "rain" ? "haze" : "clear");
    toast ??= createToast();
    toast?.show(mode, game.lang);
  }

  // Capture plain G before the atlas shortcut. Shift+G still opens the atlas.
  function onKey(e: KeyboardEvent) {
    if (e.code !== "KeyG" || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.isComposing ||
        e.defaultPrevented || game.mode === "title" || game.paused) return;
    const target = e.target as HTMLElement | null;
    if (target?.isContentEditable || target?.matches?.("input, textarea, select") ||
        target?.closest?.('[role="dialog"]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) cycleWeather();
  }
  if (typeof window !== "undefined") window.addEventListener("keydown", onKey, true);

  function update(dt: number, state: Game | V2BuildContext = game) {
    if (!tint || !particles) return;
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    phase = (phase + step / 128) % 1;
    const camera = "game" in state ? state.game.camera : state.camera;
    particles.position.copy(camera.position);
    const uniforms = particles.material.uniforms;
    uniforms.phase.value = phase;
    tint.strength = Math.min(1, tint.strength + step * 1.6);
    uniforms.strength.value = Math.min(1, uniforms.strength.value + step * 2.5);
    tint.storm += ((mode === "rain" ? 1 : 0) - tint.storm) * (1 - Math.exp(-5 * step));
    if (mode === "rain") {
      untilFlash -= step;
      if (untilFlash < -.65) untilFlash = 10 + Math.random() * 15;
      const t = Math.max(0, -untilFlash);
      tint.flash = reducedMotion() ? 0 : Math.min(1, t * 12) * Math.exp(-5 * t);
    }
  }

  const controller = {
    name: "cdmxWeather", update, cycleWeather, setMode, getMode: () => mode,
    getFlash: () => tint?.flash ?? 0,
    dispose() {
      if (disposed) return;
      setMode("clear");
      disposed = true;
      if (controllers.get(game) === controller) controllers.delete(game);
      if (typeof window !== "undefined") window.removeEventListener("keydown", onKey, true);
      toast?.dispose();
      particles?.geometry.dispose();
      particles?.material.dispose();
      particles = toast = undefined;
    },
  };
  controllers.set(game, controller);
  return controller;
}
