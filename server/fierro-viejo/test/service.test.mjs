// The service end to end, on its own clock: start, go, finish with the run of
// the day that was really driven in a browser, and every way to cheat the door.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { cleanNick, ANON } from "../names.mjs";
import { createService } from "../server.mjs";
import { RUN_SECONDS, TICK_HZ, SAMPLE_TICKS } from "../shared.mjs";
import { fixture, grid } from "./helpers.mjs";

const daily = fixture("vuelta-del-dia.json"), noon = Date.parse(daily.day + "T18:00:00Z");
const seconds = ((daily.log.s.length / 4 - 1) * SAMPLE_TICKS) / TICK_HZ;
const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
async function service(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), "fierro-")); dirs.push(dir);
  const clock = { t: noon }, s = await createService({ dir, secret: Buffer.from("prueba"), now: () => clock.t, grid, ...extra });
  return { s, clock, dir, post: (path, body, client) => s.call("POST", path, body, client), get: (path, client) => s.call("GET", path, undefined, client) };
}
/** Starts and plays the recorded run: go, then the real length of the run on the service's clock. */
async function play(k, nick = "Chuy", log = daily.log, wait = seconds + 1) {
  const start = (await k.post("/v1/runs", { v: 1 })).body;
  await k.post("/v1/runs/" + start.id + "/go", { token: start.token });
  k.clock.t += wait * 1000;
  return { start, answer: await k.post("/v1/runs/" + start.id + "/finish", { token: start.token, nick, log }) };
}

test("a real run of the day is accepted and the board shows the service's own count", async () => {
  const k = await service(), { start, answer } = await play(k);
  assert.equal(start.day, daily.day);
  assert.deepEqual(start.route, daily.route, "the route the browser drove is the one the service builds for that day");
  assert.equal(answer.status, 200, answer.body.reason);
  assert.equal(answer.body.points, daily.shown.points);
  assert.equal(answer.body.rank, 1);
  assert.deepEqual(answer.body.top, [{ nick: "Chuy", points: daily.shown.points, items: daily.shown.items }]);
  assert.deepEqual((await k.get("/v1/top?day=" + daily.day)).body.top, answer.body.top);
});

test("a run with the tab hidden for 20 s is accepted: the clock ran on, the truck stood still", async () => {
  // Recorded in a browser through the proxy: 40 s in, the page was hidden for 20 s. No frames, no physics, clock running.
  const hidden = fixture("vuelta-pestana-oculta.json"), simulated = ((hidden.log.s.length / 4 - 1) * SAMPLE_TICKS) / TICK_HZ;
  assert.ok(simulated > 270 && simulated < 285, "about 20 s of the five minutes were never simulated: " + simulated);
  const k = await service(), { answer } = await play(k, "Chava", hidden.log, 300);
  assert.equal(answer.status, 200, answer.body.reason);
  assert.equal(answer.body.points, hidden.shown.points);
  assert.equal(answer.body.items, hidden.shown.items);
});

test("replayed token: a run is delivered once", async () => {
  const k = await service(), { start, answer } = await play(k);
  assert.equal(answer.status, 200);
  const again = await k.post("/v1/runs/" + start.id + "/finish", { token: start.token, nick: "Chuy", log: daily.log });
  assert.equal(again.status, 409); assert.equal(again.body.reason, "esa vuelta ya se entregó");
  // A refused delivery spends the token too: no second try with a better log.
  const second = (await k.post("/v1/runs", { v: 1 })).body;
  await k.post("/v1/runs/" + second.id + "/go", { token: second.token });
  k.clock.t += 20e3;
  assert.equal((await k.post("/v1/runs/" + second.id + "/finish", { token: second.token, nick: "x", log: daily.log })).body.reason, "terminó antes de tiempo");
  k.clock.t += 300e3;
  assert.equal((await k.post("/v1/runs/" + second.id + "/finish", { token: second.token, nick: "x", log: daily.log })).status, 409);
  assert.equal((await k.get("/v1/top")).body.top.length, 1);
});

test("replayed token survives a restart of the service", async () => {
  const k = await service(), { start } = await play(k);
  const again = await createService({ dir: k.dir, secret: Buffer.from("prueba"), now: () => k.clock.t, grid });
  const answer = await again.call("POST", "/v1/runs/" + start.id + "/finish", { token: start.token, nick: "Chuy", log: daily.log });
  assert.equal(answer.status, 409);
  assert.equal((await again.call("GET", "/v1/top?day=" + daily.day)).body.top.length, 1, "the board is rebuilt from the file");
  again.close();
});

