import { type BufferAttribute, DynamicDrawUsage, Mesh, Quaternion, Sphere, Vector3 } from "three";
import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";

type Point = [number, number, number];
const pink = 0xff9fbc, cheek = 0xff527d, gill = 0xf62978, seam = 0xb91d61;
const ink = 0x24152e, cream = 0xfff4d8, gold = 0xffb927, knot = -.555;

// Local +Z points toward the photographer. The origin is the middle of
// the face so that a gust never moves the eyes off the chosen target.
function foil() {
  const kit = new Kit();
  // Shape inflated panels and transform their normals by the inverse radii.
  // A thin lip around the larger panels catches the colour of the weld.
  function panel(x: number, y: number, z: number, rx: number, ry: number, rz: number,
    roll: number, color: number, segments = 9, rings = 5, weld = false) {
    const start = kit.pos.length, c = Math.cos(roll), s = Math.sin(roll);
    kit.ball(0, 0, 0, 1, segments, rings, color, CAT.GLASS);
    const end = kit.pos.length;
    if (weld) kit.disc(0, 0, 0, 1, 2 * segments, seam, CAT.METAL);
    for (let i = start; i < kit.pos.length; i += 3) {
      const a = kit.pos[i], b = kit.pos[i + 1], d = kit.pos[i + 2];
      const margin = i < end ? 0 : .005;
      kit.pos[i] = x + c*a*(rx+margin) - s*b*(ry+margin);
      kit.pos[i + 1] = y + s*a*(rx+margin) + c*b*(ry+margin);
      kit.pos[i + 2] = z + rz*d;
      if (i >= end) continue;
      const f = 127 / Math.hypot(a/rx, b/ry, d/rz);
      kit.nor[i] = f * (c*a/rx - s*b/ry);
      kit.nor[i + 1] = f * (s*a/rx + c*b/ry);
      kit.nor[i + 2] = f*d/rz;
    }
  }

  // Two-tone swept tail curls up past the right foot.
  panel(.168, -.406, -.048, .174, .075, .045, .24, gill, 12, 6, true);
  panel(.291, -.334, -.049, .102, .055, .036, .95, gill, 10, 4);
  kit.pipe([[.084,-.421,-.014],[.19,-.411,.001],[.27,-.377,-.006],[.317,-.313,-.012]],
    .036, .008, 6, pink, CAT.GLASS);

  panel(0, -.319, -.014, .151, .193, .121, 0, pink, 16, 8, true);
  panel(0, -.335, .079, .102, .129, .04, 0, 0xffe8c9, 12, 6);
  for (const side of [-1, 1]) {
    // Three soft fans either side, as in the original Reforma mission pin.
    for (const [x,y,a,w] of [[.254,.131,.83,.131],[.301,.012,.091,.109],[.273,-.107,-.45,.116]]) {
      panel(x*side, y, -.014, w, .054, .049, side*a, gill, 10, 6, true);
      const u = w*Math.cos(a), v = w*Math.sin(a);
      kit.pipe([[side*(x-.56*u),y-.56*v,.024], [side*x,y,.033], [side*(x+.78*u),y+.78*v,.018]],
        .01, .004, 4, 0xff99a8, CAT.GLASS);
    }
    // One little hand waves while the other rests against the tail.
    const wave = side < 0, cy = wave ? -.243 : -.296;
    panel(side*.155, cy, .033, .091, .048, .052, wave ? -.5 : -.48, pink, 8, 5);
    for (let j = -1; j <= 1; j++) {
      panel(side*(.227-.009*j*j), cy + (wave ? .041 : -.04) + j*.024, .037,
        .034, .015, .016, side*(j*.36+(wave ? .45 : -.45)), pink, 6, 3);
    }
    panel(side*.116, -.458, .034, .061, .05, .064, side*.32, pink);
  }

  // The printed eyes and smile wrap around the face. At a shallow angle
  // flat discs would float at the outer edges or sink into the cheeks.
  const X = .254, Y = .215, Z = .156;
  panel(0, 0, 0, X, Y, Z, 0, 0xffacc7, 24, 12, true);
  const surface = (x: number, y: number) => Z * Math.sqrt(1 - (x/X)**2 - (y/Y)**2);
  function spot(x: number, y: number, rx: number, ry: number, color: number, n: number, lift = .002) {
    const start = kit.pos.length;
    kit.disc(x, y, 0, rx, n, color, CAT.PLAIN);
    for (let i = start; i < kit.pos.length; i += 3) {
      const u = kit.pos[i], v = kit.pos[i+1] = y + (kit.pos[i+1] - y)*ry/rx;
      kit.pos[i+2] = surface(u, v) + lift;
    }
  }
  for (const s of [-1, 1]) {
    spot(s*.12, -.006, .036, .039, ink, 16);
    spot(s*.12-.009, .008, .011, .012, 0xffffff, 9, .006);
    spot(s*.12+.013, -.021, .005, .005, cream, 6, .006);
    spot(s*.153, -.066, .036, .02, cheek, 12);
    spot(s*.158, -.061, .011, .005, 0xffbdbe, 6, .005);
  }
  const smile: Point[] = [], shine: Point[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i/8, x = (t-.5)*.122, y = -.099 + .042*(2*t-1)**2;
    smile.push([x,y,surface(x,y)]);
    const u = -.175 + .105*t, v = .086 + .061*t*(2-t);
    shine.push([u,v,surface(u,v)]);
  }
  kit.pipe(smile, .009, .009, 5, ink).pipe(shine, .015, .007, 5, cream, CAT.GLASS);
  spot(-.038,.153,.014,.009,cream,9);
  // Flared foil valve. The tether exits at its narrow centre.
  kit.lathe(0, 0, [[0,knot],[.034,knot],[.013,-.526],[.031,-.49]], 9, gill, CAT.GLASS)
    .lathe(0, 0, [[.016,-.533],[.016,-.52]], 8, gold, CAT.METAL);
  return kit;
}

