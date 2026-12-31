import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial } from "three";
import type { Game } from "../core/types";
import { aisle } from "./market";
import { courses, START, type Course } from "./course";
import type { Run } from "./rules";
import type { Pose } from "../drive/place";

const ink = new Color("#042725"), paper = new Color("#fff6d9");
const mint = new Color("#78ffce"), gold = new Color("#ffbd28");

// One draw. The chevrons live on the asphalt and stay put as the player
// passes them. Regenerate only on entering the next stretch of street.
export function paintRoad(g: Game) {
  const capacity = 256*6*3;
  const geo = new BufferGeometry();
  const points = new Float32Array(capacity), shades = new Float32Array(capacity);
  const pos = new BufferAttribute(points,3).setUsage(DynamicDrawUsage);
  const rgb = new BufferAttribute(shades,3).setUsage(DynamicDrawUsage);
  geo.setAttribute("position",pos);
  geo.setAttribute("color",rgb);
  const mat = new MeshBasicMaterial({
    vertexColors:true, side:DoubleSide, toneMapped:false, transparent:true, opacity:.93,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2, depthWrite:false,
  });
  mat.forceSinglePass = true;
  const mesh = new Mesh(geo,mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.name = "Querétaro · Atajo";
  g.scene.add(mesh);

  let n = 0, dx = 0, dz = 0, y = 0, last = -1;
  let x = 0, z = 0;
  const p = { ...START };
  function at(q: Pose) {
    x = q.x; z = q.z;
    dx = Math.sin(q.heading); dz = Math.cos(q.heading);
    y = g.collider.floor(x,z,.15)+.048;
  }
  function vertex(side: number, along: number, height: number, color: Color) {
    points[n] = x - dz*side + dx*along;
    points[n+1] = y + height;
    points[n+2] = z + dx*side + dz*along;
    color.toArray(shades,n);
    n+=3;
  }
  function wing(w: number, y: number, color: Color, depth: number) {
    vertex(0,1,y,color); vertex(w,-.12,y,color); vertex(0,1-depth,y,color);
    vertex(w,-.12,y,color); vertex(w,-.12-depth,y,color); vertex(0,1-depth,y,color);
  }
  function arrow(road: Course, s: number, lane: number, color: Color) {
    road.at(s,lane,p);
    if (road === courses.avenue && s > 196 && s < 441) {
      p.heading = 1.772175 - Math.atan((aisle(s+2)-aisle(s-2))*.25);
    }
    at(p);
    wing(-1.09,0,ink,1.02); wing(1.09,0,ink,1.02);
    wing(-1.02,.012,color,.77); wing(1.02,.012,color,.77);
  }
  // A single sagging cord of chequered paper across Orizaba is visible
  // from the last bend. The lowest tips clear the bus roof.
  function cord(h: number, edge: number, along: number, color: Color) {
    vertex(edge, along, h+.031*edge*edge, color);
  }
  function strip(left: number, right: number, low: number, high: number, color: Color) {
    cord(low,left,0,color); cord(low,right,0,color); cord(high,left,0,color);
    cord(low,right,0,color); cord(high,right,0,color); cord(high,left,0,color);
  }
  function finishLine() {
    for (let i=0; i<14; i++) {
      const a = (i-7)*.6, b = a+.6;
      strip(a,b,5.69,5.83,gold);
      strip(a,b,5.10,5.69,i%2 ? ink : paper);
      strip(a,b,4.51,5.10,i%2 ? paper : ink);
      // V-cuts along the bottom of the paper. No texture or extra pass.
      const tone = i%2 ? gold : mint;
      cord(4.51,a+.02,0,tone); cord(4.51,b-.02,0,tone); cord(4.37,a+.3,.03,tone);
      cord(4.51,a+.02,0,tone); cord(4.37,a+.3,.03,tone); cord(4.18,a+.02,.08,tone);
      cord(4.51,b-.02,0,tone); cord(4.18,b-.02,.08,tone); cord(4.37,a+.3,.03,tone);
    }
  }
  function flag(q: Pose, finish: boolean) {
    at(q);
    for (let i=0; i<16; ++i) {
      const a = (i-8)*.5, b = a+.5;
      for (let j=0; j<2; ++j) {
        const color = (i+j)%2 ? ink : finish ? paper : i<8 ? gold : mint;
        vertex(a,j*.5,0,color); vertex(b,j*.5,0,color); vertex(a,j*.5+.5,0,color);
        vertex(b,j*.5,0,color); vertex(a,j*.5+.5,0,color); vertex(b,j*.5+.5,0,color);
      }
    }
    if (finish) finishLine();
    for (const sign of [-1,1]) {
      const base = sign*4.18;
      function banner(a: number,b: number,s: number,t: number,color: Color) {
        vertex(base+sign*a,0,s,color); vertex(base+sign*b,0,s,color); vertex(base+sign*a,0,t,color);
        vertex(base+sign*b,0,s,color); vertex(base+sign*a,0,t,color); vertex(base+sign*b,0,t,color);
      }
      banner(-.034,.034,0,finish ? 6.39 : 4.2,ink);
      for (let j=0; j<6; j++) for (let i=0; i<2; i++)
        banner(.023+.46*i,.483+.46*i,1.44+.46*j,1.90+.46*j,
          (i+j)%2 ? ink : finish ? paper : sign<0 ? gold : mint);
    }
  }
  function update(run: Run) {
    const road = courses[run.branch ?? "avenue"];
    const start = Math.floor(Math.max(0,run.s)/6)*6;
    const id = start*10 + (!run.branch ? 1 : run.branch === "cut" ? 2 : 3);
    if (id===last) return;
    last = id;
    n = 0;
    if (!run.branch) {
      // At Córdoba the left-hand line stays on Querétaro. The other
      // turns under the workshop sign. Show both well before braking.
      for (let s=72; s<198; s+=6) {
        if (s<start+6 || s>start+116) continue;
        arrow(courses.avenue,s,-1.6,gold);
        arrow(courses.cut,s,1.42,mint);
      }
    } else {
      for (let s=start+6; s<=start+114 && s<road.end-8; s+=6) {
        let bend = false;
        for (const turn of road.turns) if (Math.abs(s-turn.s)<35) { bend = true; break; }
        if (run.branch === "avenue" && s<=441) {
          if (s%12 === 0 || s>=275 && s<=392) arrow(road,s,aisle(s),gold);
        } else if (bend || s%30 === 0) arrow(road,s,0,run.branch==="cut" ? mint : gold);
      }
    }
    for (const gate of road.gates) {
      if ((gate.kind==="reunion" || gate.kind==="finish") && gate.s > start-14 && gate.s < start+(gate.kind === "finish" ? 292 : 200))
        flag(gate,gate.kind==="finish");
    }
    pos.needsUpdate = rgb.needsUpdate = true;
    geo.setDrawRange(0,n/3);
    mesh.visible = n > 0;
  }
  return {
    update, reset() { last = -1; }, hide() { mesh.visible = false; },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
}