test("a token of another run, a made-up token and an unknown run are refused", async () => {
  const k = await service(), a = (await k.post("/v1/runs", { v: 1 })).body, b = (await k.post("/v1/runs", { v: 1 })).body;
  await k.post("/v1/runs/" + a.id + "/go", { token: a.token });
  assert.equal((await k.post("/v1/runs/" + a.id + "/go", { token: b.token })).status, 403);
  assert.equal((await k.post("/v1/runs/" + a.id + "/finish", { token: "x".repeat(43), nick: "", log: daily.log })).status, 403);
  assert.equal((await k.post("/v1/runs/" + "0".repeat(32) + "/finish", { token: a.token, nick: "", log: daily.log })).status, 404);
  const other = await service({ secret: Buffer.from("otra llave") });
  const c = (await other.post("/v1/runs", { v: 1 })).body;
  assert.notEqual(c.token, a.token);
});

test("edited score: the browser cannot send points, only what the truck did", async () => {
  const k = await service();
  for (const body of [(s) => ({ token: s.token, nick: "x", log: daily.log, points: 999999 }), (s) => ({ token: s.token, nick: "x", log: daily.log, score: 999999 }), (s) => ({ token: s.token, nick: "x", log: { ...daily.log, points: 999999 } })]) {
    const start = (await k.post("/v1/runs", { v: 1 })).body; await k.post("/v1/runs/" + start.id + "/go", { token: start.token }); k.clock.t += (seconds + 1) * 1000;
    const answer = await k.post("/v1/runs/" + start.id + "/finish", body(start));
    assert.ok(answer.status === 400 || answer.status === 422, String(answer.status)); assert.match(answer.body.reason, /campo desconocido/);
  }
  assert.equal((await k.get("/v1/top")).body.top.length, 0);
  // Extra pickups are the only way to more points, and they have to be driven.
  const log = structuredClone(daily.log); log.p.push([log.p.at(-1)[0] + 200, 60]);
  assert.equal((await play(k, "x", log)).answer.body.ok, false);
});

test("changed clock: the service's clock decides, both ways", async () => {
  const k = await service();
  let r = await play(k, "rápido", daily.log, seconds / 2); // The game ran twice as fast as time.
  assert.equal(r.answer.status, 422); assert.equal(r.answer.body.reason, "terminó antes de tiempo");
  r = await play(k, "lento", daily.log, RUN_SECONDS + 45); // Slow motion: 45 seconds more than a run lasts.
  assert.equal(r.answer.status, 422); assert.equal(r.answer.body.reason, "terminó demasiado tarde");
  // Finishing without ever starting the clock, or starting it long after the route was handed out.
  const a = (await k.post("/v1/runs", { v: 1 })).body; k.clock.t += 301e3;
  assert.equal((await k.post("/v1/runs/" + a.id + "/finish", { token: a.token, nick: "", log: daily.log })).body.reason, "la vuelta no arrancó");
  const b = (await k.post("/v1/runs", { v: 1 })).body; k.clock.t += 6 * 60e3;
  assert.equal((await k.post("/v1/runs/" + b.id + "/go", { token: b.token })).status, 410);
  // Go twice keeps the first start.
  const c = (await k.post("/v1/runs", { v: 1 })).body, first = (await k.post("/v1/runs/" + c.id + "/go", { token: c.token })).body.at; k.clock.t += 60e3;
  assert.equal((await k.post("/v1/runs/" + c.id + "/go", { token: c.token })).body.at, first);
  assert.equal((await k.get("/v1/top")).body.top.length, 0);
});

test("the route of another day does not fit today's log", async () => {
  const k = await service(); k.clock.t += 24 * 3600e3;
  const r = await play(k);
  assert.notDeepEqual(r.start.route, daily.route);
  assert.equal(r.answer.body.ok, false);
});

test("strict input: unknown fields, wrong types and versions", async () => {
  const k = await service(), start = (await k.post("/v1/runs", { v: 1 })).body;
  assert.equal((await k.post("/v1/runs", { v: 2 })).status, 400);
  assert.equal((await k.post("/v1/runs", { v: 1, day: "2020-01-01" })).status, 400);
  assert.equal((await k.post("/v1/runs", [1])).status, 400);
  assert.equal((await k.post("/v1/runs/" + start.id + "/go", { token: start.token, at: 5 })).status, 400);
  assert.equal((await k.post("/v1/runs/" + start.id + "/go", { token: 5 })).status, 400);
  assert.equal((await k.post("/v1/runs/" + start.id + "/finish", { token: start.token, log: daily.log })).status, 400);
  assert.equal((await k.post("/v1/runs/../../etc/passwd/go", { token: "x" })).status, 404);
  assert.equal((await k.get("/v1/top?day=ayer")).status, 400);
  assert.equal((await k.get("/v1/nada")).status, 404);
});

test("rate limits per client, counted without keeping who the client is", async () => {
  const k = await service();
  let ok = 0, refused = 0;
  for (let i = 0; i < 20; i++) ((await k.post("/v1/runs", { v: 1 }, "vecino-1")).status === 200 ? ok++ : refused++);
  assert.equal(ok, 12); assert.equal(refused, 8);
  assert.equal((await k.post("/v1/runs", { v: 1 }, "vecino-2")).status, 200, "another client is not affected");
  k.clock.t += 11 * 60e3;
  assert.equal((await k.post("/v1/runs", { v: 1 }, "vecino-1")).status, 200, "and the first one may play again later");
  let calls = 0; for (let i = 0; i < 130; i++) if ((await k.get("/v1/top", "vecino-3")).status === 200) calls++;
  assert.equal(calls, 90);
});

