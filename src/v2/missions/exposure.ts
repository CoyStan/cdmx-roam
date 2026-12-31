import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from "three";
import type { Game } from "../../core/types";
import { sample } from "../../turno/sound";
import { play } from "../audio/nodes";
import { course } from "./course";

// Both itineraries have already joined at Tacuba and Allende. Use a
// single world-space frame on each straight, regardless of the odometer.
function shot(s: number, lane: number) {
  const p = { x: 0, z: 0, heading: 0 };
  course(false).at(s, lane, p);
  return { ...p, dx: Math.sin(p.heading), dz: Math.cos(p.heading) };
}

const half = 2;

// A viewfinder, open in the middle so a crossing car stays visible. The
// camera, registration marks and paint on the street share a single draw.
function viewfinder() {
  const position: number[] = [], rgba: number[] = [];
  const mint = new Color("#6affd8"), ink = new Color("#042827"), gold = new Color("#ffca43");
  function vertex(x: number, y: number, z: number, color: Color, a = 1) {
    position.push(x,y,z);
    rgba.push(color.r,color.g,color.b,a);
  }
  function rect(x: number, y: number, w: number, h: number, color: Color, a = 1, ground = false) {
    const z = ground ? h : 0, t = ground ? y : y + h;
    vertex(x,y,0,color,a);   vertex(x+w,y,0,color,a); vertex(x,t,z,color,a);
    vertex(x,t,z,color,a);   vertex(x+w,y,0,color,a); vertex(x+w,t,z,color,a);
  }
  rect(-half,0,2*half,3.15,mint,.065);
  rect(-half,0,2*half,-4,mint,.18,true);
  rect(-half,0,2*half,-.42,gold,.96,true);
  for (const sign of [-1,1]) {
    const x = half*sign;
    rect(x,0,-.14*sign,-4,mint,.93,true);
    for (const dir of [-1,1]) {
      const y = dir === 1 ? 0 : 3.15;
      rect(x+.07*sign,y-.07*dir,-.31*sign,1.02*dir,ink);
      rect(x+.07*sign,y-.07*dir,-1.08*sign,.31*dir,ink);
      rect(x,y,-.17*sign,.88*dir,mint);
      rect(x,y,-.94*sign,.17*dir,mint);
    }
  }
  rect(-.82,2.98,1.64,.99,ink);
  rect(-.43,3.91,.86,.25,ink);
  rect(-.72,3.08,1.44,.79,gold);
  rect(-.33,3.85,.66,.21,gold);
  rect(-.6,3.61,.16,.11,ink);
  for (const [r, color] of [[.33,ink],[.19,mint]] as const) {
    for (let i = 0; i < 16; i++) {
      vertex(0,3.49,0,color);
      for (let j = i; j <= i+1; j++) {
        const a = j*Math.PI/8;
        vertex(Math.cos(a)*r,3.49 + Math.sin(a)*r,0,color);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position",new Float32BufferAttribute(position,3));
  geo.setAttribute("color",new Float32BufferAttribute(rgba,4));
  const mat = new MeshBasicMaterial({
    transparent: true, vertexColors: true, depthWrite: false,
    side: DoubleSide, toneMapped: false, forceSinglePass: true,
  });
  const mesh = new Mesh(geo,mat);
  mesh.name = "Foto de llegada · Encuadre";
  mesh.renderOrder = 2;
  mesh.visible = false;
  return mesh;
}

export function createExposures(g: Game) {
  const marks = [shot(1260,2.8), shot(2420,-4.5)];
  const mesh = viewfinder();
  g.scene.add(mesh);
  let mark: typeof marks[number] | undefined;
  let distance = Infinity, side = 0, remaining = marks.length;
  let shutter: AudioBuffer | undefined, stop: (() => void) | undefined, requested = false;

  function prepareSound() {
    const bus = g.soundBus?.();
    if (!bus || requested) return;
    requested = true;
    void sample(bus.context,"ui/turno-obturador.mp3").then(b => { shutter = b; });
  }

  function start(step: number) {
    mesh.visible = false;
    distance = Infinity;
    mark = marks[step-1];
    remaining = Math.max(0,marks.length - Math.max(0,step-1));
    if (!mark) return;
    mesh.position.set(mark.x,.055,mark.z);
    mesh.rotation.y = mark.heading;
    prepareSound();
  }

  function update(dt: number, enabled: boolean) {
    if (!mark || !(dt > 0) || !Number.isFinite(dt)) return false;
    const x = g.focus.x-mark.x, z = g.focus.z-mark.z;
    if (!Number.isFinite(x+z+g.speed)) {
      mesh.visible = false;
      distance = Infinity;
      return false;
    }
    const before = distance, offset = side;
    distance = -x*mark.dx - z*mark.dz;
    side = z*mark.dx - x*mark.dz;
    mesh.visible = enabled && distance > 0 && distance < 175 && Math.abs(side) < 19;
    if (mesh.visible && !requested) prepareSound();
    if (distance > 0) return false;

    // Spend this chance even on a miss. Sweep the centre through the frame
    // between samples. A reset, a reverse crossing or a scrape earns nothing.
    const advance = before-distance;
    mark = undefined;
    --remaining;
    if (!enabled || !(before > 0) || advance > 40*dt + .7 || advance < 14*dt ||
        Math.abs(side-offset) > 20*dt + .35 ||
        Math.round(g.speed*3.6) < 70 || Math.abs(offset + (side-offset)*before/advance) > half) return false;
    const bus = g.soundBus?.();
    if (bus) stop = play(bus.fx,shutter,.46);
    return true;
  }
  function suspend() {
    mesh.visible = false;
    stop?.();
    stop = undefined;
  }
  return {
    start, update, suspend,
    get remaining() { return remaining; },
    get approaching() { return mesh.visible && distance <= 140; },
    dispose() { suspend(); mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
