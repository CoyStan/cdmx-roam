// Fierro viejo: five minutes, one old pickup and the things the neighbours
// leave on the sidewalk. This file is the whole session, from the first card
// to the last. It arrives with the mission and leaves nothing behind.
import { Matrix4, Quaternion, Vector3 } from "three";
import { readPack } from "../../core/pack";
import { params } from "../../core/config";
import type { Game, Place } from "../../core/types";
import type { Body } from "../../drive/body";
import { drive } from "../../drive/driving";
import type { Car, Fleet } from "../../drive/fleet";
import { notices } from "./labels";
import { createFierroAudio } from "./audio";
import { createFierroHud, LETTER, TIER, type Result, type StartChoice } from "./hud";
import { board, hasBoard, scores, type Board, type Refusal, type Ticket } from "./net";
import { createOwners, type Owner } from "./owners";
import { BED, installTruck, setLoad, TRUCK_ID } from "./truck";
import { createPile, createThings, type Thing } from "./things";
import { buildRoute, mexicoDate, random, routeInMetres, type RawRoute, type Route, type RouteItem, type Spots } from "./shared/route.mjs";
import {
  ACTIVE, CHAIN_SECONDS, KINDS, MAX_RESETS, PICK_HOLD_TICKS, PICK_RADIUS, PICK_SPEED, RESET_PENALTY_SECONDS, RESET_REACH,
  RUN_SECONDS, SAMPLE_TICKS, TICK_HZ, VERSION, multiplier,
} from "./shared/rules.mjs";
import { validateRun, type RunLog } from "./shared/validate.mjs";

export type Deps = {
  fleet: Fleet;
  /** A tour or a story owns the player. */
  busy(): boolean;
  stopTour(): void;
  showRadar(): void;
  clearRoute(): void;
  closeModal(): void;
  /** Extra layer of the atlas, or null to remove it. */
  atlasPins(draw: ((c: CanvasRenderingContext2D, sx: (x: number) => number, sy: (z: number) => number) => void) | null): void;
};
type Phase = "card" | "load" | "count" | "run" | "over" | "end" | "closed";
type Live = { item: RouteItem; thing: Thing; owner: Owner | null; yaw: number; called: boolean; ground: number };
type Flight = { thing: Thing; kind: number; from: Vector3; turn: Quaternion; slot: ReturnType<ReturnType<typeof createPile>["reserve"]>; t: number; chain: number; axis: Vector3 };

const WOMEN = ["Doña Chelo", "Doña Lupita", "La seño Paty", "Doña Mary", "La Güera", "Doña Tere"], MEN = ["Don Chuy", "Don Beto", "El Brayan", "Don Rober", "El Inge", "Don Toño"];
const CALLS = ["¡Acá, joven, acá!", "¡Fierro viejo, espéreme!", "¡Aquí, aquí, no se me vaya!", "¡Joven, acá tengo algo!", "¡Párele, párele!"];
const THANKS: string[][] = [
  ["Calienta el plato, pero no la comida.", "Ya nomás daba vueltas y hacía luz."],
  ["Fue bote, fue asador, fue de todo.", "Era del agua, de cuando no caía."],
  ["Veinte años de siestas, cuídemelo.", "Trae más resortes sueltos que un pesero."],
  ["Rechina aunque nadie se le suba.", "Aguantó tres mudanzas y un temblor."],
  ["Ahí salieron los mejores frijoles.", "Le falta una perilla… y el horno."],
  ["Camina sola por todo el patio.", "Ya nomás centrifugaba corajes."],
  ["Ya nomás enfriaba los recuerdos.", "Se va con todo e imanes.", "Hacía más ruido que mi compadre."],
];
const ANY = ["¡Dios se lo pague, joven!", "Lléveselo antes de que me arrepienta.", "Con cuidado, que pesa.", "¡Por fin! Ya estorbaba un montón.", "Ahí le encargo, ¿eh?"];
const FLIGHT_SECONDS = .62;

