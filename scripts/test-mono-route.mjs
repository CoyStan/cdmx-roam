// One real El moñito route and one deterministic fleet per invocation.
// Use MONO_REAR=1, MONO_HZ=30 or TAXI_SEED=... for additional passes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { taxiWorld } from "./taxi-traffic-world.mjs";

const hz=Number(process.env.MONO_HZ??20), seed=Number(process.env.TAXI_SEED??42);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function offset(p,forward,right=0) {
  const s=Math.sin(p.heading), c=Math.cos(p.heading);
  return {x:p.x+s*forward-c*right,z:p.z+c*forward+s*right};
}

function curbs({g:{collider},mono,fleet}) {
  const {monoCabs,monoSite,monoBay,monoPickup}=mono;
  const kind=fleet.kinds.taxi_rosa;
  assert.equal(monoPickup,monoCabs[1]);
  assert(distance(...monoCabs)>kind.length+1.4,"room to walk between the two cabs");
  assert(monoSite.onFoot && collider.floor(monoSite.x,monoSite.z,.3,true)>.1);
  assert(!collider.resolve({...monoSite},.5,.15));
  for (const p of [...monoCabs,monoBay]) {
    for (const disc of kind.discs)
      assert(!collider.resolve(offset(p,disc.z),disc.r,.15,.45),"taxi body clear of walls");
    for (const end of [kind.nose,kind.tail]) for (const side of [-1,1]) {
      const q=offset(p,end,side*kind.width/2);
      assert(collider.floor(q.x,q.z,.15)<.05,"taxi corner on asphalt");
    }
    const pavement=offset(p,0,2.6);
    assert(collider.floor(pavement.x,pavement.z,.3,true)>.1,"passenger exits onto pavement");
    assert(!collider.resolve(pavement,.4,.15),"clear passenger exit");
    if (p!==monoBay) {
      assert.equal(collider.sweep(monoSite.x,monoSite.z,p.x,p.z,1.3),1,"visible from Lola’s mark");
      assert(distance(p,monoSite)<7);
    }
  }
}

// Reuse the same loaded streets. Leaving a ride must not complete a
// chapter, even if an old HUD action or skip callback fires afterward.
function replay({g,ctx,nav,ribbon}) {
  let arrivals=0;
  const fresh=()=>ribbon(ctx,nav,()=>{},()=>arrivals++);
  g.lang="es";
  const mount=g.mountTaxi, space=g.portraitSpace={x:-54,z:43,radiusSq:55};
  g.mountTaxi=()=>false;
  assert.throws(fresh,/unavailable/);
  assert.equal(g.portraitSpace,space,"keep the puzzle’s space if the taxi is unavailable");
  g.mountTaxi=mount;
  const canceled=fresh();
  canceled.update(.05);
  assert.match(ctx.ride.line,/listón/);
  assert(ctx.ride.guided);
  ctx.act("guide"); canceled.update(.05);
  assert(!ctx.ride.guided);
  const stale=ctx.act;
  canceled.dispose();
  const replayed=fresh();
  replayed.update(.05);
  assert(ctx.ride.guided,"start fresh, without sharing Mom’s cab preference");
  stale("go"); canceled.skipRide();
  assert.equal(arrivals,0);
  replayed.skipRide(); replayed.skipRide();
  assert.equal(arrivals,1);
  assert(!g.taxiGuide);
  replayed.dispose();
}

test("Lola to Tere with traffic, "+hz+" Hz, seed "+seed,async t=>{
  assert([20,24,30,60].includes(hz) && Number.isSafeInteger(seed));
  const world=await taxiWorld("mono",seed);
  const {g,cab,ctx,crashes,fleet,goal,nav,tick}=world;
  try {
    curbs(world);
    const route=nav.snapshot.route;
    assert(route.distanceM>3000 && route.distanceM<3250);
    assert.equal(nav.snapshot.destination.id,"story-foto-taxi-mono");
    assert.equal(nav.snapshot.destination.name,"Tere · Bellas Artes");
    assert.equal(world.reservation(),undefined,"no Lafragua traffic hold");
    assert.equal(ctx.trip.speaker.es,"Lola");
    assert(!ctx.hasPhoto && !ctx.trip.assistKey);
    assert(cab.driving() && typeof cab.skipRide==="function");
    assert(cab.hotkey("KeyB")); assert(ctx.opened);
    cab.hotkey("KeyR"); cab.update(.01);
    assert(!ctx.ride.guided && !g.taxiGuide);
    cab.hotkey("KeyR"); cab.update(.01);
    assert(ctx.ride.guided && g.taxiGuide);
    g.paused=true;
    cab.skipRide(); assert(!ctx.next);
    g.paused=false;
    cab.hotkey("KeyE"); cab.afterRender?.();
    assert(!ctx.preview && !ctx.next,"no shutter and no early delivery");

    const heard=new Set();
    let held=0,longest=0,brake=false,reached=false;
    for (let frame=0;frame<hz*420;frame++) {
      const gap=distance(g.focus,goal);
      if (nav.snapshot.remainingM<28 && gap<Math.max(11.5,g.speed*g.speed/20+7)) brake=true;
      g.input.gas=+(frame>=hz && !brake);
      g.input.brake=+brake;
      tick(1/hz);
      // The cab can now pull away within the first 20 Hz gas frame.
      // Check the whole idle interval and the first real movement.
      if (frame<hz) assert(!ctx.ride.started,"ride started before pressing Gas");
      if (frame>=hz && g.speed>.05) assert(ctx.ride.started,"missed the first pull away");
      if (frame===hz) {
        assert([...fleet.cars].some(c=>c.ai && c.speed>0),"moving traffic");
        assert([...fleet.cars].some(c=>c.state==="parked"),"parked cars");
      }
      if (ctx.ride.started && !ctx.ride.near && ctx.ride.line) heard.add(ctx.ride.line);
      held=ctx.ride.started && !ctx.ride.near && g.speed<1.2 ? held+1 : 0;
      longest=Math.max(held,longest);
      assert(held<world.cycle*hz,"long queue at "+Math.round(nav.snapshot.remainingM)+" m remaining");
      if (!ctx.ride.near) continue;
      assert(!g.taxiGuide,"manual final stop");
      if (g.speed>1.42) { cab.hotkey("KeyE"); assert(!ctx.next); }
      if (g.speed>1) continue;
      assert(ctx.ride.slow && ctx.ride.started && ctx.ride.gap<=12);
      assert(Math.cos(g.heading-goal.heading)>.85,"eastbound on Juárez");
      assert.deepEqual(crashes,[]);
      cab.hotkey("KeyE");
      assert.equal(ctx.next,"knot");
      assert([...heard].some(line=>line.includes("red light")));
      assert([...heard].some(line=>line.includes("slip knot")));
      assert([...heard].some(line=>line.includes("Double knot.")));
      t.diagnostic(Math.round(route.distanceM)+" m, "+(frame/hz).toFixed(1)+" s, "+
        "longest queue "+(longest/hz).toFixed(1)+" s, "+heard.size+" lines, stopped "+
        ctx.ride.gap.toFixed(1)+" m away");
      reached=true;
      break;
    }
    assert(reached);
    cab.dispose();
    assert(!g.taxiGuide && !nav.snapshot.destination);
    replay(world);
  } finally { world.dispose(); }
});
