// Time of day: sun, sky light, haze, environment map and the shadow box.
import { Color, Matrix4, PMREMGenerator, Vector3, type WebGLCubeRenderTarget } from "three";
import { env, detailedStreets } from "../core/env";
import type { Game, System, TimeOfDay } from "../core/types";
import { createDome, noiseTile } from "./dome";
import { createOutskirts } from "./outskirts";
import { trackRain } from "./wet";
import { CityShade, patchLights, shade } from "./shade";

type V = [number, number, number];
interface Look {
  sun: V; haze: V; hazeSun: V; zenith: V; mid: V; belt: V; glow: V; disc: V; cloudLit: V; cloudAmb: V; cirrus: V; city: V; ground: V; hemiSky: V; hemiGround: V;
  thin: number; tall: number; fall: number; stars: number; mix: number; cover: number; moon: number; night: number; exposure: number; envI: number; shadow: number;
  // Picture.
  lift: V; gain: V; sat: number; contrast: number; bloom: number; knee: number; vignette: number; ao: number;
}
const LOOKS: Record<TimeOfDay, Look & { at: [number, number] }> = {
  // Warm light slips along Reforma below the western cloud bank. The shaded
  // side of the street sees a cooler sky and light bounced off ochre walls.
  atardecer: {
    at: [241, 17], sun: [10.1, 4.74, 1.58], haze: [.49, .30, .31], hazeSun: [1.55, .63, .205],
    zenith: [.032, .077, .21], mid: [.235, .214, .36], belt: [.29, .093, .036], glow: [1.7, .73, .19], disc: [34, 19, 6],
    cloudLit: [1.82, .80, .30], cloudAmb: [.155, .123, .184], cirrus: [1.12, .55, .34],
    city: [.054, .022, .012], ground: [.17, .106, .075], hemiSky: [.92, .96, 1.33], hemiGround: [1.04, .56, .31],
    thin: 1 / 2600, tall: 310, fall: 6.2, stars: 0, mix: 0, cover: .95, moon: 0, night: .155, exposure: 1.02, envI: 1.34, shadow: 1,
    lift: [.005, .005, .009], gain: [1.02, 1., .97], sat: 1.105, contrast: 1.055, bloom: .074, knee: 1.6, vignette: .15, ao: 1.,
  },
  // Blue sky and warm paving meet halfway on a vertical facade. Keep
  // shaded masonry near 40% of its sunlit luminance before tone mapping.
  dia: {
    at: [174, 54], sun: [7.65, 6.88, 5.72], haze: [.34, .65, 1.02], hazeSun: [.69, .84, 1.02],
    zenith: [.021, .095, .33], mid: [.11, .395, .9], belt: [0, 0, 0], glow: [.54, .51, .44], disc: [50, 48, 41],
    cloudLit: [1.84, 1.74, 1.57], cloudAmb: [.21, .34, .59], cirrus: [.82, .94, 1.15],
    city: [0, 0, 0], ground: [.225, .18, .14], hemiSky: [1.92, 2.34, 3.02], hemiGround: [2.64, 2.16, 1.56],
    thin: 1 / 4350, tall: 420, fall: 10, stars: 0, mix: 1, cover: 1, moon: 0, night: 0, exposure: .8, envI: .94, shadow: 1,
    lift: [.004, .006, .009], gain: [1., 1., 1.], sat: 1.025, contrast: 1.018, bloom: .035, knee: 1.9, vignette: .105, ao: 1.,
  },
  // Warm skyglow sits below the blue cloud deck. Keep light in the folds
  // of dark clothes and leave room for the lamps and headlights.
  noche: {
    at: [285, 40], sun: [.25, .405, .72], haze: [.061, .076, .136], hazeSun: [.14, .087, .096],
    zenith: [.004, .009, .033], mid: [.012, .032, .087], belt: [.022, .006, .002], glow: [.02, .04, .078], disc: [4.2, 4.7, 5.4],
    cloudLit: [.038, .061, .107], cloudAmb: [.008, .011, .025], cirrus: [.03, .044, .072],
    city: [.095, .045, .022], ground: [.055, .042, .031], hemiSky: [.145, .23, .42], hemiGround: [.155, .104, .066],
    thin: 1 / 2850, tall: 330, fall: 9, stars: .68, mix: 1, cover: .88, moon: 1, night: 1, exposure: 1.09, envI: 1.08, shadow: .65,
    lift: [.002, .004, .007], gain: [1., 1., .99], sat: 1.035, contrast: 1.01, bloom: .117, knee: .83, vignette: .18, ao: .88,
  },
};
// Keep the existing film curve. Lower the fill from the ground and sky
// before compression so sunlit plaster and covered storefronts separate.
const street: Record<TimeOfDay, Look> = {
  dia: { ...LOOKS.dia, sun: [8.7, 8.25, 7.42], hemiSky: [1.36, 1.68, 2.04], hemiGround: [1.34, 1.22, 1.06],
    haze: [.52,.67,.84], zenith: [.066,.149,.31], mid: [.235,.418,.665], cloudAmb: [.34,.4,.5],
    sat: .83, contrast: 1.065, exposure: .78, envI: .78, lift: [.004,.005,.006], bloom: .021, ao: 1.16 },
  atardecer: { ...LOOKS.atardecer, sun: [8.9,5.47,2.94], hemiSky: [.78,.86,1.09], hemiGround: [.73,.54,.39],
    mid: [.26,.283,.383], cloudLit: [1.62,.94,.54], gain: [1.,1.,1.], sat: .84, contrast: 1.07, exposure: 1.01, bloom: .044, envI: 1.03 },
  noche: { ...LOOKS.noche, sun: [.19,.268,.44], hemiSky: [.138,.18,.27], hemiGround: [.12,.086,.063],
    sat: .85, contrast: 1.035, exposure: 1.12, bloom: .067, knee: 1.12, envI: .91 },
};
// Early sun through the east side of the canopy. Pale gold in the air
// and cool sky in the shadows keep the rider readable on dark asphalt.
const dawn: Look = { ...street.dia, sun: [9.4,6.83,4.25], mid: [.385,.472,.61], haze: [.79,.676,.586],
  hazeSun: [1.29,.96,.65], cloudLit: [1.84,1.59,1.31], cloudAmb: [.33,.354,.453], cover: .84,
  hemiSky: [1.34,1.49,1.75], hemiGround: [1.34,1.07,.81], exposure: .9, thin: 1/2860,
  sat: .97, gain: [1.022,1,.97], bloom: .036, knee: 1.62 };

