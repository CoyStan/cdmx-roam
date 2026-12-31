import {
  BackSide, BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshLambertMaterial,
  MeshStandardMaterial, Scene, ShaderMaterial,
} from "three";
import { dress, env } from "../../../core/env";
import { Kit } from "../../../world/furniture-models";
import { plazaTresCulturas } from "../../landmarks/norte_iconos";
import type { VisitOptions } from "../types";

type Light = VisitOptions["time"];

// A distant wash of hills and high broken cloud. Only direction matters, even
// when moving between opposite ends of the model. No sky asset or environment map.
function sky(time: Light) {
  const [horizon, high, lit] = {
    dia: [0xcce5ff, 0x397bc3, 0xfffbf0],
    atardecer: [0xffaf76, 0x434681, 0xffb887],
    noche: [0x584360, 0x111b3c, 0x354069],
  }[time];
  const sky = new Mesh(new BoxGeometry(), new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: {
      horizon: { value: new Color(horizon) }, high: { value: new Color(high) }, lit: { value: new Color(lit) },
      uSunDir: env.uSunDir,
    },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 horizon, high, lit, uSunDir;
      float hash(vec2 v) {
        vec3 p = fract(v.xyx * vec3(.1031, .1137, .0973));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }
      float noise(vec2 v) {
        vec2 p = floor(v), t = smoothstep(0., 1., fract(v));
        return mix(mix(hash(p), hash(p + vec2(1.,0.)), t.x),
                   mix(hash(p + vec2(0.,1.)), hash(p + 1.), t.x), t.y);
      }
      void main() {
        vec3 dir = normalize(ray);
        float y = max(0., dir.y);
        vec2 p = dir.xz / (y + .14) * vec2(2.2, 3.8);
        float n = noise(p) * .56 + noise(p * 2.4) * .29 + noise(p * 6.1) * .15;
        float sun = max(0., dot(dir, uSunDir));
        vec3 col = mix(high, horizon, exp(-y * 4.8));
        col = mix(col, lit * (.9 + .7 * sun), smoothstep(.49,.83,n) * .75 * smoothstep(.05,.2,y));
        col += lit * (.42 * pow(sun, 10.) + .5 * pow(sun, 140.));
        float ridge = .04 + .13 * noise(dir.xz * 6.) + .015 * noise(dir.xz * 70.);
        col = mix(horizon * vec3(.38,.46,.59), col, smoothstep(ridge, ridge + .012, y));
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 2;
  return sky;
}

// One planted backdrop, entirely outside the slab. Low evergreens close the
// gaps between trunks so even the shallowest sightlines meet foliage.
function garden() {
  const k = new Kit();
  let seed = 417;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  for (const sign of [-1, 1]) for (const side of [true, false]) {
    const across = side ? 64 : 50, edge = side ? 50 : 64;
    const box = (y: number, h: number, d: number, color: number) =>
      k.box(side ? 0 : sign * (edge + d / 2), y, side ? sign * (edge + d / 2) : 0,
        side ? 160 : d, h, side ? d : 160, color);
    box(.04, .22, 25, 0x707246);
    box(.55, .8, .54, 0x948576);
    box(.98, .12, .65, 0xcab79e);
    for (let i = -across; i <= across + 3; i += 6) {
      const depth = sign * (edge + 4 + rand() * 6);
      const x = side ? i : depth, z = side ? depth : i;
      const h = 4.4 + rand() * 5.5, r = 3.1 + rand() * 1.8;
      const leaf = rand() < .14 ? [0x664e78, 0x9471b8, 0xb68dd0] : [0x284b40, 0x4e7249, 0x83a652];
      k.ball(x, 1.5, z, 4.8, 6, 3, 0x314c34, .46);
      k.pipe([[x, .12, z], [x, h, z]], .36, .2, 5, 0x513f33);
      for (let j = 0; j < 5; j++) {
        const a = j * 2.4, offset = j === 4 ? .25 : r * .62;
        k.ball(x + offset * Math.sin(a), h + j * .59, z + offset * Math.cos(a),
          r * (.72 + rand() * .27), 6, 3, leaf[j >> 1], .63 + rand() * .25);
      }
    }
  }
  const material = dress(new MeshLambertMaterial(), "tlatelolco-garden", shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>",
      "#include <common>\nattribute vec4 tone; varying vec3 tint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntint = tone.rgb * tone.rgb;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>",
      "#include <common>\nvarying vec3 tint;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = tint;");
  });
  return new Mesh(k.geometry(), material);
}

// The isolated scene has no city shadow atlas or reflected sky. Keep the
// landmark's own stone courses, night lighting and window grid, adding local
// contact shade, paving joints and reflected light only to this instance.
function finish(material: MeshStandardMaterial) {
  const base = material.onBeforeCompile;
  material.customProgramCacheKey = () => "tlatelolco-plaza";
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <alphamap_fragment>", `
      #include <alphamap_fragment>
      if (vSurface == 8.) {
        vec2 p = vLocal.xz;
        vec2 slab = p * vec2(.63, .96);
        vec2 fw = max(fwidth(slab), vec2(.001));
        vec2 seam = smoothstep(vec2(.48) - fw, vec2(.5) + fw, abs(fract(slab) - .5));
        float fade = 1. - smoothstep(.08,.65,max(fw.x,fw.y));
        diffuseColor.rgb *= 1. + fade * (.09 * (norteHash(floor(slab)) - .5) - .27 * max(seam.x, seam.y));
        float row = abs(p.y - 13.) - 5.;
        float dx = p.x - clamp(floor((p.x - 2.)/16. + .5),-3.,3.)*16.;
        vec2 bench = max(abs(vec2(dx - 5.,row)) - vec2(2.,.47), 0.);
        float shade = min(length(bench), length(vec2(dx,row)));
        diffuseColor.rgb *= .48 + .52 * smoothstep(.0,1.45,shade);
      } else if (vSurface == 7.) {
        glow += mix(vec3(.047,.14,.175), vec3(.2,.32,.43), y / 96.) * (1. - .91 * uNight);
      } else if (vSurface == 9.) {
        diffuseColor.rgb *= .64 + .36 * smoothstep(.42,1.6,y);
      }`);
  };
}

export function buildScene(time: Light) {
  const scene = new Scene();
  const { id, name, lat, lon, build } = plazaTresCulturas;
  scene.userData = { id, name, lat, lon };
  const { group } = build({ Group, Mesh, MeshStandardMaterial });
  const plaza = group.children[0] as Mesh<ReturnType<Kit["geometry"]>, MeshStandardMaterial>;
  finish(plaza.material);
  const trees = garden(), dome = sky(time);
  trees.rotation.y = plaza.rotation.y;
  const sun = new DirectionalLight(), fill = new HemisphereLight();
  sun.position.set(-.76, .87, .59);
  if (time === "dia") {
    sun.color.setRGB(6.6, 5.74, 4.4);
    fill.color.setRGB(1.68, 2.15, 3.05);
    fill.groundColor.setRGB(2.25, 1.78, 1.51);
  } else if (time === "atardecer") {
    sun.position.y = .38;
    sun.color.setRGB(7.9, 3.5, 1.38);
    fill.color.setRGB(1.12, 1.28, 2.1);
    fill.groundColor.setRGB(1.35, .8, .56);
  } else {
    sun.color.setRGB(.34, .55, .95);
    fill.color.setRGB(.26, .39, .66);
    fill.groundColor.setRGB(.24, .18, .16);
  }
  scene.add(group, trees, dome, sun, fill);
  return {
    scene, plaza,
    dispose() {
      for (const mesh of [plaza, trees, dome]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      scene.clear();
    },
  };
}