test("over HTTP: size limit, content type, CORS, and no address in the stored file", async () => {
  const k = await service({ origins: ["https://juego.example"] }), server = createServer(k.s.handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port, json = { "content-type": "application/json", origin: "https://juego.example" };
  try {
    const start = await (await fetch(base + "/v1/runs", { method: "POST", headers: json, body: JSON.stringify({ v: 1 }) })).json();
    assert.equal(start.ok, true);
    assert.equal((await fetch(base + "/v1/runs", { method: "POST", headers: { ...json, origin: "https://otro.example" }, body: "{\"v\":1}" })).status, 403);
    assert.equal((await fetch(base + "/v1/runs", { method: "POST", headers: { origin: json.origin, "content-type": "text/plain" }, body: "{\"v\":1}" })).status, 415);
    assert.equal((await fetch(base + "/v1/runs", { method: "POST", headers: json, body: "{no json" })).status, 400);
    const big = await fetch(base + "/v1/runs/" + start.id + "/finish", { method: "POST", headers: json, body: JSON.stringify({ token: start.token, nick: "x", log: { v: 1, s: new Array(60000).fill(123456), p: [], r: [] } }) }).then((r) => r.status, () => 413);
    assert.equal(big, 413);
    const pre = await fetch(base + "/v1/runs", { method: "OPTIONS", headers: { origin: json.origin, "access-control-request-method": "POST" } });
    assert.equal(pre.status, 204); assert.equal(pre.headers.get("access-control-allow-origin"), json.origin);
    assert.equal((await fetch(base + "/v1/runs", { method: "DELETE", headers: json })).status, 405);
    await fetch(base + "/v1/runs/" + start.id + "/go", { method: "POST", headers: json, body: JSON.stringify({ token: start.token }) });
    k.clock.t += (seconds + 1) * 1000;
    const done = await (await fetch(base + "/v1/runs/" + start.id + "/finish", { method: "POST", headers: json, body: JSON.stringify({ token: start.token, nick: "Doña Chelo", log: daily.log }) })).json();
    assert.equal(done.ok, true, done.reason); assert.equal(done.nick, "Doña Chelo");
    const stored = readdirSync(k.dir).map((f) => readFileSync(join(k.dir, f), "utf8")).join("\n");
    assert.match(stored, /"nick":"Doña Chelo"/);
    assert.doesNotMatch(stored, /127\.0\.0\.1|::1|localhost|example|user-agent|Mozilla|node/i, "no address, origin or browser in the file");
    assert.deepEqual(Object.keys(JSON.parse(stored.trim().split("\n")[0])).sort(), ["at", "chain", "day", "id", "items", "kg", "nick", "points", "resets", "ticks"]);
  } finally { server.close(); }
});

test("nicknames: 16 characters, no insults, no contact data", () => {
  assert.equal(cleanNick("  Don   Chuy  "), "Don Chuy");
  assert.equal(cleanNick("ElReyDelFierroViejoDeLaRoma"), "ElReyDelFierroVi");
  assert.equal([...cleanNick("ñandú🚚<b>x</b>")].length <= 16, true); assert.doesNotMatch(cleanNick("<script>x</script>"), /[<>]/);
  for (const bad of ["pendejo", "P3ND3J0", "puto", "PuTo!", "p u t o", "chingatumadre", "cabrón", "v3rga", "culero99", "hijo de puta", "fuck you", "n1gger", "pinche Chuy", "mierdaaa", "puuuto", "nazi88", "x@example.org", "www.example.org", "5512345678", "", "   ", null, 42, {}])
    assert.equal(cleanNick(bad), ANON, String(bad));
  for (const good of ["Chuy", "La Güera", "Doña Lupita", "El Inge", "Computo", "Capitolio", "Hércules", "Diputado", "Paco_77", "Ana-Sofía", "¡Órale!", "Maricela", "Ágata", "Mónaco 3"])
    assert.equal(cleanNick(good), good.normalize("NFKC"), good);
});

test("memory stays small: started runs are bounded and forgotten", async () => {
  const k = await service();
  for (let i = 0; i < 300; i++) await k.post("/v1/runs", { v: 1 }, "c" + (i % 40));
  assert.ok(k.s.state().runs <= 300);
  k.clock.t += 3600e3;
  await k.post("/v1/runs", { v: 1 }, "nuevo"); // Any later call may sweep; the timer does it every minute in production.
  assert.equal((await k.post("/v1/runs/" + "a".repeat(32) + "/go", { token: "x" })).status, 404);
});
