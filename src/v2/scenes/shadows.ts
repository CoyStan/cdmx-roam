import { detailedStreets } from "../../core/env";
import { InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial } from "three";

// A soft footprint holds the cart, wheels and feet to the ground even with
// ambient occlusion and the two optional shadow passes off on mobile.
export function contactShadows() {
  const mesh = new InstancedMesh(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      vertexShader: `varying vec2 v;
      void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;
      void main(){float r=dot(v,v);gl_FragColor=vec4(.029,.018,.026,(1.-smoothstep(.04,1.,r))*.46);}`,
    }),
    12,
  );
  mesh.frustumCulled = mesh.visible = false;
  mesh.name = "Calle · sombra de contacto";
  const m = new Matrix4(),
    scale = new Matrix4();
  return {
    mesh,
    begin() {
      mesh.count = 0;
      mesh.visible = false;
    },
    put(x: number, y: number, z: number, a: number, w: number, d: number) {
      if (detailedStreets) { w *= 1.19; d *= 1.26; }
      mesh.setMatrixAt(
        mesh.count++,
        m
          .makeRotationY(a)
          .multiply(scale.makeScale(w, 1, d))
          .setPosition(x, y + 0.012, z),
      );
      mesh.visible = mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
