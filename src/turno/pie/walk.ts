import { pieSite } from "./info";
import type { PieAct } from "./save";

type Point={x:number,z:number};
type Parked=Point & {heading:number,kind?:{length:number,width:number}};

// End the road route on a drivable street. The market hall crosses the
// graph's nearest segment of Comonfort, so we use Libertad on its north side.
const kerbs={
  market:{x:3402.33,z:-1921.21},  // Libertad, before the right turn
  baile:{x:-192,z:1743.55},       // Michoacán, park gate between the cars
  issue:{x:-2124.4,z:10219.65},   // Circuito Escolar, west of the library
};
export function curb(id:PieAct):Point|undefined {
  return id==="window"?undefined:kerbs[id];
}

const corner={x:3403.72,z:-1918.90},comonfort={x:3402.94,z:-1905.4},apron={x:3401.71,z:-1893};
const crossing={x:-184.1,z:1744.62},gate={x:-182.46,z:1738.50};
const benches={x:-192.02,z:1721.33},clock={x:-189.49,z:1711.33};
const stage={x:-189.48,z:1702.33};
const aisle={x:-2124.5,z:10221.69},verge={x:-2124.5,z:10223.8};
const entry={x:-2108.05,z:10318.4},exit={x:-2106.52,z:10331.2};
const library={x:-2105.2,z:10388.4},lawn={x:-2067.2,z:10432.8},east={x:-2054.35,z:10433};

// The gates depend on the player's current side of each obstacle. They
// work after getting out early, walking past a turn, or approaching on foot
// from the Atlas. No route state or collision queries in the frame loop.
function next(id:PieAct,from:Point):Point|undefined {
  const {x,z}=from;
  if(id==="market") {
    if(x<3381||x>3424||z< -1938||z> -1878)return;
    if(z< -1919 || z< -1917 && x<3401.4)return corner;
    if(z< -1907)return comonfort;
    if(z< -1894)return apron;
    return pieSite.market;
  }
  if(id==="baile") {
    if(x< -215||x> -169||z<1685||z>1762)return;
    // Cross between the parked cars. These two lines follow the kerb.
    if(x< -186.7 && z>1741.69+.308*(x+192))return crossing;
    if(z>1739.5+.308*(x+182.46))return gate;
    if(z>1723)return benches;
    if(z>1712.6)return clock;
    if(z>1703.3)return stage;
    return pieSite.baile;
  }
  if(id==="issue") {
    // Narrow opening through the wall west of Biblioteca Central. Aim
    // down its axis before entering, then round the library's SW corner.
    if(x< -2160||x> -2015||z<10201||z>10460)return;
    if(z<10320 && x> -2085)return;
    if(z<10222.65-.13*(x+2124.5))return Math.abs(x+2124.5)>3?aisle:verge;
    if(z<10316.8 || z<10322 && Math.abs(x-entry.x)>1.7)return entry;
    if(z<10329.7)return exit;
    if(z<10386 && x< -2098)return library;
    if(z<10431.5 && x< -2066)return lawn;
    if(z<10430 && x> -2066 && x< -2054)return east;
    return pieSite.issue;
  }
  const point=pieSite.window;
  if((x-point.x)**2+(z-point.z)**2<23**2)return point;
}

// Driving.leave can put the player on either side. For a crossing, first
// walk parallel to the vehicle, then clear its nearest end before turning.
export function finalWalk(id:PieAct,from:Point,car?:Parked):Point|undefined {
  const target=next(id,from),drop=curb(id);
  if(!target||!drop||!car||(car.x-drop.x)**2+(car.z-drop.z)**2>24**2)return target;
  const dx=from.x-car.x,dz=from.z-car.z,end=(car.kind?.length??4.9)*.5+.58;
  if(dx*dx+dz*dz>(end+2.7)**2)return target;
  const s=Math.sin(car.heading),c=Math.cos(car.heading);
  const forward=dx*s+dz*c,lateral=dx*c-dz*s;
  const tx=target.x-car.x,tz=target.z-car.z,ahead=tx*s+tz*c;
  const side=tx*c-tz*s>0?1:-1,clearance=(car.kind?.width??1.92)*.5+.48;
  const clearEnd=Math.abs(forward)>end-.29;
  const passed=clearEnd && lateral*side>0 && forward*(ahead-forward)>0;
  if(lateral*side>=clearance-.13 || Math.abs(forward)>end+.9 || passed)return target;
  const along=end*(clearEnd?Math.sign(forward):ahead>0?1:-1);
  const across=clearance*(clearEnd?side:-side);
  return {x:car.x+s*along+c*across,z:car.z+c*along-s*across};
}
