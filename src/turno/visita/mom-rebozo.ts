import { type BufferAttribute, DynamicDrawUsage, type Matrix4, Sphere, Vector3 } from "three";
import { Kit } from "../../world/furniture-models";

const cream = 0xffebc4, straw = 0xeac18e, teal = 0x136664, rust = 0xbd4829, maize = 0xffaf37;

// Each side starts at the knotted fringe and turns over one shoulder to
// join at the nape. The two ends hang at different heights. Each row gives
// the centre (y,x,z), half width, depth lost at the outside and yarn.
function weave() {
  const k = new Kit(), divisions = 12;
  for (const side of [-1,1]) {
    const hem = side<0 ? .883 : .805;
    const rows = [
      [hem,.092,.19,.062,.033,teal],[hem+.009,.092,.19,.062,.033,teal],
      [hem+.013,.092,.19,.062,.033,maize],[hem+.018,.092,.19,.062,.033,cream],
      [hem+.023,.092,.19,.062,.033,rust],[hem+.032,.092,.19,.062,.033,rust],
      [hem+.036,.092,.19,.062,.033,cream],[hem+.044,.092,.19,.062,.033,cream],
      [hem+.057,.092,.19,.062,.033,cream],[hem+.07,.092,.19,.062,.033,cream],
      [hem+.083,.092,.19,.062,.033,cream],[hem+.091,.092,.19,.062,.033,cream],
      [hem+.096,.092,.19,.062,.033,teal],[hem+.105,.092,.19,.062,.033,teal],
      [hem+.11,.092,.19,.062,.033,cream],[1.02,.087,.18,.059,.028,cream],
      [1.089,.084,.177,.056,.027,cream],[1.148,.081,.19,.058,.033,cream],
      [1.183,.079,.193,.059,.031,cream],[1.224,.083,.176,.059,.03,cream],
      [1.283,.095,.142,.059,.018,cream],[1.345,.101,.108,.058,.016,cream],
      [1.386,.11,.058,.058,.009,cream],[1.397,.103,.006,.058,0,cream],
      [1.376,.076,-.054,.076,-.012,cream],[1.337,.078,-.082,.078,-.013,cream],
      [1.279,.084,-.096,.084,-.023,cream],[1.264,.083,-.095,.083,-.023,teal],
      [1.257,.082,-.093,.082,-.023,teal],[1.249,.081,-.092,.081,-.023,cream],
    ];
    const start = k.pos.length/3;
    for (const [i,[y,x,z,w,curve,tone]] of rows.entries()) {
      const angle = Math.max(0,Math.min(Math.PI,(i-20)*Math.PI/6));
      const up = Math.sin(angle), front = Math.cos(angle);
      for (let j=0;j<=divisions;j++) {
        const t = j/divisions, ripple = j*1.46+y*5+(i>=24 ? 0 : side);
        const fold = .0045*Math.cos(ripple);
        const drop = Math.max(0,Math.min(1,(y-1.23)*10));
        const px = side*(x+w*(2*t-1));
        const py = y-.012*t-.022*t*drop+fold*up;
        const pz = z-curve*t*t+fold*front;
        const lean = side*(curve*t*front/w + .46*Math.sin(ripple)+up*.37);
        const scale = 127/Math.sqrt(1+lean*lean), n = k.pos.length/3;
        k.pos.push(px,py,pz);
        k.nor.push(lean*scale,up*scale,front*scale);
        const diamond = Math.abs(j%4-2)+Math.abs(i-8);
        const color = i>=6 && i<=10 && diamond===2 ? teal : diamond===0 ? rust
          : tone!==cream ? tone : j===0 || j===divisions ? maize : j%3===1 ? straw : cream;
        k.tone.push(color>>16,(color>>8)&255,color&255,0);
        if (i && j) k.idx.push(n-divisions-2,n-divisions-1,n,n-divisions-2,n,n-1);
      }
    }
    for (let j=0;j<=divisions;j+=2) {
      const i = (start+j)*3, x = k.pos[i], y = k.pos[i+1], z = k.pos[i+2];
      const length = .052+.011*Math.sin(j*4+side);
      k.pipe([[x,y,z],[x,y-.013,z],[x+.004*side,y-length,z+.006]],
        .0038,.0025,5,j%4 ? straw : cream);
    }
  }
  return k.geometry();
}

export function momRebozo() {
  const geometry = weave();
  const position = (geometry.getAttribute("position") as BufferAttribute).setUsage(DynamicDrawUsage);
  const normal = (geometry.getAttribute("normal") as BufferAttribute).setUsage(DynamicDrawUsage);
  const points = position.clone(), normals = normal.clone();
  geometry.boundingSphere = new Sphere(new Vector3(0,1.1,0),.75);
  const a = new Vector3(), b = new Vector3();
  // Let the textile follow the hips below the waist, with the upper folds
  // anchored at the shoulders. Both transforms are relative to her feet.
  function drape(hip: Matrix4, chest: Matrix4, reach: number) {
    for (let i=0;i<points.count;i++) {
      const t = Math.max(0,Math.min(1,(points.getY(i)-1.01)/.15));
      a.fromBufferAttribute(points,i);
      // The offer rolls the upper arms back relative to the spine.
      // Carry the outer folds over the shoulder blades through the blend.
      if (reach && a.z<0) {
        const roll = reach*Math.min(1,Math.abs(a.x)*8);
        a.z -= .032*roll;
        a.y += .017*roll*Math.max(0,(a.y-1.32)/.06);
      }
      // Only the few rows at the waist need both bone transforms.
      const bone = t===1 ? chest : hip, blend = t>0 && t<1;
      if (blend) b.copy(a).applyMatrix4(chest);
      a.applyMatrix4(bone);
      if (blend) a.lerp(b,t);
      position.setXYZ(i,a.x,a.y,a.z);
      a.fromBufferAttribute(normals,i);
      if (blend) b.copy(a).transformDirection(chest);
      a.transformDirection(bone);
      if (blend) a.lerp(b,t).normalize();
      normal.setXYZ(i,a.x,a.y,a.z);
    }
    position.needsUpdate = normal.needsUpdate = true;
  }
  return { geometry, drape };
}
