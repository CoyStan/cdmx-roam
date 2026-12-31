import type { Game } from "../core/types";
import type { Car } from "./fleet";
import type { Gauges } from "./interior";

declare module "../core/types" {
  interface Game { instrumentCluster?: boolean }
}

// The geometry and type are loaded only after taking the driver's seat.
// The main loop also calls paint during tours, when driving itself is asleep.
export function createCockpit(g:Game, gauges: Gauges) {
  let mod:typeof import("./interior")|undefined;
  let fittings:ReturnType<typeof import("./interior").createInterior>|undefined;
  let driver:Car|undefined, pending=false, retry=0, rest=0;
  function dispose() {
    fittings?.dispose();
    fittings=driver=undefined; rest=0;
    g.instrumentCluster = false;
  }
  function load() {
    if (!mod && !pending && retry<=0) {
      pending=true;
      void import("./interior").then(kit=>{mod=kit;}).catch(()=>{retry=15;}).finally(()=>{pending=false;});
    }
  }
  // Until the lazy fitting is ready, sit just above the nose. Looking
  // through a one-sided body from inside exposes the front wheels.
  const hood: [number,number,number] = [0,1.20,1.13];
  function eye(car:Car) {
    const id=car.kind.id;
    if (id!=="vocho_clasico" && id!=="taxi_rosa" && id!=="deportivo") return;
    driver=car;
    if (mod) return mod.interiorEye(id);
    load();
    if (id==="deportivo") return hood;
  }
  function paint(dt:number,override:boolean) {
    if (retry>0) retry-=dt;
    if (!mod && g.mode==="drive" && g.vehicle==="deportivo") load();
    const car=driver;
    driver=undefined;
    g.instrumentCluster = false;
    if (mod && car?.state==="player" && !override && g.mode==="drive" && g.firstPerson && !g.photo && !g.portraitSpace && !g.selfPortrait) {
      rest=0;
      fittings??=mod.createInterior(g,gauges);
      fittings.update(car);
      g.instrumentCluster = car.kind.id==="deportivo";
    } else if (fittings) {
      fittings.hide();
      if ((rest+=dt)>3) dispose();
    }
  }
  return {eye,paint,dispose};
}
