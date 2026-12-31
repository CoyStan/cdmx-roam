// First-person fittings for the story cars. All coordinates are relative
// to the car frame, not the view. Turning your head leaves the wheel in place.
import { Group, Mesh, Uint16BufferAttribute } from "three";
import type { Game } from "../core/types";
import { MOTO } from "../life/moto";
import { furnitureMaterial } from "../world/furniture-material";
import type { Kit } from "../world/furniture-models";
import type { Car } from "./fleet";
import { dial } from "./interior-dial";
import { cabin, steeringWheel } from "./interior-trim";
import { sportDial } from "./interior-sport";

type Point = [number, number, number];
export type Gauges = { rpm: number; gear: number; speedKmh: number };
const coupe: Point = [.35,1.20,-.06];
const taxi: Point = [.33,1.30,.03], vocho: Point = [.285,1.36,-.155];
export function interiorEye(id: string): Point | undefined {
  return id === "deportivo" ? coupe : id === "taxi_rosa" ? taxi : id === "vocho_clasico" ? vocho : undefined;
}

function fittings(id: string, gauges: Gauges) {
  const classic = id === "vocho_clasico", sport = id === "deportivo";
  const root = new Group(), material = furnitureMaterial();
  const x = interiorEye(id)![0], y = sport ? .865 : classic ? 1.02 : .94;
  const z = sport ? .664 : classic ? .502 : .724;
  const {k,badgeZ} = cabin(classic,x,y,z,sport);
  function part(kit: Kit) {
    const geo = kit.geometry();
    geo.setIndex(new Uint16BufferAttribute(geo.index!.array,1));
    const mesh = new Mesh(geo,material);
    root.add(mesh);
    return mesh;
  }
  const dash = part(k), wheel = part(steeringWheel(classic,sport));
  const gauge = sport ? sportDial(x,y+.061,z) : dial(classic,x,y,z,badgeZ);
  root.add(gauge.mesh);
  root.name = sport ? "Deportivo · interior" : classic ? "Vocho · interior" : "Taxi Rosa · interior";
  dash.position.y = gauge.mesh.position.y = -MOTO.pitchPivot;
  wheel.position.set(x,y-MOTO.pitchPivot,z-.204);
  if (sport) {
    wheel.position.y -= .06;
    wheel.scale.setScalar(.8);
  }
  wheel.rotation.x = .246;
  return {
    root,
    pose(car: Car) {
      // Match fleet.carFrame: pitch, then roll about the chassis, then yaw.
      root.position.set(car.x,car.y+MOTO.pitchPivot+car.heave,car.z);
      root.rotation.set(car.pitch,car.heading,car.roll,"YZX");
      wheel.rotation.z = -3.4*car.steer;
      const { idle, red } = car.kind.spec;
      gauge.update(sport ? gauges.speedKmh : Math.abs(car.speed)*3.6, idle + gauges.rpm*(red - idle), gauges.gear);
    },
    dispose() {
      root.removeFromParent();
      dash.geometry.dispose(); wheel.geometry.dispose(); material.dispose();
      gauge.dispose();
    },
  };
}

export function createInterior(g: Game, gauges: Gauges) {
  let kit: ReturnType<typeof fittings> | undefined, current = "";
  function hide() { if (kit) kit.root.visible = false; }
  function dispose() { kit?.dispose(); kit = undefined; current = ""; }
  function update(car: Car) {
    const id = car.kind.id;
    if (!g.firstPerson || g.mode !== "drive" || g.photo || g.portraitSpace || g.selfPortrait || !interiorEye(id)) return hide();
    if (!kit || current !== id) {
      dispose();
      current = id;
      kit = fittings(id, gauges);
      g.scene.add(kit.root);
    }
    kit.root.visible = true;
    kit.pose(car);
  }
  return {update,hide,dispose};
}
