import { Color, MeshStandardMaterial, type Vector2, type Vector3 } from "three";
import { dress } from "../../../core/env";
import { landingWater } from "../../landmarks/sur_iconos";
import type { VisitOptions } from "../types";

// Shade the near bank, moving hull, water, and distant silhouettes in the
// same pass. Project simple colour bands onto the ripples instead of rendering
// a second copy of the landing into a reflection target.
export function landingPaint(eye: Vector3, motion: Vector2, time: VisitOptions["time"]) {
  const [horizon, zenith] = {
    dia: [0xffefd4, 0x448bdf], atardecer: [0xff9f60, 0x565392], noche: [0x45547a, 0x0d1539],
  }[time];
  return dress(new MeshStandardMaterial(), "xochimilco", s => {
    Object.assign(s.uniforms, {
      uEye: { value: eye }, uTrip: { value: motion },
      uHorizon: { value: new Color(horizon) }, uZenith: { value: new Color(zenith) },
    });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 tone;
      uniform float uTime;
      varying vec3 vPaint, vLocal;
      flat varying float vSurface;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vPaint = tone.rgb * tone.rgb;
        vLocal = position;
        vSurface = floor(tone.a * 255. + .5);
        if (vSurface >= 13.) {
          float t = uTime * .52 + vSurface;
          transformed += vec3(.087 * sin(t), .009 * cos(t * 3.), .046 * cos(t * 1.7));
        }`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      uniform vec3 uEye, uHorizon, uZenith;
      uniform vec2 uTrip;
      varying vec3 vPaint, vLocal;
      flat varying float vSurface;
      // Relative to the nearest boat centre. The moving scow is in lane four.
      vec2 berth(vec2 p) {
        float i = clamp(floor(p.x * .2) + 3., 0., 5.);
        return p - vec2(5.*i - 12.5, -2.3 + .52 * sin(i*2.17) + (i == 4. ? uTrip.x : 0.));
      }
      float cover(vec2 p, vec2 size, float feather) {
        vec2 a = abs(p) - size;
        return 1. - smoothstep(-feather, feather, max(a.x, a.y));
      }`)
      .replace("#include <color_fragment>", /* glsl */ `
        vec3 paint = vPaint, glow = vec3(0.);
        float rough = .85;
        vec2 p = vLocal.xz;
        if (vSurface == 6.) {
          // Break the long parallel ripples into short, crossing wavelets.
          float ripple = sin(p.x*4.1 + p.y*5.3 + uTime*1.4) +
                         .6*sin(p.x*11. + p.y*7.1 - uTime*1.6);
          p.y += .094*ripple;
          ${landingWater}
          p = vLocal.xz;
          float chop = wave + .65*sin(p.x*5.4 + p.y*28. + uTime*1.7 + ripple*1.3);
          vec2 ray = (p - uEye.xz) / (uEye.y - .16);
          vec2 shimmer = vec2(.19*chop,.29*chop+.22*ripple);
          vec2 top = p + ray * 2.5 + shimmer;
          vec3 sky = mix(uHorizon, uZenith, .71);
          float canopy = smoothstep(12., 18., abs(top.y) + sin(top.x*1.7)*2.);
          vec3 mirror = mix(sky, vec3(.034,.115,.072), canopy);
          vec2 roof = berth(top);
          vec3 trim = mix(vec3(1.,.56,.04), vec3(.93,.04,.1), smoothstep(-.1,.1,sin(roof.y*3.8)));
          trim *= 1. - .68*uNight;
          mirror = mix(mirror, trim, cover(roof,vec2(1.44,3.4),.25));
          vec2 side = berth(p + ray*.48 + shimmer*.42);
          mirror *= .94 - .83*cover(side,vec2(1.34,5.44),.26);
          float fresnel = 1. - inversesqrt(1. + dot(ray,ray));
          float bank = smoothstep(12.,15.,p.y);
          vec2 dock = vec2(dx,p.y+3.1);
          float shade = max(cover(berth(p), vec2(1.53,5.8),.58),cover(dock,vec2(.94,5.7),.45));
          paint *= (.54 + .057*chop) * (1. - .78*shade - .49*bank);
          paint.g *= 1.18;
          paint += mirror * (.085 + .55*fresnel*fresnel) * (.72+.16*chop);
          glow *= uNight;
          // Two breaking bow waves. The crest trails the leading end of
          // the hull, crossing to the stern as the pole reverses.
          vec2 q = p - vec2(7.5,uTrip.x-1.948);
          float aft = 5.63 - q.y*sign(uTrip.y);
          float edge = abs(q.x+.028*q.y) - .78 - .37*aft;
          float wake = (1.-smoothstep(0.,.31,abs(edge+.082*wave))) *
                       smoothstep(-.24,.1,aft) * (1.-smoothstep(.9,5.,aft));
          glow += vec3(.44,.9,.84)*wake*abs(uTrip.y)*(.57+.21*chop);
          glow += vec3(1.,.96,.8)*smoothstep(2.36,2.65,chop)*.78*(1.-uNight);
        } else if (vSurface == 9.) {
          paint = vec3(0.);
          glow = mix(uHorizon, uZenith, smoothstep(.02,.61,normalize(vRay).y));
        } else if (vSurface == 11. || vSurface == 12.) {
          glow = mix(paint, uHorizon, vSurface == 12. ? .41 : .18) * (1. - .78*uNight);
          paint = vec3(0.);
        } else if (vSurface == 2.) {
          glow = vec3(5.,2.25,.55)*(.23 + uNight);
        } else {
          if (vSurface == 7. || vSurface >= 13.) {
            glow = paint * vec3(.68,.47,.29) * uNight;
            rough = .55;
          }
          // Keep the timber underneath the canopies in open shade.
          if (vLocal.y < 2.34 && vLocal.y > .56 && abs(p.x) < 14.4) {
            vec2 d = berth(p);
            if (p.x > 5.85 && p.x < 9.2) d.y += uTrip.x;
            paint *= 1. - .48*cover(d,vec2(1.35,3.1),.36);
          }
          paint *= mix(.56,1.,smoothstep(.12,.84,vLocal.y));
        }
        diffuseColor.rgb = paint;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow;");
  });
}
