// node scripts/test-v32-23-audio.mjs [--port 4633] [--out directory]
// Isolated Web Audio, real graph, no game page, microphone, radio or mission sounds.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { createServer } from "vite";

const { values: { port, out } } = parseArgs({ options: {
  port: { type: "string", default: "4633" }, out: { type: "string" },
} });
const server = await createServer({
  server: { host: "127.0.0.1", port: Number(port), strictPort: true, hmr: false, watch: null },
  cacheDir: `.cache/vite-audio-${port}`, logLevel: "error",
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage(), errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const body = await server.transformIndexHtml("/audio-test.html", "<!doctype html><html><head></head><body></body></html>");
  await page.route("**/audio-test.html", route => route.fulfill({ contentType: "text/html", body }));
  // Leave the legacy bank empty. The only samples used below are project-synthesized effects.
  await page.route("**/ui/audio.bin?*", route => route.fulfill({ body: Buffer.from([2, 0, 0, 0, 123, 125]) }));
  await page.goto(server.resolvedUrls.local[0] + "audio-test.html");
  const results = await page.evaluate(async save => {
    const { loadGraph } = await import("./src/core/graph.ts");
    const { loadBank } = await import("./src/v2/audio/bank.ts");
    const { createMixer } = await import("./src/v2/audio/mixer.ts");
    const { GROUND } = await import("./src/core/types.ts");
    const hz = 32000, fps = 20, graph = await loadGraph();
    const sounds = await loadBank(new OfflineAudioContext(2, 1, hz));
    let seed = 307;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const avenue = [-360, 158], park = [-1870, 660], plaza = [3630, -640];
    const hit = graph.nearest(...avenue, 65, e => e.cls <= 3);
    function game() {
      const listeners = {};
      return {
        graph, mode: "walk", speed: 0, time: "dia", place: { colonia: "", street: "" },
        focus: { x: avenue[0], y: 0, z: avenue[1] }, chunks: { list: new Map() },
        collider: { dynamic: [], floor: () => 0 },
        camera: { getWorldDirection: v => v.set(0, 0, -1) },
        on(k, f) { (listeners[k] ??= []).push(f); },
        emit(k, value) { listeners[k]?.forEach(f => f(value)); },
        travel([x, z]) { Object.assign(this.focus, { x, z }); this.emit("teleport"); },
      };
    }
    async function render(seconds, bank, frame, windows) {
      const g = game(), ctx = new OfflineAudioContext(2, hz * seconds, hz);
      const started = [];
      let live = 0, maxLive = 0, loops = 0, audible = true;
      for (const key of ["createBufferSource", "createOscillator"]) {
        const create = ctx[key].bind(ctx);
        ctx[key] = () => {
          const node = create(), start = node.start.bind(node);
          node.start = (...args) => {
            if (node.loop) loops++;
            else {
              maxLive = Math.max(maxLive, ++live);
              node.addEventListener("ended", () => live--);
              started.push(Object.keys(bank).find(k => bank[k] === node.buffer) ?? "osc");
            }
            start(...args);
          };
          return node;
        };
      }
      const mix = createMixer(ctx, g, bank, () => audible), initialLoops = loops;
      const drive = { gear: 1, throttle: 0, rpm: 0, skid: 0 }, weather = { getMode: () => g.rain ? "rain" : "clear", getFlash: () => 0 };
      const gate = on => { audible = on; mix.gate(on); };
      gate(true);
      function tick(i) {
        frame(g, i, gate);
        if (audible) mix.update(1 / fps, drive, false, weather);
      }
      tick(0);
      let stop = ctx.suspend(1 / fps);
      const rendering = ctx.startRendering();
      for (let i = 1; i < seconds * fps; i++) {
        await stop;
        tick(i);
        if (i + 1 < seconds * fps) stop = ctx.suspend((i + 1) / fps);
        await ctx.resume();
      }
      const buffer = await rendering, l = buffer.getChannelData(0), r = buffer.getChannelData(1);
      await new Promise(resolve => setTimeout(resolve, 0));
      let peak = 0, jump = 0;
      for (const y of [l, r]) for (let i = 1; i < y.length; i++) {
        peak = Math.max(peak, Math.abs(y[i]));
        jump = Math.max(jump, Math.abs(y[i] - y[i - 1]));
      }
      const levels = {};
      for (const [name, from, to] of windows) {
        let a = 0, b = 0;
        for (let i = from * hz; i < to * hz; i++) { a += l[i] ** 2; b += r[i] ** 2; }
        levels[name] = { rms: Math.sqrt((a + b) / (2 * hz * (to - from))), rightDb: a || b ? 10 * Math.log10(b / a) : null };
      }
      let wav;
      if (save) {
        const pcm = new Int16Array(2 * l.length);
        for (let i = 0; i < l.length; i++) { pcm[2*i] = l[i] * 32767; pcm[2*i+1] = r[i] * 32767; }
        const bytes = new Uint8Array(pcm.buffer);
        wav = "";
        for (let i = 0; i < bytes.length; i += 24576) wav += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
      }
      return { levels, peak, jump, initialLoops, loops, started, live, maxLive, wav };
    }
    const road = await render(6, { road: sounds.road }, (g, i) => {
      g.rain = true; // Suppress birds while metering the road alone.
      const sign = i < 30 ? 1 : -1;
      g.camera.getWorldDirection = v => v.set(sign * (hit.z - avenue[1]), 0, sign * (avenue[0] - hit.x)).normalize();
      if (i === 60) g.travel([hit.x, hit.z]);
      if (i === 90) g.travel(park);
    }, [["right", .9, 1.45], ["left", 2.5, 2.95], ["centre", 4, 4.45], ["park", 5, 5.4]]);
    const bank = Object.fromEntries(["road", "rain", "leaves", "splash", "grass0", "grass1", "grass2",
      "stone0", "stone1", "stone2", "gravel0", "gravel1", "gravel2"].map(k => [k, sounds[k]]));
    // Exercise the plaza gain with filtered noise in place of any voices.
    bank.murmullo = sounds.road;
    const places = await render(12, bank, (g, i, gate) => {
      if (!i) g.travel(plaza);
      if (i === 50) g.time = "noche";
      if (i === 100) { g.time = "dia"; g.travel(park); }
      if (i === 150) g.travel(avenue);
      if (i === 190) g.rain = true;
      if (i === 230) gate(false);
    }, [["plaza", 1, 2.5], ["night", 4, 5], ["park", 6, 7.5], ["avenue", 8.5, 9.5], ["rain", 10.5, 11.5], ["mute", 11.8, 12]]);
    const travel = await render(8, bank, (g, i, gate) => {
      if (i < 100 && i % 2 === 0) {
        const n = i / 2;
        g.travel([park, avenue, plaza][n % 3]);
        g.rain = n % 2 === 1;
        const { x, z } = g.focus;
        const m = [GROUND.GRASS, GROUND.PATH, GROUND.PLAZA][n % 3];
        g.chunks.list.clear();
        g.chunks.list.set(Math.floor(x/512) + "," + Math.floor(z/512), { x, z,
          data: { gi: [0,1,2], gp: [-50,-50,50,-50,0,50], gm: [m,m,m], gy: [0,0,0] } });
      }
      if (i < 100 && i % 10 === 1) g.emit("step", .7);
      if (i === 100) g.rain = false;
      if (i === 135) gate(false);
      if (i >= 135) g.emit("step", 1);
    }, [["travel", 0, 5], ["mute", 7.2, 8]]);
    window.game = game;
    return { road, places, travel };
  }, !!out);
  for (const [name, result] of Object.entries(results)) {
    if (out) {
      mkdirSync(out, { recursive: true });
      const pcm = Buffer.from(result.wav, "base64"), header = Buffer.alloc(44);
      header.write("RIFF"); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVEfmt ", 8);
      header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22);
      header.writeUInt32LE(32000, 24); header.writeUInt32LE(128000, 28);
      header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34);
      header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
      writeFileSync(`${out}/${name}.wav`, Buffer.concat([header, pcm]));
    }
    delete result.wav;
    console.log(name, result);
  }
  // Drive the real UI gate with a gesture, then verify each reason for parking the graph.
  await page.evaluate(async () => {
    const { createSound } = await import("./src/ui/sound.ts");
    const { prefs } = await import("./src/ui/state.ts");
    const g = window.game(), sound = createSound(g, { getMode: () => "rain" });
    window.switchGate = (key, closed) => {
      if (key === "mute") { prefs.sound = !closed; g.emit("sound", prefs.sound); }
      if (key === "pause") { g.paused = closed; g.emit("pause", closed); }
      if (key === "hidden") {
        Object.defineProperty(document, "hidden", { configurable: true, value: closed });
        document.dispatchEvent(new Event("visibilitychange"));
      }
      sound.update(.05);
    };
    window.playing = () => {
      sound.update(.05);
      return g.soundBus?.()?.context;
    };
  });
  await page.mouse.click(10, 10);
  await page.waitForFunction(() => window.audio = window.playing());
  for (const key of ["mute", "pause", "hidden"]) {
    await page.evaluate(k => window.switchGate(k, true), key);
    await page.waitForFunction(() => !window.playing() && window.audio.state === "suspended");
    await page.evaluate(k => window.switchGate(k, false), key);
    await page.waitForFunction(() => window.playing() === window.audio && window.audio.state === "running");
  }
  await page.evaluate(() => window.audio.close());
  console.log("PASS mute, pause and visibility return to the same context");
  const { road, places, travel } = results;
  for (const mix of Object.values(results)) {
    assert.ok(mix.peak > 0 && mix.peak < 1);
    assert.equal(mix.loops, mix.initialLoops);
    assert.equal(mix.live, 0);
  }
  assert.ok(road.levels.right.rightDb > 1 && road.levels.left.rightDb < -1);
  assert.ok(Math.abs(road.levels.right.rightDb + road.levels.left.rightDb) < .2);
  assert.ok(road.levels.centre.rms > 0 && road.levels.park.rms > 0);
  assert.ok(Math.abs(road.levels.centre.rightDb) < .2 && Math.abs(road.levels.park.rightDb) < .2);
  assert.ok(road.levels.park.rms < road.levels.left.rms * .4);
  assert.ok(road.jump < .06);
  assert.ok(places.levels.plaza.rms > places.levels.night.rms);
  assert.ok(places.levels.rain.rms > places.levels.avenue.rms);
  assert.ok(places.levels.mute.rms < 1e-5 && travel.levels.mute.rms < 1e-5);
  assert.deepEqual(travel.started.filter(k => /\d$/.test(k)).map(k => k.slice(0,-1)),
    ["grass","stone","gravel","grass","stone","gravel","grass","stone","gravel","grass"]);
  assert.equal(travel.started.filter(k => k === "splash").length, 5);
  assert.ok(travel.maxLive <= 8 && travel.started.length <= 20);
  assert.deepEqual(errors, []);
  console.log("PASS stereo, transitions, levels, contacts, 50 travels, scheduler");
} finally {
  await browser?.close();
  await server.close();
}
