// Low valley mist over the decorative outskirts, with a second, more
// distant row of rooftops. All nearby exposed tile sides share one draw.
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from "three";
import { env } from "../core/env";
import type { Game } from "../core/types";
import { cityLimits } from "./city-limits";

export function edgeHaze(g: Game) {
  const limits = cityLimits(g);
  if (!limits) return;
  const material = new ShaderMaterial({
    uniforms: env, transparent: true, forceSinglePass: true, side: DoubleSide, depthWrite: false,
    vertexShader: `
      varying vec3 at;
      void main() {
        at = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      varying vec3 at;
      uniform vec3 uHazeFar, uHazeSun, uSunDir;
      uniform float uNight;
      float hash(float n) { return fract(sin(n * 19.71) * 4367.1); }
      void main() {
        vec3 ray = at - cameraPosition;
        float d = max(length(ray.xz), .1);
        vec2 dir = ray.xz / d;
        float light = pow(max(.5 + .5 * dot(dir, normalize(uSunDir.xz)), 0.), 5.);
        vec3 sky = mix(uHazeFar, uHazeSun, .85 * light);
        // Place the silhouette at optical infinity so the skyline doesn't
        // get taller as the player walks up to the edge.
        float az = atan(dir.x, dir.y) * 42.;
        float id = floor(az), h = .014 + .055 * pow(hash(id), 3.);
        float elevation = ray.y / d;
        float roof = 1. - smoothstep(h, h + .004, elevation);
        float mist = 1. - smoothstep(.0, .115, elevation);
        float windows = step(.88, hash(floor(az * 6.) + 91. * floor(elevation * 420.)));
        vec3 skyline = sky * (.56 + .17 * hash(id + 9.)) + windows * vec3(.17,.10,.04) * uNight;
        vec3 tint = mix(sky, skyline, roof * smoothstep(-.05, .01, elevation));
        float opacity = max(1. - smoothstep(.15, 3., at.y), mist);
        gl_FragColor = vec4(tint * mix(.69, 1., smoothstep(0., 2., at.y)), opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.name = "edge haze"; mesh.frustumCulled = false;
  g.scene.add(mesh);
  // Reflective temporary barriers just outside the steering inset. Keep the
  // mesh out of ordinary city views and share a single draw across corners.
  const boards = new Mesh(new BufferGeometry(), new ShaderMaterial({
    uniforms:env, side:DoubleSide,
    vertexShader: material.vertexShader,
    fragmentShader: `
      varying vec3 at;
      uniform float uNight;
      void main(){
        float t = at.x + at.z, y = at.y;
        float post = abs(mod(t,3.) - 1.5);
        vec3 paint = vec3(.095,.095,.11);
        if (y > .47 && y < 1.12) {
          float stripe = smoothstep(.48,.52,fract(t + y*.74));
          paint = mix(vec3(.93,.115,.008),vec3(.85),stripe);
          if (min(1.12-y,y-.47)<.035 || post<.024) paint*=.42;
        } else if (y > 1.23) {
          if (post > .074) discard;
          paint=vec3(1.,.33,.012)*2.;
        } else if (post > (y<.23?.34:.052)) discard;
        gl_FragColor=vec4(paint*mix(.83,.32,uNight),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  boards.name = "street closure";
  boards.visible = false;
  g.scene.add(boards);
  let x = Infinity, z = Infinity, version = -1;
  return () => {
    const p = g.focus;
    if (Math.abs(x - p.x) + Math.abs(z - p.z) < 40 && version === limits.version) return;
    x = p.x; z = p.z; version = limits.version;
    const vertices: number[] = [], works: number[] = [];
    for (const side of limits.sides) {
      const { nx, nz, half } = side;
      if (Math.abs(x - side.x) > 600 + half || Math.abs(z - side.z) > 600 + half) continue;
      const a = side.x - nz * half, b = side.z - nx * half, c = side.x + nz * half, d = side.z + nx * half;
      vertices.push(a,-2,b, c,-2,d, c,70,d, a,-2,b, c,70,d, a,70,b);
      if (Math.abs((x-side.x)*nx + (z-side.z)*nz) > 180) continue;
      const u = (x-side.x)*nz + (z-side.z)*nx;
      const lo = Math.max(-half,u-180), hi = Math.min(half,u+180);
      if (lo >= hi) continue;
      const X = side.x+nx*6, Z = side.z+nz*6;
      const l = X+nz*lo, m = Z+nx*lo, r = X+nz*hi, n = Z+nx*hi;
      works.push(l,0,m, r,0,n, r,1.42,n, l,0,m, r,1.42,n, l,1.42,m);
    }
    if (boards.visible || works.length) {
      boards.visible = !!works.length;
      boards.geometry.dispose();
      boards.geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(works,3));
    }
    mesh.visible = !!vertices.length;
    mesh.geometry.dispose();
    mesh.geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(vertices, 3));
  };
}