export function createPetalo(g: Game, prepareProp?: (mesh: Mesh) => void) {
  const kit = foil(), first = kit.pos.length / 3;
  const curl: Point[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i/24, r = .021 * Math.sin(Math.PI*t), a = 4*Math.PI*t;
    curl.push([r*(1 + Math.cos(a)), -t, r*Math.sin(a)]);
  }
  kit.pipe(curl, .0045, .0036, 4, gold, CAT.METAL);
  const geo = kit.geometry(), positions = geo.getAttribute("position") as BufferAttribute;
  const ribbon = positions.array.slice(first*3), range = { start: first*3, count: ribbon.length };
  positions.setUsage(DynamicDrawUsage);
  const bound = geo.boundingSphere = new Sphere(new Vector3(), 1);
  const mesh = new Mesh(geo, furnitureMaterial());
  mesh.name = "Lola · Pétalo";
  mesh.castShadow = !g.quality.mobile && g.quality.tier !== "low";
  mesh.receiveShadow = true;
  mesh.visible = false;
  prepareProp?.(mesh);
  g.scene.add(mesh);
  const down = new Vector3(0,-1,0), tip = new Vector3(), v = new Vector3(), q = new Quaternion();
  let disposed = false;
  return {
    valve(out:Vector3) {
      out.set(0,knot,0).applyQuaternion(mesh.quaternion).add(mesh.position);
      return mesh.rotation.y;
    },
    update(hand: Readonly<Vector3>, center: Readonly<Vector3>, camera: Readonly<Vector3>, time: number,
      cheek = 0) {
      if (disposed) return;
      const yaw = Math.atan2(camera.x-center.x, camera.z-center.z);
      const t = reducedMotion() ? 0 : time;
      mesh.visible = true;
      mesh.position.copy(center);
      // The balloon rolls into Lola's cheek when she shortens the string.
      mesh.rotation.set(.052*Math.sin(1.65*t), yaw-.19*cheek, -.035 + .079*(1-.88*cheek)*Math.sin(1.29*t)+.155*cheek, "YXZ");
      // Stretch only the corkscrew centreline. The foil and ribbon width
      // remain constant. Upload the 125 tether vertices in the same draw.
      tip.subVectors(hand, center).applyQuaternion(q.copy(mesh.quaternion).invert());
      tip.y -= knot;
      const length = tip.length();
      q.setFromUnitVectors(down, tip.normalize());
      bound.radius = Math.max(1, length + .62);
      for (let i = 0; i < ribbon.length; i += 3) {
        v.set(ribbon[i], ribbon[i + 1]*length, ribbon[i + 2]).applyQuaternion(q);
        positions.setXYZ(first+i/3, v.x, v.y+knot, v.z);
      }
      positions.clearUpdateRanges();
      positions.updateRanges.push(range);
      positions.needsUpdate = true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mesh.removeFromParent();
      geo.dispose();
      mesh.material.dispose();
    },
  };
}
