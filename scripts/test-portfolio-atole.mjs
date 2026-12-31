// Run with node scripts/test-portfolio-atole.mjs. No scene, browser or audio.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "rolldown/utils";

async function load(file) {
  const url = new URL("../src/" + file + ".ts", import.meta.url);
  const js = transformSync(url.pathname, readFileSync(url, "utf8")).code;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
}
const { createCup } = await load("turno/portfolio/atole");
const { advance, createBody, STEP, wrap } = await load("drive/body");
// Physics-only fixture from extra_drivable_vehicles.ts. No meshes or WebGL.
const spec = {
  motorcycle: true, wheelbase: 1.395, wheelRadius: .235, reverseKmh: 10,
  accel: 11.6, brake: 14.9, steerLow: 42 * Math.PI / 180, steerHigh: 4.4 * Math.PI / 180,
  yawResponse: 14.1, cornering: 1.4, grip: 9.6, driftGrip: 2.1, driftYaw: 1.15,
  suspension: { frequency: 12.2, damping: .68, pitch: .007, roll: -.017, bounce: .009 },
};

// Match driving.ts's keyboard ramps and fixed physics, sample the cup once
// per presented frame. Start near -π so the first right crosses the seam.
function ride(fps) {
  const dt = 1 / fps, body = createBody(0, 0, -3.08), cup = createCup();
  const input = { steer: 0, throttle: 0, brake: 0, handbrake: false };
  const ease = (rate) => 1 - Math.exp(-rate * dt);
  let peak = 0, warning = false;
  cup.step(dt, 0, body.heading, 0);
  function drive(seconds, gas = 0, brake = 0, steer = 0) {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      input.throttle += (gas - input.throttle) * ease(gas > input.throttle ? 6 : 14);
      input.brake += (brake - input.brake) * ease(brake > input.brake ? 11 : 20);
      if (!gas && input.throttle < .05) input.throttle = 0;
      if (!brake && input.brake < .05) input.brake = 0;
      const unwind = Math.abs(steer) < Math.abs(input.steer) || steer * input.steer < 0;
      input.steer += (steer - input.steer) * ease(unwind ? 28 : 9);
      for (let j = 0; j < Math.round(dt / STEP); j++) advance(body, spec, 128 / 3.6, input);
      cup.step(dt, Math.hypot(body.vx, body.vz), body.heading, body.roll);
      peak = Math.max(peak, Math.hypot(cup.side, cup.forward));
      warning ||= cup.warning;
    }
  }
  return { drive, cup, body, get peak() { return peak; }, get warning() { return warning; } };
}

for (const fps of [20, 30, 60, 120]) {
  test(fps + " Hz · city blocks, ordinary turns and straight stop keep the tip", () => {
    const r = ride(fps);
    for (const right of [1, 1, -1, 1, -1, -1]) {
      r.drive(2, 1);
      r.drive(2);
      for (let j = 0; j < fps * 2 && r.body.forward > 8; j++) r.drive(1 / fps, 0, 1);
      r.drive(.45);
      const start = r.body.heading;
      r.drive(1.25, .14, 0, right * .7);
      r.drive(.3);
      const degrees = wrap(start - r.body.heading) * right * 180 / Math.PI;
      assert.ok(degrees >= 65 && degrees <= 115, "turn measured " + degrees);
    }
    r.drive(2, 1);
    r.drive(2.5, 0, 1);
    assert.ok(Math.abs(r.body.forward) < .01);
    assert.equal(r.cup.intact(), true, "peak slope " + r.peak);
    assert.equal(r.cup.percent, 100);
    assert.ok(r.peak > .45);
  });

  test(fps + " Hz · full keyboard input on either side leaves room for error", () => {
    for (const steer of [1, -1]) {
      const r = ride(fps);
      r.drive(.9, 1);
      r.drive(.7, 1, 0, steer);
      r.drive(.4, 0, 0, -steer);
      r.drive(.4);
      r.drive(2, 0, 1);
      assert.ok(r.warning && r.cup.intact());
    }
  });

  test(fps + " Hz · braking into a fast corner spills atole, a straight stop does not", () => {
    for (const steer of [1, 0, -1]) {
      const r = ride(fps);
      r.drive(2.4, 1);
      r.drive(2, 0, 1, steer);
      assert.equal(r.warning, !!steer);
      assert.equal(r.cup.intact(), !steer, "peak slope " + r.peak);
      assert.equal(r.cup.percent < 100, !!steer);
    }
  });
}

test("brush a mirror, settle, hit a wall, still have a drink to deliver", () => {
  const cup = createCup();
  cup.step(.05, 8, 0, 0);
  cup.bump(.17);
  cup.step(.05, 8, 0, 0);
  assert.ok(cup.forward > 0);
  for (let i = 0; i < 60; i++) cup.step(.05, 8, 0, 0);
  assert.ok(cup.intact() && Math.abs(cup.forward) < .001);
  cup.bump(.65);
  assert.ok(!cup.intact() && cup.splash > 0);
  const left = cup.percent;
  for (let i = 0; i < 20; i++) cup.bump(1);
  assert.ok(cup.percent > 0 && cup.percent < left);
});

test("tab suspension and a heading wrap are harmless", () => {
  const cup = createCup();
  cup.step(1 / 30, 18, -Math.PI + .002, 0);
  cup.step(1 / 30, 18, Math.PI - .002, 0);
  assert.ok(cup.side > 0 && cup.side < .05);
  cup.step(4, 0, 0, 0);
  for (let i = 0; i < 30; i++) cup.step(1 / 30, 0, 0, 0);
  assert.ok(cup.intact() && !cup.warning);
});

test("lean into a bend to offset the rise of the liquid", () => {
  function bend(roll) {
    const cup = createCup();
    for (let i = 0; i <= 60; i++) cup.step(1 / 60, 8, -i / 60, roll);
    return cup.side;
  }
  assert.ok(bend(.4) > 0 && bend(.4) < .5 * bend(0));
});
