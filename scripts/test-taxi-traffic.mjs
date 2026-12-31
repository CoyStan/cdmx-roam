// One full ride per invocation. TAXI_STOP=lola or tere selects a shorter trip.
// Seed 42 used to strand a queue across Reforma at Calle París, then strand
// the cab nose-to-nose with crossing vehicles at Insurgentes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { taxiWorld } from "./taxi-traffic-world.mjs";

const id = process.env.TAXI_STOP ?? "vera", seed = Number(process.env.TAXI_SEED ?? 42);
const hz = 20, dt = 1/hz;

function stopped({ g,fleet,nav }) {
  const rows = [];
  const queue = new Set([...fleet.cars].filter(c=>g.focus.distanceTo(c)<18));
  for (const car of queue) {
    const d = car.ai;
    if (d?.blocker) queue.add(d.blocker);
    const driver = d ? " #"+d.id : " "+car.state;
    const waits = d ? [
      d.red ? "signal" : "", d.blocker ? "behind "+(d.blocker.ai?.id ?? d.blocker.state) : "",
      ...d.holds.map(h=>"junction "+h.k+" through "+h.exit.node),
    ].filter(Boolean).join(", ") : "";
    rows.push(car.kind.id+driver+" at "+car.x.toFixed(1)+", "+car.z.toFixed(1)+" "+waits);
  }
  return Math.round(nav.snapshot.remainingM)+" m left, limit "+g.taxiGuide?.speed+" m/s\n"+rows.join("\n");
}

test("Lafragua to "+id+" with traffic at "+hz+" Hz, seed "+seed,async t=>{
  assert.ok(["vera","lola","tere"].includes(id));
  assert.ok(Number.isSafeInteger(seed));
  const ride = await taxiWorld(id,seed);
  const {g,nav,goal,ctx,crashes,fleet,cab,reservation,tick} = ride;
  try {
    assert.equal(nav.snapshot.destination.id,"story-foto-taxi-"+id);
    assert.equal(reservation()?.vehicle.state,"player","Lafragua departure reserved");
    const distance = nav.snapshot.remainingM;
    let held = 0, longest = 0, braking = false, cleared = false;
    let passedCorner = false, crossing = false;
    // One second to read the route. Thereafter the only inputs are the
    // accelerator and the brake at the marked cafe, never steering or reset.
    for (let frame=0; frame<420*hz; frame++) {
      const gap = Math.hypot(g.focus.x-goal.x,g.focus.z-goal.z);
      // The Vera route passes the café on the opposite carriageway first.
      if (nav.snapshot.remainingM<28 && gap < Math.max(11.5,g.speed*g.speed/20+7)) braking = true;
      g.input.gas = +(frame>=hz && !braking);
      g.input.brake = +braking;
      tick(dt);
      if (process.env.TAXI_TRACE && frame%(hz*5)===0) {
        t.diagnostic(`${frame/hz} s, ${Math.round(nav.snapshot.remainingM)} m left, ${g.speed.toFixed(1)} m/s, guide ${g.taxiGuide?.speed.toFixed(1)}`);
      }
      if (frame===hz) {
        assert.ok([...fleet.cars].some(c=>c.ai && c.speed>0),"live drivers in motion");
        assert.ok([...fleet.cars].some(c=>c.state==="parked"),"roadside parking loaded");
      }
      if (!cleared && nav.snapshot.remainingM<distance-150) {
        assert.equal(reservation(),undefined,"junction released after departure");
        cleared = true;
      }
      // San Luis Potosí crosses the final Orizaba turn from the left.
      // Check an actual encounter, without relying on the AI vehicle ID.
      if (id==="vera" && Math.hypot(g.focus.x-940.97,g.focus.z-1405.15)<5) {
        passedCorner = true;
        for (const car of fleet.cars) {
          if (car.ai && car.x<g.focus.x && Math.sin(car.heading)>.85 &&
              car.speed>.5 && g.focus.distanceTo(car)<12) crossing = true;
        }
      }
      held = ctx.ride.started && !ctx.ride.near && g.speed<1.2 ? held+1 : 0;
      longest = Math.max(held,longest);
      if (held>ride.cycle*hz) assert.fail("No progress over an entire light cycle. "+stopped(ride));
      if (ctx.ride.near && g.speed<1.16) {
        assert.ok(ctx.ride.guided && ctx.ride.started && ctx.ride.slow);
        assert.ok(cleared && ctx.ride.gap<=12);
        assert.ok(Math.cos(g.heading-goal.heading)>.75,"at the passenger's side of the street");
        if (id==="vera") {
          assert.ok(passedCorner,"cleared the last Orizaba turn with 78 m left");
          if (seed===42) assert.ok(crossing,"cross traffic reached the final turn");
        }
        assert.deepEqual(crashes,[],"crashes by metres remaining");
        cab.hotkey("KeyE");
        assert.equal(ctx.next,"friend");
        t.diagnostic(Math.round(distance)+" m in "+(frame/hz).toFixed(1)+" s, longest wait "+longest/hz+" s");
        return;
      }
    }
    assert.fail("Did not reach the passenger. "+stopped(ride));
  } finally { ride.dispose(); }
});