if (detailedStreets) {
  Object.assign(street.dia, { hemiSky: [1.41,1.65,1.94], hemiGround: [1.48,1.31,1.12], sun: [10.2,9.25,8.05],
    cirrus: [.54,.62,.74], envI: .65, contrast: 1.042, mid: [.19,.31,.49], shadow: 1, sat: .94 });
  Object.assign(dawn, { hemiSky: [1.23,1.45,1.72], hemiGround: [1.29,1.04,.82], sun: [12.15,8.42,4.58],
    cirrus: [.65,.68,.72], envI: .5, mid: [.24,.31,.44], shadow: 1, contrast: 1.055 });
  Object.assign(street.atardecer, { hemiSky: [1.03,.95,1.17], hemiGround: [1.27,.73,.46],
    envI: .92, shadow: 1, exposure: 1.105, sun: [11.5,5.62,2.27], sat: .95, contrast: 1.055 });
  Object.assign(street.noche, { hemiSky: [.09,.145,.27], hemiGround: [.1,.073,.05], envI: .64, sat: .97 });
}
const copy = (l: Look): Look => JSON.parse(JSON.stringify(l));
/** Current values, read by the picture chain every frame. */
/** Paused visits need the requested preset even when the city is mid-transition. */
export function visitLight(time: TimeOfDay) {
  const { night, exposure, envI } = LOOKS[time];
  return { night, exposure, envI, sun: towards(time, new Vector3()) };
}

export const look: Look = copy(LOOKS.atardecer);
const towards = (t: TimeOfDay, out: Vector3) => { const [b, e] = LOOKS[t].at.map((v) => (v * Math.PI) / 180); return out.set(Math.sin(b) * Math.cos(e), Math.sin(e), -Math.cos(b) * Math.cos(e)); };

