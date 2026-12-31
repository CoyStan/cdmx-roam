// Extend the playable mesh in bind space. The rider, custom clothing and
// compact camera use the original skin, shadow pass and draw call.
// Accessory vertices carry sRGB in the two spare atlas channels and AO byte.
import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Vector3 } from "three";
import { JOINT, type Body } from "./people";

const trim = 0x242327, amber = 0xff970c, nickel = 0xcac4ae;
const hardware = 11, enamel = 12, rubber = 13, metal = 14;
const TAU = Math.PI*2;

function surface(cols: number, rows: number, point: (u: number, v: number) => number[]) {
  const p = [], ix = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const k = p.length/3;
    p.push(...point(i / cols, j / rows));
    if (i < cols && j < rows) ix.push(k,k+1,k+cols+1, k+1,k+cols+2,k+cols+1);
  }
  const geometry = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(p),3)).setIndex(ix);
  geometry.computeVertexNormals();
  return geometry;
}

// Continue each sleeve over the arm toward the cuff. Retain the authored
// wrist, fingertips and individual skin weights so the elbow can still bend.
function jacket(geo: BufferGeometry, body: Body) {
  const { position: p, normal, aKind } = geo.attributes;
  const elbow = new Vector3().fromArray(body.joints, JOINT.foreL*3);
  const wrist = new Vector3().fromArray(body.joints, (JOINT.foreL+1)*3);
  const axis = wrist.clone().sub(elbow).normalize();
  const point = new Vector3(), n = new Vector3();
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i);
    const kind = aKind.getX(i), side = Math.abs(point.x);
    let extra = 0;
    if (kind === 3 || kind === 10) {
      // Shape the locks with the underlying hair cards. Tuck the sides
      // closer to the temples and sweep the crown back off the forehead.
      const crown = Math.max(0, Math.min(1, (point.y - (body.woman ? 1.445 : 1.546))/.099));
      const nape = body.woman ? .038 : .092;
      point.x *= 1 - nape*(1-crown);
      point.z -= (body.woman ? .006 : .016)*crown*Math.max(0, point.z+.02)*5;
      point.y += crown * (.006 + .036*point.x);
      p.setXYZ(i, point.x, point.y, point.z);
      continue;
    } else if (kind === 1) {
      // A little room through the chest and the straight-cut lower hem.
      extra = .012 + Math.max(0,.009 - .06*Math.abs(point.y - body.hip*1.19));
    } else if (kind === 0 && side > .183 && point.y > body.hip*.96) {
      const reach = (side-wrist.x)*axis.x + (point.y-wrist.y)*axis.y + (point.z-wrist.z)*axis.z;
      const cuff = Math.min(1,Math.max(0,(-.016-reach)*160));
      extra = cuff * (.017 + .004*Math.sin(92*reach) + .003*Math.sin(171*reach));
    }
    if (!extra) continue;
    point.addScaledVector(n.fromBufferAttribute(normal, i), extra);
    p.setXYZ(i, point.x, point.y, point.z);
  }
}

