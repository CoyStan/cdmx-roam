import { PerspectiveCamera, WebGLRenderTarget, type Texture, type WebGLProgramParametersWithUniforms } from "three";
import type { Game } from "../core/types";

/** Both convex mirrors share a single wide view down the road. The texture
 * exists only while riding in first person on a high-end desktop. */
export function createRearView(g: Game) {
  const camera = new PerspectiveCamera(49, 2, .5, 92);
  const image = { value: null as Texture | null }, enabled = { value: 0 };
  const { renderer } = g;
  let target: WebGLRenderTarget | undefined;
  let next = 0, rest = 0;
  function dispose() {
    enabled.value = 0;
    image.value = null;
    target?.dispose();
    target = undefined;
    next = 0;
  }
  function update(dt: number) {
    if (g.vehicle !== "moto" || g.mode !== "drive" || !g.firstPerson || g.input.lookBack || g.photo ||
        !g.quality.post || g.quality.reuseShadows) {
      enabled.value = 0;
      next = 0;
      // Avoid reallocating when cycling through views quickly.
      if (target && (rest += dt) > 3) dispose();
      return;
    }
    rest = 0;
    if ((next -= dt) > 0) return;
    next = g.speed < .6 ? .16 : .082;
    if (!target) {
      target = new WebGLRenderTarget(192, 96, { generateMipmaps: false });
      target.texture.name = "Scooter rear view";
    }
    const p = g.focus, s = Math.sin(g.heading), c = Math.cos(g.heading);
    camera.position.set(p.x - .7*s, p.y + 1.28, p.z - .7*c);
    camera.lookAt(p.x - 2*s, p.y + 1.16, p.z - 2*c);
    const old = renderer.getRenderTarget(), shadows = renderer.shadowMap;
    const auto = shadows.autoUpdate, pending = shadows.needsUpdate;
    // Never sample an attachment while writing to it or spend a second
    // shadow update. Reuse the lighting from the previous world frame.
    image.value = null;
    enabled.value = 0;
    try {
      shadows.autoUpdate = shadows.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(g.scene, camera);
      image.value = target.texture;
      enabled.value = 1;
    } finally {
      renderer.setRenderTarget(old);
      shadows.autoUpdate = auto;
      shadows.needsUpdate = pending;
    }
  }
  function bind(shader: WebGLProgramParametersWithUniforms) {
    shader.uniforms.uRear = image;
    shader.uniforms.uRearOn = enabled;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uRear; uniform float uRearOn;")
      .replace("#include <opaque_fragment>", `
        if (uRearOn > .5 && vSeat.z <= -2. && surface == 2. && abs(vLocal.x) > .22 && vLocal.y > 1.18 && dot(vRay,vRay) < 3.) {
          // Glass vertices are in the scooter's unsteered model space.
          float side = sign(vLocal.x);
          vec2 d = (vLocal.xy - vec2(side*.3448,1.2695)) / vec2(.0525,.0533);
          d.x -= side * .075 * d.y;
          float r2 = dot(d,d);
          vec2 uv = vec2(.5 + side*.18,.5) + d * vec2(.213,.426) * (.94 + .12*r2);
          vec3 rear = textureLod(uRear,uv,0.).rgb;
          outgoingLight = mix(outgoingLight, rear * vec3(.77,.82,.86), .94 - .14*r2);
        }
        #include <opaque_fragment>`);
  }
  return { bind, update, dispose };
}
