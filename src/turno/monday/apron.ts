import { type BufferAttribute, DynamicDrawUsage, Matrix4, Mesh, Sphere, Vector3 } from "three";
import type { Game } from "../../core/types";
import type { Crowd } from "../../life/crowd";
import { JOINT } from "../../life/people";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

// Inés wears a short cobalt bib with an embroidered pot, clay stains, leather
// shoulder straps and a wraparound waist tie. Coordinates are in the artist's
// bind pose. The bib flares over the hips and curves more gently at the chest.
function pattern() {
  const k = new Kit(), leather = 0xbd682f, clay = 0xf3c297, cream = 0xffe9bd;
  const bands = [
    [.9,.18,.173,.102], [.955,.17,.154,.105], [1.025,.155,.15,.124],
    [1.12,.146,.162,.11], [1.185,.137,.177,.03], [1.234,.13,.185,.021], [1.286,.112,.151,.018],
  ];
  for (const [i,[y,width,depth,curve]] of bands.entries()) {
    for (let j = 0; j <= 10; j++) {
      const t = (j-5)/5, power = y < 1.185 ? 4 : 2;
      const lean = curve*power*t**(power-1)/width, f = 127/Math.sqrt(1+lean*lean);
      const n = k.pos.length/3;
      k.pos.push(width*t,y,depth-curve*t**power);
      k.nor.push(lean*f,0,f);
      k.tone.push(28,61,122,0);
      if (i && j) k.idx.push(n-12,n-11,n,n-12,n,n-1);
    }
  }
  // Wrap the work sash over the waistband, underneath the crossed ties.
  const sash = [[.95,.169,.14],[1.023,.145,.098],[1.09,.144,.092]];
  for (const [i,[y,width,depth]] of sash.entries()) {
    for (let j = 0; j <= 12; j++) {
      const angle = (j-6)*Math.PI/11, c = Math.cos(angle), s = Math.sin(angle);
      const n = k.pos.length/3;
      k.pos.push(width*s,y,.036-depth*c);
      k.nor.push(127*s,0,-127*c);
      k.tone.push(28,61,122,0);
      if (i && j) k.idx.push(n-14,n-13,n,n-14,n,n-1);
    }
  }
  for (const s of [-1,1]) {
    k.pipe([[s*.087,1.259,.161],[s*.098,1.353,.103],[s*.103,1.41,.03],
      [s*.106,1.393,-.081],[s*.081,1.283,-.081],[-s*.093,1.027,-.047]],.012,.013,6,leather)
      .pipe([[s*.151,1.027,.04],[s*.132,1.027,.003],[s*.092,1.027,-.047],[0,1.027,-.07]],.016,.016,6,0x253b6c)
      .disc(s*.087,1.262,.174,.007,8,0xffc66b,CAT.METAL);
  }
  k.box(0,1,.161,.145,.091,.016,0x244e9f)
    .box(0,1.043,.17,.146,.006,.004,clay)
    .disc(0,1.201,.182,.024,12,cream,0)
    .box(0,1.222,.186,.038,.008,.007,cream)
    .box(0,1.2,.184,.047,.007,.004,leather);
  for (const [x,y,r] of [[.05,.98,.01],[.035,.994,.004],[-.047,1.015,.006],[-.038,1.022,.003]])
    k.disc(x,y,.171,r,7,clay,0);
  // A thumb streak of cobalt underglaze ties her hand to the tile on the
  // light table. Keep its few triangles in the garment's draw call.
  const thumb = k.pos.length/3;
  k.pipe([[.448,1.005,.245],[.444,.989,.25],[.443,.974,.255],[.451,.959,.249]],
    .005,.002,5,0x2766ea).ball(.456,.993,.262,.003,5,3,0x367ff2);
  return {bind:k,thumb};
}

export function apron(g: Game, crowd: Crowd, slot: number, prepareProp?: (mesh: Mesh) => void) {
  const {bind,thumb} = pattern(), geometry = bind.geometry();
  const position = (geometry.getAttribute("position") as BufferAttribute).setUsage(DynamicDrawUsage);
  const normal = (geometry.getAttribute("normal") as BufferAttribute).setUsage(DynamicDrawUsage);
  geometry.boundingSphere = new Sphere(new Vector3(0,1.09,0),.9);
  const mesh = new Mesh(geometry,furnitureMaterial());
  mesh.name = "Inés · mandil de taller";
  mesh.visible = false;
  mesh.receiveShadow = true;
  prepareProp?.(mesh);
  g.scene.add(mesh);

  // Read the same blended transforms the crowd shader samples.
  const hip = new Matrix4(), chest = new Matrix4(), wrist = new Matrix4();
  const o = new Vector3(), u = new Vector3(), v = new Vector3(), w = new Vector3(), p = new Vector3();
  function basis(j: number, m: Matrix4) {
    crowd.attachment(slot,j,p.set(0,0,0),o);
    crowd.attachment(slot,j,p.set(1,0,0),u).sub(o);
    crowd.attachment(slot,j,p.set(0,1,0),v).sub(o);
    crowd.attachment(slot,j,p.set(0,0,1),w).sub(o);
    m.makeBasis(u,v,w).setPosition(o.sub(mesh.position));
  }

  function lift(j: number) {
    // Project the thigh axis onto the torso forward vector.
    crowd.attachment(slot,j,p.set(0,0,0),o);
    crowd.attachment(slot,j,p.set(0,-1,0),v).sub(o);
    u.setFromMatrixColumn(hip,2);
    return Math.max(0,Math.min(1,(u.dot(v)-.28)/.45));
  }
  return {
    update(x: number, y: number, z: number, visible: boolean) {
      mesh.visible = visible;
      if (!visible) return;
      mesh.position.set(x,y,z);
      basis(JOINT.pelvis,hip);
      basis(JOINT.spine3,chest);
      basis(JOINT.foreL+1,wrist);
      const left = lift(JOINT.thighL), right = lift(JOINT.thighR);
      for (let i = 0; i < thumb; i++) {
        p.fromArray(bind.pos,3*i);
        if (p.y < .91) {
          // Let the hem ride up on the leading knee at a jog.
          const raise = p.x > 0 ? left : p.x < 0 ? right : (left+right)*.5;
          p.y += .038*raise;
          p.z += .028*raise;
        }
        const t = Math.max(0,Math.min(1,(p.y-1.013)/.14));
        u.copy(p).applyMatrix4(hip).lerp(v.copy(p).applyMatrix4(chest),t);
        position.setXYZ(i,u.x,u.y,u.z);
        p.fromArray(bind.nor,3*i);
        u.copy(p).transformDirection(hip).lerp(v.copy(p).transformDirection(chest),t).normalize();
        normal.setXYZ(i,u.x,u.y,u.z);
      }
      for (let i = thumb; i < position.count; i++) {
        p.fromArray(bind.pos,3*i).applyMatrix4(wrist);
        position.setXYZ(i,p.x,p.y,p.z);
        p.fromArray(bind.nor,3*i).transformDirection(wrist);
        normal.setXYZ(i,p.x,p.y,p.z);
      }
      position.needsUpdate = normal.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      mesh.material.dispose();
    },
  };
}