export async function createAtmosphere(g: Game): Promise<System> {
  const { renderer, scene, sun, sky, camera, quality } = g, small = quality.tier === "low" || quality.mobile;
  const updateWetness = trackRain(scene);
  patchLights(quality.tier !== "low");
  const city = new CityShade(g, quality.tier === "low" ? 8 : quality.tier === "medium" ? 6 : 4), noise = noiseTile();
  const colors = { uZenith: look.zenith, uMid: look.mid, uBelt: look.belt, uGlow: look.glow, uDisc: look.disc, uCloudLit: look.cloudLit, uCloudAmb: look.cloudAmb, uCirrus: look.cirrus, uCityGlow: look.city, uGroundEnv: look.ground };
  const u: Record<string, { value: any }> = Object.fromEntries(Object.keys(colors).map((k) => [k, { value: new Color() }]));
  for (const k of ["uFall", "uStars", "uCloudMix", "uCloudCover", "uMoon"]) u[k] = { value: 0 };
  const [dome, land] = await Promise.all([createDome(renderer, noise, small, u, quality.mobile), createOutskirts(g, noise)]);
  scene.background = null; scene.add(dome.mesh, land.group);

  let pmrem = new PMREMGenerator(renderer), map: WebGLCubeRenderTarget | null = null;
  const reflect = () => { const next = pmrem.fromScene(dome.envScene, 0, 0.1, 10); scene.environment = next.texture; map?.dispose(); map = next; };

  let time: TimeOfDay = LOOKS[g.time] ? g.time : "atardecer", from = copy(look), blend = 1, dim = 1, fromDim = 1, aimed = true, envClock = 0;
  const early = () => g.time === "dia" && !!g.morning;
  let morning = early();
  const direction = (v: Vector3) => morning ? v.set(.879,.438,.19).normalize() : towards(time,v);
  const dir = direction(new Vector3()), fromDir = dir.clone();
  function apply() {
    const c = (k: string, v: V) => (u[k].value as Color).setRGB(...v);
    c("uZenith", look.zenith); c("uMid", look.mid); c("uBelt", look.belt); c("uGlow", look.glow); c("uCloudLit", look.cloudLit); c("uCloudAmb", look.cloudAmb); c("uCirrus", look.cirrus); c("uCityGlow", look.city); c("uGroundEnv", look.ground);
    c("uDisc", look.disc); (u.uDisc.value as Color).multiplyScalar(dim * dim);
    u.uFall.value = look.fall; u.uStars.value = look.stars; u.uCloudMix.value = look.mix; u.uCloudCover.value = look.cover; u.uMoon.value = look.moon;
    env.uNight.value = look.night; env.uHazeFar.value.setRGB(...look.haze); env.uHazeSun.value.setRGB(...look.hazeSun); env.uHazeAmount.value = look.thin; env.uHazeHeight.value = look.tall;
    // uSunColor is the light leaving a white wall that faces the sun.
    env.uSunColor.value.setRGB(...look.sun).multiplyScalar(dim / Math.PI); const top = Math.max(...look.sun); sun.color.setRGB(look.sun[0] / top, look.sun[1] / top, look.sun[2] / top); sun.intensity = top * dim; sun.shadow.intensity = look.shadow;
    sky.color.setRGB(...look.hemiSky); sky.groundColor.setRGB(...look.hemiGround); sky.intensity = 1; scene.environmentIntensity = look.envI; renderer.toneMappingExposure = look.exposure;
  }
  function mixTo(t: number) {
    const to = morning ? dawn : street[time], a = from as any, b = to as any, o = look as any;
    for (const k in a) if (typeof a[k] === "number") o[k] = a[k] + (b[k] - a[k]) * t; else for (let i = 0; i < 3; i++) o[k][i] = a[k][i] + (b[k][i] - a[k][i]) * t;
  }
  mixTo(1); env.uSunDir.value.copy(dir); apply(); reflect(); city.aim(dir);
  function refresh() {
    const rise = early();
    if (!LOOKS[g.time] || (g.time === time && rise === morning)) return;
    morning = rise;
    time = g.time; from = copy(look); blend = 0; envClock = 0; aimed = false;
    fromDir.copy(env.uSunDir.value); fromDim = dim; direction(dir);
  }
  g.on("time", refresh);

  // One shadow box. It moves in whole texels of the light, so edges stay still.
  const cam = sun.shadow.camera, right = new Vector3(), over = new Vector3(), at = new Vector3(), look3 = new Vector3(), inverse = new Matrix4(), Y = new Vector3(0, 1, 0); let radius = 0, near0 = camera.near, shadowWait = 0;
  sun.shadow.radius = 1.05; cam.near = 1; const FAR = 1900; cam.far = FAR;
  const mapSize = () => { if (sun.shadow.mapSize.x !== quality.shadowSize) { sun.shadow.mapSize.setScalar(quality.shadowSize); sun.shadow.map?.dispose(); sun.shadow.map = null; } };
  mapSize();
  g.on("quality", () => { mapSize(); radius = shadowWait = 0; });
  g.on("teleport", () => { shadowWait = 0; });
  g.on("mode", () => { shadowWait = 0; });
  renderer.domElement?.addEventListener("webglcontextlost", () => {
    // Drop the cube faces while their owning context is lost. Disposing
    // them in the first new reflection would delete stale WebGL handles.
    scene.environment = null;
    map?.dispose(); map = null;
    pmrem.dispose();
    sun.shadow.map?.dispose(); sun.shadow.map = null;
  });
  function box() {
    camera.getWorldDirection(look3); const d = env.uSunDir.value, alt = Math.max(0, camera.position.y), free = Math.hypot(camera.position.x - g.focus.x, camera.position.z - g.focus.z) > 60 || alt > 30;
    const want = (detailedStreets ? 45 : quality.shadowRadius) * (free ? (alt > 160 ? 3.5 : alt > 70 ? 2.5 : alt > 30 ? 1.6 : 1) : .8);
    if (want !== radius) { radius = want; cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.updateProjectionMatrix(); const texel = (radius * 2) / quality.shadowSize; sun.shadow.normalBias = 0.012 + texel * 0.42; sun.shadow.bias = -(0.016 + texel * 0.54) / FAR; }
    const flat = Math.hypot(look3.x, look3.z) || 1; let reach = radius * 0.7;
    if (free) reach = Math.max(reach, Math.min(look3.y < -0.02 ? (alt * flat) / -look3.y : 900, radius * 1.05 + alt));
    at.set((free ? camera.position.x : g.focus.x) + (look3.x / flat) * reach, 0, (free ? camera.position.z : g.focus.z) + (look3.z / flat) * reach); if (!free) at.y = g.focus.y;
    right.crossVectors(Y, d).normalize(); over.crossVectors(d, right); const t = (radius * 2) / quality.shadowSize, a = at.dot(right), b = at.dot(over);
    at.addScaledVector(right, Math.round(a / t) * t - a).addScaledVector(over, Math.round(b / t) * t - b);
    sun.position.copy(at).addScaledVector(d, FAR - 420); sun.target.position.copy(at); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun); shade.uShadeFrom.value.copy(inverse.copy(sun.shadow.matrix).invert());
  }
  box();
  return {
    name: "atmosphere",
    async restore(current) {
      shadowWait = 0;
      pmrem = new PMREMGenerator(renderer);
      await dome.rebake().catch((e) => console.warn("sky restore", e));
      if (current()) { reflect(); city.aim(dir); }
    },
    update(dt) {
      updateWetness(dt);
      refresh();
      if (blend < 1) {
        blend = Math.min(1, blend + dt / 1.2); const t = blend * blend * (3 - 2 * blend); mixTo(t);
        // Move the disc and near shadows together, even if another change
        // interrupts a transition. Sweep the distant blocks once at mid-blend.
        env.uSunDir.value.lerpVectors(fromDir, dir, t).normalize();
        dim = fromDim + (1 - fromDim) * t - 1.5 * fromDim * t * (1 - t);
        if (!aimed && blend >= .35) { city.aim(dir); aimed = true; }
        apply(); if ((envClock += dt) > 0.24 || blend === 1) { envClock = 0; reflect(); }
      }
      city.update(dt, blend < 1 ? 2.4 : 1.2); land.update();
      // Far planes need depth precision more than the soles of the shoes do.
      const high = camera.position.y > 28, near = high ? Math.min(2, camera.position.y / 40) : near0; if (!high && camera.near < 0.8) near0 = camera.near;
      if (Math.abs(near - camera.near) > (high ? 0.2 : 1e-3)) { camera.near = near; camera.updateProjectionMatrix(); }
      // Reuse the map and its exact light-space transform as a pair. A
      // changing sun, camera cut or photo must not reuse the previous shot.
      const normal = quality.tier === "low" ? 2 : 1;
      const stride = blend < 1 || g.photo ? 1 : normal + (quality.reuseShadows ? 1 : 0);
      renderer.shadowMap.autoUpdate = stride === 1;
      if (stride === 1 || shadowWait === 0 || !sun.shadow.map) {
        box();
        renderer.shadowMap.needsUpdate = true;
        shadowWait = stride - 1;
      } else shadowWait--;
    },
  };
}