let spotsCache: Promise<Spots> | undefined;
const loadSpots = () => spotsCache ??= readPack<{ p: Int16Array; h: Uint8Array }>("fierro-viejo/puntos-v1.bin").then((pack) => ({ p: pack.arrays.p, h: pack.arrays.h }))
  .catch((e) => { spotsCache = undefined; throw e; });
const listening = new WeakSet<Game>();
let arrive: ((p: Place) => void) | undefined;

export function openFierro(g: Game, deps: Deps, closed: () => void) {
  const touchUi = g.quality.mobile || matchMedia("(pointer:coarse)").matches || !!document.querySelector("#ui.fingers");
  const hud = createFierroHud(touchUi), audio = createFierroAudio(g);
  // Parameters made for testing may place the camera or drop systems: no board with them.
  const official = !["cam", "only", "dyn", "at"].some((k) => params.has(k));
  let phase: Phase = "card", choice: StartChoice = { mode: "daily", nick: scores.nick() };
  let owners: Awaited<ReturnType<typeof createOwners>> | undefined, things: ReturnType<typeof createThings> | undefined, pile: ReturnType<typeof createPile> | undefined;
  let raw!: RawRoute, route!: Route, ticket: Ticket | null = null, day = mexicoDate(), truck: Car | null = null, kindHeight = 0;
  let starting: Promise<Refusal | null> | undefined, refusal: Refusal | null = null;
  // The run itself. Ticks are physics steps: 120 a second, whatever the screen does.
  let tick = 0, startWall = 0, penalty = 0, expected = false, voided = "", px = 0, pz = 0, holding = -1, held = 0, next = 0;
  let samples: number[] = [], picks: [number, number][] = [], resets: number[] = [];
  let total = 0, chain = -1, lastPick = -1e9, kg = 0, bestChain = 0;
  const hold = { x: 0, z: 0, heading: 0 }, road = { x: 0, z: 0, heading: 0, at: 0 };
  let live: Live[] = [], flights: Flight[] = [], leaving: { owner: Owner; until: number }[] = [], events: { item: RouteItem; gain: number; chain: number }[] = [];
  let time = 0, counted = 0, countStep = -1, overAt = 0, pinAt = 0, roadAt = 0, lastHeading = 0, lastSpeed = 0, noteAt = 0, sent: Promise<Board | null> | undefined, pictured = false;
  const matrix = new Matrix4(), m = new Matrix4(), tmp = new Matrix4(), qa = new Quaternion(), qb = new Quaternion(), spin = new Quaternion(), va = new Vector3(), vb = new Vector3(), one = new Vector3(1, 1, 1), up = new Vector3(0, 1, 0);
  const seeded = random("fierro-look|" + Date.now()), rnd = () => seeded(1 << 20) / (1 << 20);

  if (!listening.has(g)) { listening.add(g); g.on("teleport", (p: Place) => { if (p?.id === "fierro") arrive?.(p); }); }
  const watch = setInterval(() => { if (phase === "run" && left() <= 0) { deps.closeModal(); end(); } }, 400);
  const onKey = (e: KeyboardEvent) => {
    if (phase !== "run" && phase !== "count" && phase !== "over" && phase !== "load") return;
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.matches?.("input, textarea, select")) return;
    // Tour, passport, photos, garage and getting out wait until the run is over.
    if (["KeyT", "KeyL", "KeyP", "KeyC", "Tab", "KeyE", "KeyQ", "Enter"].includes(e.code) || (e.code === "KeyG" && e.shiftKey && phase !== "run")) { if (!(e.code === "KeyT" && e.shiftKey)) { e.stopImmediatePropagation(); if (e.code === "Tab") e.preventDefault(); } return; }
    if (e.repeat || g.paused || phase !== "run") return;
    if (e.code === "KeyB") { e.stopImmediatePropagation(); bocina(); } else if (e.code === "KeyZ") { e.stopImmediatePropagation(); reset(); }
  };
  hud.onHorn(bocina); hud.onReset(reset); hud.horn(audio.level);

  const left = () => RUN_SECONDS - penalty - Math.max((performance.now() - startWall) / 1000, tick / TICK_HZ);
  const active = () => live.map((l) => l.item);
  function bocina() { hud.horn(audio.cycle()); if (audio.level < 2 && truck) audio.shout(time, truck.x, truck.z, truck.heading, true); }
  function note(text: string) { if (time - noteAt < 1.2) return; noteAt = time; hud.note(text, time); }
  function localOnly(why: Refusal) {
    if (why === "expired") return notices.expired;
    return notices.refused;
  }

  function showStart() {
    phase = "card";
    const today = mexicoDate();
    const card = hud.start(today, scores.day(today)?.points ?? null, scores.nick(), hasBoard, official, (c) => { choice = official ? c : { ...c, mode: "practice" }; if (hasBoard) scores.setNick(c.nick); void begin(); }, close);
    if (hasBoard) void board.top(today).then((rows) => { if (phase === "card" && rows && today === mexicoDate()) card.top(rows); });
  }

  async function begin() {
    if (deps.busy() || g.mode === "title" || g.photo) { hud.loading(notices.busy); setTimeout(close, 1800); return; }
    phase = "load"; hud.loading(notices.warming); deps.closeModal(); deps.stopTour(); deps.clearRoute(); deps.showRadar();
    try {
      const [spots, people] = await Promise.all([loadSpots(), owners ? Promise.resolve(owners) : createOwners(g, 12)]);
      if (phase !== "load") { if (!owners) people.dispose(); return; }
      owners = people; audio.preload();
      ticket = null; refusal = null; starting = undefined;
      if (choice.mode === "daily" && hasBoard) {
        const t = await board.start();
        if (phase !== "load") return;
        if (t === "expired") refusal = t; else ticket = t;
      }
      day = ticket?.day ?? mexicoDate();
      raw = ticket?.route ?? buildRoute(spots, choice.mode === "daily" ? day : "practica|" + Date.now().toString(36) + "|" + Math.floor(Math.random() * 1e9));
      route = routeInMetres(raw);
      const kind = installTruck(deps.fleet, g.scene); kindHeight ||= kind.height;
      if (g.mode !== "drive" || g.vehicle !== TRUCK_ID) g.emit("vehicle", TRUCK_ID);
      truck = [...deps.fleet.cars].find((c) => c.state === "player" && c.kind.id === TRUCK_ID) ?? null;
      if (!truck || g.mode !== "drive") throw new Error("truck");
      truck.paint.set("#3d8a86"); truck.gloss = .15;
      await new Promise<void>((done, fail) => {
        const timer = setTimeout(() => { arrive = undefined; fail(new Error("travel")); }, 20000);
        arrive = () => { arrive = undefined; clearTimeout(timer); done(); };
        g.emit("teleport", { id: "fierro", es: "Fierro viejo", en: "Fierro viejo", sub: "", x: route.start.x, z: route.start.z, heading: route.start.heading } satisfies Place);
      });
      if (phase !== "load") return;
      if (Math.hypot(truck.x - route.start.x, truck.z - route.start.z) > 40) throw new Error("start");
      // A clean slate.
      things?.dispose(); things = createThings(g.scene); pile = createPile(things, rnd); setLoad(0); kind.height = kindHeight;
      for (const l of live) if (l.owner) owners.remove(l.owner);
      for (const l of leaving) owners.remove(l.owner);
      live = []; flights = []; leaving = []; events = []; samples = []; picks = []; resets = [];
      tick = penalty = total = kg = bestChain = counted = 0; chain = -1; lastPick = -1e9; holding = -1; held = 0; next = 0; voided = ""; expected = false; sent = undefined; pictured = false; countStep = -1;
      hold.x = truck.x; hold.z = truck.z; hold.heading = truck.heading; px = hold.x; pz = hold.z; Object.assign(road, hold, { at: 0 });
      while (next < ACTIVE) activate(route.items[next++]);
      deps.atlasPins(drawAtlas);
      drive.step = step;
      hud.closeCard(); hud.state("count"); hud.clock(RUN_SECONDS); hud.score(0, 0, 0); hud.chain(1, 0); hud.reset(MAX_RESETS, true);
      phase = "count";
    } catch (e) {
      console.warn("Fierro viejo", e);
      if (phase !== "load") return;
      hud.loading(notices.routeError); phase = "card"; setTimeout(() => { if (phase === "card") showStart(); }, 2200);
    }
  }

  function activate(item: RouteItem) {
    const flat = !!things!.sizes[item.kind].flat, seed = (item.index * 2654435761) >>> 0;
    const yaw = flat ? item.facing + Math.PI / 2 : item.facing + Math.PI + ((seed % 100) / 100 - .5) * .7;
    const thing = things!.add(item.kind, seed >>> 8);
    // The neighbour stands beside the thing, along the sidewalk.
    const reach = (flat ? things!.sizes[item.kind].d : things!.sizes[item.kind].w) / 2 + .6, side = seed & 1 ? 1 : -1, ax = Math.cos(item.facing) * side, az = -Math.sin(item.facing) * side;
    const owner = owners!.add(item.x + ax * reach, item.z + az * reach, item.facing + Math.PI, seed >>> 4, time);
    const l: Live = { item, thing, owner, yaw, called: false, ground: -1 };
    live.push(l); ground(l, true);
  }
  function ground(l: Live, force = false) {
    const y = g.collider.floor(l.item.x, l.item.z, .4);
    if (!force && Math.abs(y - l.ground) < .004) return;
    l.ground = y; things!.place(l.thing, m.makeRotationY(l.yaw).setPosition(l.item.x, y, l.item.z));
  }

  // Runs after every physics step of the player's vehicle.
  function step(b: Body) {
    if (phase === "count") { b.x = hold.x; b.z = hold.z; b.heading = hold.heading; b.vx = b.vz = b.forward = b.yaw = 0; return; }
    if (phase === "over" || phase === "end") { b.vx *= .94; b.vz *= .94; b.forward *= .94; return; }
    if (phase !== "run") return;
    tick++;
    const jump = Math.hypot(b.x - px, b.z - pz);
    if (jump > 1.5) {
      // Only our own return to the street and the city limit move the truck. Both cost time.
      resets.push(tick); penalty += RESET_PENALTY_SECONDS; holding = -1; held = 0;
      expected = false;
      // Too far or too often: the run is void, and it ends here instead of letting the driver go on for nothing.
      if (jump > RESET_REACH || resets.length > MAX_RESETS) { voided = "la camioneta apareció en otro lado"; px = b.x; pz = b.z; end(); return; }
    }
    px = b.x; pz = b.z;
    const speed = Math.hypot(b.vx, b.vz);
    if (tick % SAMPLE_TICKS === 0) sample(b.x, b.z, speed, b.heading);
    let near = -1, best = PICK_RADIUS;
    if (speed <= PICK_SPEED) for (const l of live) { const d = Math.hypot(l.item.x - b.x, l.item.z - b.z); if (d <= best) { best = d; near = l.item.index; } }
    if (near !== holding) { holding = near; held = 0; }
    if (near >= 0 && ++held >= PICK_HOLD_TICKS) { take(near); holding = -1; held = 0; }
    if (tick >= (RUN_SECONDS - penalty) * TICK_HZ) end();
  }
  function sample(x: number, z: number, speed: number, heading: number) {
    const turn = heading - Math.PI * 2 * Math.round(heading / (Math.PI * 2));
    samples.push(Math.round(x * 10), Math.round(z * 10), Math.round(speed * 100), Math.round(turn * 1000));
  }
  function take(index: number) {
    const item = route.items[index];
    picks.push([tick, index]);
    chain = tick - lastPick <= CHAIN_SECONDS * TICK_HZ ? chain + 1 : 0; lastPick = tick; bestChain = Math.max(bestChain, chain);
    const gain = Math.round(KINDS[item.kind].points * multiplier(chain));
    total += gain; kg += KINDS[item.kind].kg;
    events.push({ item, gain, chain });
  }

  function reset() {
    if (phase !== "run" || !truck || g.paused) return;
    if (resets.length >= MAX_RESETS || left() < RESET_PENALTY_SECONDS + 2) return note(notices.tooLate);
    const far = Math.hypot(road.x - truck.x, road.z - truck.z) > RESET_REACH - 12, p = far ? { x: truck.x, z: truck.z, heading: truck.heading } : road;
    expected = true;
    g.emit("teleport", { id: "fierro", es: "", en: "", sub: "", x: p.x, z: p.z, heading: p.heading } satisfies Place);
    // Standing in the very same spot there is no hop to see: charge it here.
    if (Math.hypot(truck.x - px, truck.z - pz) <= 1.5) { expected = false; penalty += RESET_PENALTY_SECONDS; resets.push(tick + 1); px = truck.x; pz = truck.z; }
    audio.buzz(); note(notices.reset(RESET_PENALTY_SECONDS));
  }

  function end() {
    if (phase !== "run") return;
    phase = "over"; overAt = time;
    // A reset whose hop never reached a sample is not part of the log.
    const lastTick = (samples.length / 4 - 1) * SAMPLE_TICKS;
    while (resets.length && resets[resets.length - 1] > lastTick) resets.pop();
    picks = picks.filter(([t]) => t <= lastTick);
    hud.state("over"); hud.count(voided ? notices.void : notices.time); hud.pick("", 0); hud.chain(1, 0); hud.clock(0); audio.beep(true); audio.hush();
    const log = currentLog();
    if (ticket && !voided) {
      // A suspended tab can wake at the deadline with the go reply still pending.
      const t = ticket, nick = choice.nick, upload = () => board.finish(t, nick, log);
      sent = starting ? starting.then((why) => why ? null : upload()) : upload();
    }
  }
  const currentLog = (): RunLog => ({ v: VERSION, s: samples, p: picks, r: resets });

  function finish(picture: HTMLCanvasElement | null) {
    phase = "end"; hud.count("");
    const verdict = validateRun(raw, currentLog()), ok = verdict.ok && !voided, daily = choice.mode === "daily";
    const points = ok ? verdict.points! : 0, old = daily ? scores.day(day)?.points ?? 0 : 0;
    const record = ok && daily && points > 0 && scores.save(day, { points, items: verdict.items!, chain: verdict.chain!, kg: verdict.kg!, board: false });
    const result: Result = {
      mode: choice.mode, day, points, items: ok ? verdict.items! : picks.length, chain: ok ? verdict.chain! : bestChain, kg: ok ? verdict.kg! : kg, count: ok ? verdict.count! : KINDS.map(() => 0),
      height: BED.floor + (pile?.top ?? 0), best: Math.max(old, points), record: !!record, void: ok ? "" : voided || verdict.reason || "registro incompleto", picture,
    };
    const card = hud.end(result, () => void begin(), close);
    if (!daily || !ok) return;
    if (!hasBoard) return card.board(notices.local);
    if (refusal) return card.board(localOnly(refusal));
    if (!sent) return card.board(notices.offline);
    card.board(notices.sending);
    const submission = sent;
    void submission.then((answer) => {
      const confirmed = answer?.ok === true && answer.points === points && answer.items === result.items;
      if (confirmed && points > 0) scores.confirm(result.day, result);
      if (phase !== "end" || sent !== submission) return;
      if (refusal) return card.board(localOnly(refusal));
      if (!answer) return card.board(notices.offline);
      if (answer.ok === false) return card.board(notices.rejected(typeof answer.reason === "string" ? answer.reason.slice(0, 60) : "sin motivo"));
      if (!confirmed) return card.board(notices.unconfirmed);
      const rank = Number.isSafeInteger(answer.rank) ? answer.rank : undefined;
      card.board(notices.rank(rank ?? "?", points.toLocaleString("es-MX"), result.day === mexicoDate()), answer.top, rank);
    });
  }

  /** A three-quarter view of the truck and its pile, copied right after it is drawn. */
  function portrait() {
    if (!truck) return finish(null);
    const cam = g.camera, tall = BED.floor + (pile?.top ?? 0), mid = Math.max(1.3, tall * .55), tan = Math.tan((cam.fov * Math.PI) / 360);
    const d = Math.max(9 / (2 * cam.aspect * tan), (tall + 3.4) / (2 * tan) * 1.05, 6.5);
    let best = 0, bx = 0, bz = 0;
    for (const a of [2.5, -2.5, 2.1, -2.1, .75, -.75, Math.PI]) {
      const h = truck.heading + a, x = truck.x + Math.sin(h) * d, z = truck.z + Math.cos(h) * d, free = g.collider.sweep(truck.x, truck.z, x, z, 2.2);
      if (free > best + .02) { best = free; bx = truck.x + Math.sin(h) * d * Math.max(.3, free * .94); bz = truck.z + Math.cos(h) * d * Math.max(.3, free * .94); }
      if (free >= 1) break;
    }
    cam.position.set(bx, truck.y + mid + 1.5 + d * .08, bz); cam.lookAt(truck.x, truck.y + mid, truck.z); cam.updateMatrixWorld();
    const out = document.createElement("canvas"); out.width = 960; out.height = 600;
    queueMicrotask(() => {
      try {
        const src = g.renderer.domElement, sw = src.width, sh = src.height, w = Math.min(sw, sh * 1.6), hh = w / 1.6;
        out.getContext("2d")!.drawImage(src, (sw - w) / 2, (sh - hh) / 2, w, hh, 0, 0, 960, 600);
        finish(out);
      } catch { finish(null); }
    });
  }

  function truckMatrix(c: Car) {
    matrix.makeRotationY(c.heading).setPosition(c.x, c.y, c.z);
    tmp.makeTranslation(0, .42 + c.heave, 0); matrix.multiply(tmp);
    tmp.makeRotationZ(c.roll); matrix.multiply(tmp); tmp.makeRotationX(c.pitch); matrix.multiply(tmp);
    tmp.makeTranslation(0, -.42, 0); return matrix.multiply(tmp);
  }
  function drawAtlas(c: CanvasRenderingContext2D, sx: (x: number) => number, sy: (z: number) => number) {
    if (phase !== "run" && phase !== "count") return;
    const fill = { lo: "#f8f1e4", mid: "#8fd3c8", hi: "#f6c14b", top: "#ff91c6" } as Record<string, string>;
    c.save(); c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 13px sans-serif";
    for (const { item } of live) {
      const x = sx(item.x), y = sy(item.z);
      c.beginPath(); c.arc(x, y, 11, 0, 7); c.fillStyle = fill[TIER[item.kind]]; c.fill(); c.lineWidth = 2.5; c.strokeStyle = "#0f1420"; c.stroke();
      c.fillStyle = "#0f1420"; c.fillText(LETTER[item.kind], x, y + .5);
    }
    c.restore();
  }

  function update(dt: number) {
    if (phase === "card" || phase === "closed" || phase === "load") return;
    time += dt; hud.tick(time);
    const c = truck;
    if (!c || !things || !pile || !owners) return;
    if (g.mode !== "drive" || g.vehicle !== TRUCK_ID || c.state !== "player") { if (phase !== "end") { voided = "te bajaste de la camioneta"; if (phase === "run") end(); else if (phase === "count") return close(); } }
    if (phase === "count") {
      counted += dt; const n = Math.floor(counted);
      if (n !== countStep) { countStep = n; if (n < 3) { hud.count(String(3 - n)); audio.beep(false); } }
      if (counted >= 3) {
        phase = "run"; hud.state("run"); hud.count(notices.go); audio.beep(true); setTimeout(() => { if (phase === "run") hud.count(""); }, 900);
        startWall = performance.now(); tick = 0; px = hold.x; pz = hold.z; sample(hold.x, hold.z, 0, hold.heading);
        if (refusal) note(localOnly(refusal));
        if (ticket) {
          const t = ticket;
          starting = board.go(t);
          void starting.then((why) => {
            if (ticket !== t) return;
            starting = undefined;
            if (!why) return;
            ticket = null; refusal = why;
            if (phase === "run") note(localOnly(why));
          });
        }
        audio.shout(time, c.x, c.z, c.heading, true);
      }
    }
    if (phase === "run") {
      const l = left();
      if (l <= 0) end();
      else {
        hud.clock(l); hud.score(total, picks.length, kg);
        hud.chain(multiplier(Math.max(0, chain)), chain >= 0 ? CHAIN_SECONDS - (tick - lastPick) / TICK_HZ : 0);
        hud.pick(holding >= 0 ? KINDS[route.items[holding].kind].es : "", holding >= 0 ? Math.max(.04, held / PICK_HOLD_TICKS) : 0);
        hud.reset(MAX_RESETS - resets.length, l > RESET_PENALTY_SECONDS + 2);
        if ((roadAt -= dt) < 0) {
          roadAt = .35; const q = g.graph.nearest(c.x, c.z, 24, (e) => e.cls <= 5);
          if (q && q.distance <= q.edge.half - .6) { road.x = c.x; road.z = c.z; road.heading = c.heading; }
        }
        if (g.speed > 2) audio.shout(time, c.x, c.z, c.heading);
      }
    }
    // What happened in the physics steps of this frame.
    for (const e of events) {
      const i = live.findIndex((l) => l.item === e.item); if (i < 0) continue;
      const l = live[i]; live.splice(i, 1);
      const slot = pile.reserve(l.thing);
      flights.push({ thing: l.thing, kind: e.item.kind, from: new Vector3(e.item.x, l.ground, e.item.z), turn: new Quaternion().setFromAxisAngle(up, l.yaw), slot, t: 0, chain: e.chain, axis: new Vector3(rnd() - .5, rnd() * .4, rnd() - .5).normalize() });
      hud.pop(e.gain, KINDS[e.item.kind].es, multiplier(e.chain));
      if (l.owner) {
        l.owner.thanked = time; leaving.push({ owner: l.owner, until: time + 5 });
        const who = owners.who(l.owner), names = who.woman ? WOMEN : MEN, lines = rnd() < .62 ? THANKS[e.item.kind] : ANY;
        hud.say(names[(l.owner.body * 3 + l.owner.top) % names.length], lines[Math.floor(rnd() * lines.length)], time);
      }
      if (next < route.items.length) activate(route.items[next++]);
      setLoad(Math.min(1, pile.kg / 1900));
    }
    events.length = 0;
    // The truck, its load and whatever is in the air.
    const tm = truckMatrix(c), turnRate = dt > 0 ? (c.heading - lastHeading - Math.PI * 2 * Math.round((c.heading - lastHeading) / (Math.PI * 2))) / dt : 0, pull = dt > 0 ? (c.speed - lastSpeed) / dt : 0;
    lastHeading = c.heading; lastSpeed = c.speed;
    pile.update(dt, tm, Math.max(-9, Math.min(9, c.speed * turnRate)), Math.max(-10, Math.min(10, pull)), Math.abs(c.speed), time);
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]; f.t += dt / FLIGHT_SECONDS;
      if (f.t >= 1) { flights.splice(i, 1); pile.land(f.slot); audio.thing(f.kind, f.chain); continue; }
      const k = f.t * f.t * (3 - 2 * f.t);
      m.copy(tm).multiply(pile.local(f.slot, tmp)).decompose(vb, qb, va);
      va.copy(f.from).lerp(vb, k); va.y += Math.sin(Math.PI * f.t) * (2.2 + things.sizes[f.kind].h * .5);
      qa.copy(f.turn).slerp(qb, k).multiply(spin.setFromAxisAngle(f.axis, (1 - k) * Math.PI * 2));
      things.place(f.thing, m.compose(va, qa, one));
    }
    const kind = c.kind; kind.height += (kindHeight + Math.min(2.4, pile.top * .6) - kind.height) * Math.min(1, dt * 1.5);
    // The neighbours: wave until the truck is close, then look at it.
    for (const l of live) {
      if (!l.owner) continue;
      const o = l.owner, d = Math.hypot(o.x - c.x, o.z - c.z);
      if (Math.hypot(o.x - g.camera.position.x, o.z - g.camera.position.z) > 170) { owners.hide(o); continue; }
      ground(l);
      owners.show(o, time, d < 38 ? Math.atan2(c.x - o.x, c.z - o.z) : o.facing);
      if (!l.called && d < 44 && phase === "run") { l.called = true; if (rnd() < .7) hud.say((owners.who(o).woman ? WOMEN : MEN)[(o.body * 3 + o.top) % 6], CALLS[Math.floor(rnd() * CALLS.length)], time, 2.2); }
    }
    for (let i = leaving.length - 1; i >= 0; i--) {
      const o = leaving[i].owner;
      if (time > leaving[i].until || Math.hypot(o.x - c.x, o.z - c.z) > 90) { owners.remove(o); leaving.splice(i, 1); } else owners.show(o, time, Math.atan2(c.x - o.x, c.z - o.z));
    }
    const s = Math.sin(g.heading), k = Math.cos(g.heading);
    audio.place(c.x + s * 2 - g.camera.position.x, c.z + k * 2 - g.camera.position.z, { x: -Math.cos(Math.atan2(c.x - g.camera.position.x, c.z - g.camera.position.z)), z: Math.sin(Math.atan2(c.x - g.camera.position.x, c.z - g.camera.position.z)) });
    if ((pinAt -= dt) < 0) { pinAt = .05; if (phase === "run" || phase === "count") hud.pins(live.map((l) => ({ x: l.item.x, z: l.item.z, kind: l.item.kind })), g.focus.x, g.focus.z, g.heading); else hud.hidePins(); }
    if (phase === "over" && !pictured && time - overAt > 1.7) { pictured = true; portrait(); }
  }

  function close() {
    if (phase === "closed") return;
    phase = "closed"; clearInterval(watch); 
    if (drive.step === step) drive.step = null;
    arrive = undefined; deps.atlasPins(null); audio.hush();
    if (owners) owners.dispose(); things?.dispose(); setLoad(0);
    if (truck && kindHeight) truck.kind.height = kindHeight;
    hud.dispose(); closed();
  }

  showStart();
  return {
    /** While true the game refuses shortcuts: travel, another vehicle, getting out, photo mode. */
    locked: () => phase === "load" || phase === "count" || phase === "run" || phase === "over",
    running: () => phase === "run" || phase === "count",
    blocked() { if (phase === "run") note(notices.locked); },
    update, close,
    /** Every key press passes here before the rest of the game hears it. */
    key: onKey,
    /** For the test bench only (?qa): what a player can already see on the map. */
    peek: () => ({ phase, tick, left: phase === "run" ? left() : 0, points: total, items: picks.length, chain, resets: resets.length, active: active().map((i) => ({ index: i.index, x: i.x, z: i.z, kind: i.kind })), start: route?.start, holding, day, board: !!ticket, log: phase === "end" || phase === "over" ? { day, mode: choice.mode, route: raw, log: currentLog() } : null }),
  };
}
