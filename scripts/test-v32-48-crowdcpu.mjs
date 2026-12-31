// Compare the walkers' traffic index against every live car, including
// parked cars that start moving, replacements and asymmetric long bodies.
import assert from "node:assert/strict";
import { createServer } from "vite";

globalThis.location = { search: "", href: "http://127.0.0.1/cdmx-roam/" };
const vite = await createServer({
  configFile: false, cacheDir: ".cache/vite-4658-traffic", logLevel: "error",
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
try {
  const { Footpaths } = await vite.ssrLoadModule("/src/life/footpaths.ts");
  const { Car } = await vite.ssrLoadModule("/src/drive/fleet.ts");
  const focus = { x: 0, z: 0 }, cars = new Set();
  const paths = new Footpaths({ focus }, [], { cars });
  const short = { nose: 2.25, tail: -2, width: 1.82 }, long = { nose: 3.5, tail: -8.75, width: 2.5 };
  function add(slot, x, z, kind) {
    const car = new Car(kind, slot, "parked");
    car.x = x; car.z = z;
    cars.add(car);
    return car;
  }
  let checks = 0, hits = 0;
  function check(x, z, r) {
    const expected = Array.from(cars).some(c => Math.abs(c.x - focus.x) <= 150 &&
      Math.abs(c.z - focus.z) <= 150 && c.reach(x, z) < r);
    assert.equal(paths.vehicle(x, z, r), expected, JSON.stringify({ x, z, r, focus }));
    checks++;
    if (expected) hits++;
  }
  const parked = add(0, -16, 0, short), bus = add(1, 0, 0, long);
  const edge = add(2, 150, 0, short);
  for (let frame = 0; frame < 360; frame++) {
    bus.x = frame * .35 - 65;
    bus.z = 24 * Math.sin(frame * .03);
    bus.heading = frame * .04;
    if (frame === 60) parked.x += 18;
    if (frame === 120) { cars.delete(parked); add(0, -32, 16, long); }
    if (frame === 150) edge.kind = long;
    if (frame === 180) focus.x = -1;
    if (frame === 240) focus.x = 1000;
    if (frame === 300) focus.x = 0;
    paths.traffic();
    for (const r of [.34, .6, 2.7]) {
      for (const c of cars) {
        check(c.x, c.z, r);
        // Probe either side of an actual rotating tail corner.
        for (const extra of [-.001, .001]) {
          const f = c.kind.tail - r - extra, w = c.kind.width / 2;
          check(c.x + f * Math.sin(c.heading) - w * Math.cos(c.heading),
            c.z + f * Math.cos(c.heading) + w * Math.sin(c.heading), r);
        }
      }
      check(-16, 0, r);
      check(parked.x, parked.z, r);
      check(edge.x, edge.z, r);
      check(Math.floor(bus.x / 16) * 16, Math.floor(bus.z / 16) * 16, r);
    }
  }
  cars.clear();
  paths.traffic();
  check(bus.x, bus.z, .34);
  check(edge.x, edge.z, 2.7);
  assert.ok(hits > 0 && hits < checks);
  console.log("PASS traffic index", { checks, hits });
} finally {
  await vite.close();
}