export function equipPlayer(geo: BufferGeometry, body: Body) {
  jacket(geo, body);
  const attrs = geo.attributes;
  const p: number[] = [], n: number[] = [], uv: number[] = [], joint: number[] = [];
  const weight: number[] = [], kind: number[] = [], ao: number[] = [];
  const gear: number[] = [], helmet: number[] = [];
  function add(part: BufferGeometry, color: number, k = hardware, bone: number = JOINT.head) {
    const { position, normal } = part.attributes;
    const start = attrs.position.count + p.length/3;
    for (let i=0; i<position.count; i++) {
      p.push(position.getX(i),position.getY(i),position.getZ(i));
      n.push(Math.round(normal.getX(i)*127),Math.round(normal.getY(i)*127),Math.round(normal.getZ(i)*127));
      uv.push((color>>16)*257, ((color>>8)&255)*257);
      ao.push(color & 255);
      joint.push(bone,0,0,0);
      weight.push(255,0,0,0);
      kind.push(k);
    }
    const index = k === hardware ? gear : helmet;
    for (const v of part.index!.array) index.push(start + v);
    part.dispose();
  }

  // Rolled collar and compact rangefinder. Fix the camera to the chest so
  // it can swing with a stride but cannot pass through the handlebars.
  const neck = body.joints[JOINT.neck*3+1], shoulder = body.woman ? .093 : .102;
  add(surface(18,3,(u,v) => {
    const a = (u-.5)*5.1 + Math.PI, h = .057*v, r = shoulder - .016*v;
    return [r*Math.sin(a),neck-.045+h-.021*Math.cos(a),.013+r*.91*Math.cos(a)];
  }), 0x37383b, hardware, JOINT.spine3);
  const x = -.057, y = body.hip+.186, z = body.woman ? .162 : .165;
  const camera = (part: BufferGeometry, color: number) => add(part.rotateZ(-.095).translate(x,y,z), color, hardware, JOINT.spine2);
  camera(new BoxGeometry(.128,.078,.043), 0x252427);
  camera(new BoxGeometry(.13,.015,.044).translate(0,.032,0), nickel);
  camera(new BoxGeometry(.03,.012,.022).translate(.031,.045,0), trim);
  camera(new BoxGeometry(.015,.009,.003).translate(-.04,.032,.023), trim);
  for (const [r, depth, center, tint] of [[.036,.017,.028,0x16191c], [.033,.026,.04,0x37363a], [.03,.005,.055,nickel], [.026,.004,.058,0x111920]]) {
    camera(new CylinderGeometry(r,r,depth,14).rotateX(Math.PI/2).translate(.009,-.005,center), tint);
  }

  // Fibreglass helmet. The edge rises above the brows and drops around
  // the ears. Leave the eye aperture open so both faces remain visible.
  const eye = body.woman ? 1.445 : 1.5464, center = body.woman ? .038 : .047;
  const lip = (a: number) => {
    const t = Math.max(0,Math.min(1,(Math.cos(a)-.48)/.22));
    return -.095 + .132*t*t*(3-2*t);
  };
  const shell = (a: number, y: number, r: number) => [Math.sin(a)*.135*r,eye+y,center+Math.cos(a)*.157*r];
  add(surface(40,12,(u,v) => {
    const a = TAU*u, lift = lip(a), h = .015, arc = Math.max(0,(v-.33)/.67)*Math.PI/2;
    const base = Math.max(lift,h);
    const y = v <= .33 ? lift + (base-lift)*v/.33 : base + (.174-base)*Math.sin(arc);
    const radius = Math.cos(arc)*(1 - .073*Math.max(0,1-v/.33)**2);
    return shell(a,y,radius);
  }), amber, enamel);
  add(surface(40,2,(u,v) => shell(TAU*u,lip(TAU*u)-.013+v*.022,.925+.022*v)), trim, rubber);
  add(surface(40,1,(u,v) => shell(TAU*u,lip(TAU*u)-.013,.74+.185*v)), trim, rubber);
  const guard = (u: number, v: number) => {
    const a = (u-.5)*2.37;
    return [Math.sin(a)*.129, eye - .105 + v*.055 - .013*u*(1-u), center + Math.cos(a)*(.161+.007*v)];
  };
  add(surface(20,3,guard), amber, enamel);
  add(surface(20,1,(u,v) => guard(u,-.16+v*.19)), trim, rubber);
  add(surface(20,1,(u,v) => guard(u,.99+v*.11)), trim, rubber);
  for (const side of [-1,1]) {
    add(new CylinderGeometry(.019,.019,.014,12).rotateZ(Math.PI/2).translate(side*.134,eye+.006,center+.005), trim, rubber);
    add(new CylinderGeometry(.011,.011,.016,10).rotateZ(Math.PI/2).translate(side*.135,eye+.006,center+.005), nickel, metal);
    add(new BoxGeometry(.015,.005,.007).translate(side*.011,eye-.078,center+.164), trim, rubber);
  }
  add(new BoxGeometry(.043,.016,.006).translate(0,eye-.055,center-.151), trim, rubber);
  add(new BoxGeometry(.021,.007,.003).translate(0,eye-.055,center-.155), nickel, metal);
  add(new BoxGeometry(.033,.014,.007).rotateX(-.21).translate(0,eye+.058,center+.155), trim, rubber);
  add(new BoxGeometry(.022,.006,.003).rotateX(-.21).translate(0,eye+.058,center+.16), nickel, metal);

  // Select one contiguous range for the whole figure in either pass.
  // The two outfits share all face, body and camera indices. Each cut
  // draws hair OR helmet and never submits the old backpack and phone.
  const original = geo.index!.array, indices: number[] = [];
  // The lite meshes collapse the right elbow down to a couple of points.
  // Keep this one skin island intact through the cuff. Use connectivity
  // across both index sets to catch vertices merged at UV seams by the LOD.
  const island = Uint16Array.from({ length: attrs.position.count }, (_, i) => i);
  function root(i: number) {
    while (i !== island[i]) i = island[i] = island[island[i]];
    return i;
  }
  let elbow = -1;
  for (let i = 0; i < original.length; i += 3) {
    const a = original[i];
    if (attrs.aKind.getX(a) !== 0) continue;
    const component = root(a);
    island[root(original[i+1])] = component;
    island[root(original[i+2])] = component;
    if (attrs.aJoint.getX(a) === JOINT.armR) elbow = a;
  }
  if (elbow >= 0) elbow = root(elbow);
  const sleeve: number[] = [];
  function range(begin: number, end: number) {
    const hair: number[] = [], shared = indices.length + helmet.length;
    indices.push(...helmet);
    for (let i = begin; i < end; i += 3) {
      const k = attrs.aKind.getX(original[i]);
      if (k === 7 || k === 8) continue;
      if (k === 0 && root(original[i]) === elbow) {
        if (begin) continue;
        sleeve.push(original[i],original[i+1],original[i+2]);
      }
      const target = k === 3 || k === 10 ? hair : indices;
      target.push(original[i],original[i+1],original[i+2]);
    }
    if (begin) indices.push(...sleeve);
    indices.push(...gear);
    const seated = { start: shared-helmet.length, count: indices.length - shared + helmet.length };
    indices.push(...hair);
    return { seated, walk: { start: shared, count: indices.length-shared } };
  }
  const full = range(0, geo.userData.full);
  const lite = range(geo.userData.full, original.length);
  const extra: Record<string,number[]> = {position:p,normal:n,uv,aJoint:joint,aWeight:weight,aKind:kind,aOcclusion:ao};
  for (const [name, values] of Object.entries(extra)) {
    const a = attrs[name], src = a.array;
    const Storage = src.constructor as new (length: number) => typeof src;
    const data = new Storage(src.length + values.length);
    data.set(src);
    data.set(values, src.length);
    geo.setAttribute(name, new BufferAttribute(data,a.itemSize,a.normalized));
  }
  geo.setIndex(new BufferAttribute(new Uint16Array(indices),1));
  geo.userData.outfits = {full,lite};
  geo.setDrawRange(full.walk.start,full.walk.count);
  return geo;
}
