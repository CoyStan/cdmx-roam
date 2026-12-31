// Run from repo root: node src/v2/audio/offline.mjs <stage> <ffmpeg>
// Append --cpu to profile the same scenes with Chromium thread CPU timestamps.
// No game server, microphone, speaker or third-party audio input.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { chromium } from "playwright";
import { rolldown } from "rolldown";
import { loadConfigFromFile } from "vite";

const { config } = await loadConfigFromFile({ command: "build", mode: "production" });

const stage = resolve(process.argv[2]), dest = stage + "/mixes", ffmpeg = process.argv[3] || "ffmpeg";
mkdirSync(dest, { recursive: true });
const scenes = [
  ["01-centro", 3626, -560, "Centro", "dia", "Zócalo · organillo, crowd, cathedral, stone contacts, success"],
  ["02-roma", 1262, 893, "Roma Norte", "atardecer", "Roma Norte · café, birds, steam cart, dialogue duck at 18–22 s, calm"],
  ["03-bosque", -1870, 660, "Bosque de Chapultepec", "dia", "Chapultepec · foliage, birds, trail contacts, jump and landing"],
  ["04-reforma", -54, 27, "Juárez", "atardecer", "Reforma · passing cars and bus, taxi acceleration, two gear changes, chase"],
  ["05-coyoacan", 548, 8604, "Villa Coyoacán", "noche", "Coyoacán · night insects, quiet plaza, tension and fail"],
  ["06-lluvia", -366, 188, "Juárez", "noche", "Torres de Reforma · rain, thunder, wet road, Vocho, simulated overhead span at 14–22 s"],
];
const bundle = await rolldown({
  input: "fixture",
  transform: { define: { ...config.define, "import.meta.env.BASE_URL": '"/"' } },
  plugins: [{
    name: "fixture",
    resolveId(id) { if (id === "fixture") return resolve("src/v2/audio/fixture.js"); },
    load(id) {
      if (!id.endsWith("/fixture.js")) return;
      return `
        import {loadGraph} from "../../core/graph";
        import {readPack} from "../../core/pack";
        import {loadBank} from "./bank";
        import {createMixer} from "./mixer";
        import {PerspectiveCamera, Vector3} from "three";
        Object.assign(window,{loadGraph,readPack,loadBank,createMixer,PerspectiveCamera,Vector3});
      `;
    },
  }],
});
const js = (await bundle.generate({ format: "iife" })).output[0].code;
await bundle.close();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("console", m => console.log(m.text()));
  await page.route("https://offline.invalid/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
    if (!/^\/(ui|world)\/[\w.-]+\.bin$/.test(path)) return route.abort();
    const staged = stage + "/public" + path;
    return route.fulfill({ body: readFileSync(existsSync(staged) ? staged : "public" + path) });
  });
  await page.goto("https://offline.invalid/");
  await page.addScriptTag({ content: js });
  await page.evaluate(async () => {
    window.graph = await loadGraph();
    window.bank = await loadBank(new OfflineAudioContext(2, 1, 48000));
    if (Object.keys(bank).length !== 46) throw Error("Expected both audio banks");
  });
  const profile = process.argv.includes("--cpu");
  const cdp = await page.context().newCDPSession(page);
  let start, micros = [];
  cdp.on("Tracing.dataCollected", ({value}) => {
    for (const e of value) {
      if (e.name !== "TimeStamp") continue;
      if (e.args.data.message === "mix-in") start = e.tts;
      if (e.args.data.message === "mix-out") micros.push(e.tts - start);
    }
  });
  const results = [];
  for (const scene of scenes) {
    const [id, , , , time, label] = scene;
    if (profile) await cdp.send("Tracing.start",{categories:"-*,devtools.timeline"});
    const { data, timing, surfaces } = await page.evaluate(async ({sceneData:[id, x, z, colonia, time], profile}) => {
      const scene = Number(id.slice(0, 2)), hz = 48000, frames = 30*hz, fps = 60;
      let seed = 513*scene;
      Math.random = () => (seed = seed*16807%2147483647)/2147483647;
      const ctx = new OfflineAudioContext(2, frames, hz);
      const focus = new Vector3(x,0,z), camera = new PerspectiveCamera(), listeners = {}, list = new Map();
      const cx = Math.floor(x/512), cz = Math.floor(z/512);
      const { arrays } = await readPack("world/c_"+cx+"_"+cz+".bin");
      list.set(cx+","+cz, {data:arrays, x:cx*512+256,z:cz*512+256});
      const alley = scene === 6, traffic = alley || scene === 4, surfaces = {};
      let t = 0, nextFoot = 1;
      const g = { graph, focus, camera, chunks:{ list }, time, mode:"walk", speed:0, place:{colonia,
        street:graph.nearest(x,z,60,e=>!!e.name)?.edge.name || ""}, collider:{
        dynamic:[], floor:(_x,_z,y)=>alley && t>=14 && t<22 && y>5 ? 5 : 0 },
        on(k,f){ (listeners[k] ||= []).push(f); }, emit(k,v){ listeners[k]?.forEach(f=>f(v)); } };
      const cars = Array.from({length:traffic?12:0}, (_,i)=>({x,z,kind:{length:i===1?12:4.3},state:"ai",speed:9+i%6}));
      for (const owner of cars) g.collider.dynamic.push({owner},{owner},{owner});
      const mix = createMixer(ctx,g,bank,()=>true), weather = {getMode:()=>alley?"rain":"clear", getFlash:()=>t>6 && t<6.5 || t>22 && t<22.5 ? 1:0};
      mix.gate(true);
      const costs=[], drive={gear:1,rpm:0,throttle:0,skid:0};
      function frame(i) {
        t=i/fps;
        const elapsed=Math.max(0,t-9);
        camera.rotation.y=.49*Math.sin(t*.31);
        if (traffic) {
          for (const [j,car] of cars.entries()) {
            car.x=x+((t*car.speed+180-j*27)%324)-162;
            car.z=z+(j%2?7:-5);
          }
          if (elapsed>0) {
            g.mode="drive"; g.vehicle=alley?"vocho_clasico":"taxi_rosa";
            g.speed=Math.min(21,elapsed*2.15);
            drive.gear=elapsed<3?1:elapsed<7?2:3;
            drive.rpm=elapsed<3?.25*elapsed:elapsed<7?.34+(elapsed-3)*.12:.46+.12*Math.sin(elapsed);
            drive.throttle=elapsed<9?.81:.22;
            drive.skid=t>=23 && t<23.7?.53:0;
          }
        } else if (t<13) focus.x=x+t*1.45;
        if(profile) console.timeStamp("mix-in");
        const start=performance.now();
        if (i===29.5*fps) mix.gate(false);
        if (t<13 && t>=nextFoot && g.mode==="walk") {
          if (scene!==3 || t<6 || t>7) g.emit("step",.42);
          nextFoot+=.49;
        }
        if (scene===3 && i===6*fps) g.emit("jump",.5);
        if (scene===3 && i===7*fps) g.emit("land",.72);
        if (scene===1 && i===25*fps) g.playCue("success");
        if (scene===2 && (i===18*fps || i===22*fps)) mix.dialogue(i===18*fps);
        if (scene===2 && i===23*fps) g.playCue("calm");
        if (scene===4 && i===14*fps) g.playCue("chase");
        if (scene===5 && i===9*fps) g.playCue("tension");
        if (scene===5 && i===23*fps) g.playCue("fail");
        if (traffic && i===17*fps) g.playNpcHorn(8,1.04,x+7,z+3);
        mix.update(1/fps,drive,false,weather);
        costs.push(performance.now()-start);
        if(profile) console.timeStamp("mix-out");
        if (i%30===29) { const m=mix.material(); surfaces[m]=(surfaces[m]||0)+1; }
      }
      frame(0);
      let stopped=ctx.suspend(1/fps);
      const rendered=ctx.startRendering();
      for (let i=1;i<30*fps;i++) {
        await stopped;
        frame(i);
        if(i+1<30*fps) stopped=ctx.suspend((i+1)/fps);
        await ctx.resume();
      }
      const b=await rendered,L=b.getChannelData(0),R=b.getChannelData(1);
      if (profile) return {};
      const samples=new Float32Array(frames*2);
      for(let i=0;i<frames;i++){samples[2*i]=L[i];samples[2*i+1]=R[i];}
      const bytes=new Uint8Array(samples.buffer);
      let text="";
      for(let i=0;i<bytes.length;i+=24576) text+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
      costs.sort((a,b)=>a-b);
      return {data:text, surfaces, timing:{mean:costs.reduce((s,x)=>s+x)/costs.length,
        p95:costs[Math.floor(costs.length*.95)],p99:costs[Math.floor(costs.length*.99)],max:costs.at(-1),over:costs.filter(x=>x>.40001).length}};
    }, {sceneData:scene,profile});
    if (profile) {
      const done = new Promise(resolve => cdp.once("Tracing.tracingComplete", resolve));
      await cdp.send("Tracing.end"); await done;
      if (micros.length !== 1800 || !micros.every(Number.isFinite)) throw Error("Incomplete CPU trace");
      micros.sort((a,b)=>a-b);
      const row = { id, frames:micros.length, meanUs:micros.reduce((a,b)=>a+b)/micros.length,
        p95Us:micros[1710], p99Us:micros[1782], maxUs:micros.at(-1), over400us:micros.filter(x=>x>400).length };
      results.push(row); console.log(row);
      micros = [];
      writeFileSync(dest+"/thread-cpu.json",JSON.stringify(results,null,2));
      continue;
    }
    const raw=Buffer.from(data,"base64"), samples=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
    let peak=0, diff=0, clicks=0;
    for(let i=2;i<samples.length-2;i++) {
      peak=Math.max(peak,Math.abs(samples[i]));
      const delta=Math.abs(samples[i]-samples[i-2]);
      diff=Math.max(diff,delta);
      if(delta>.08 && Math.abs(samples[i]-samples[i+2])>.08 && Math.abs(samples[i-2]-samples[i+2])<delta*.4) clicks++;
    }
    if(!Number.isFinite(peak) || peak>=1 || !peak) throw Error("Invalid peak "+peak);
    const file=dest+"/"+id+".wav";
    execFileSync(ffmpeg,["-loglevel","error","-y","-f","f32le","-ar","48000","-ac","2","-i","pipe:0","-c:a","pcm_s16le",file],{input:raw});
    const measured=spawnSync(ffmpeg,["-hide_banner","-nostats","-i",file,"-af","ebur128=peak=true","-f","null","-"],{stdio:["ignore","ignore","pipe"]});
    const log = measured.stderr.toString();
    const summary = log.slice(log.lastIndexOf("Summary:"));
    const [,input_i,input_lra,input_tp]=summary.match(/I:\s+([-.\d]+).*LRA:\s+([-.\d]+).*Peak:\s+([-.\d]+)/s);
    const meters={lufs:Number(input_i),truePeak:Number(input_tp),range:Number(input_lra)};
    const row = {id,time,label,surfaces,timing,peak:20*Math.log10(peak),diff,clicks,...meters};
    results.push(row); console.log(row);
    writeFileSync(dest+"/metrics.json",JSON.stringify(results,null,2));
  }
  if (!profile) {
  const rows = results.map(r => `<tr><td><a href="${r.id}.wav">${r.label}</a><br>${r.time}<br>
    <audio controls preload="none" src="${r.id}.wav"></audio></td>
    <td>${r.lufs}</td><td>${r.truePeak}</td><td>${r.peak.toFixed(2)}</td><td>${r.diff.toFixed(3)}</td><td>${r.clicks}</td>
    <td>${r.timing.mean.toFixed(3)} / ${r.timing.p99.toFixed(2)} / ${r.timing.max.toFixed(2)}</td><td>${r.timing.over}</td></tr>`);
  writeFileSync(dest+"/index.html", `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>CDMX Roam · Sound checks</title>
    <style>body{font:16px/1.5 system-ui;background:#faf6ec;color:#282026;margin:4vw auto;width:92%;max-width:1250px}
    table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:12px;border-bottom:1px solid #bbb}
    a{color:#8b1547;font-weight:600}audio{display:block;margin:.5em 0}section{overflow:auto}p{max-width:84ch}</style>
    <h1>CDMX Roam · Sound checks</h1>
    <p>Six 30-second stereo WAVs at 48 kHz. The production Web Audio graph uses the street graph and packed floor tiles.
    The test scripts camera movement, traffic, contacts, gear inputs, rain flashes, dialogue state and mission cues.
    The last scene simulates a ceiling. All levels are unnormalized.</p>
    <section><table><thead><tr><th>Scene</th><th>LUFS I</th><th>dBTP</th><th>dBFS</th><th>Max Δ</th><th>Clicks</th>
    <th>Mean / p99 / max ms</th><th>Frames over 0.4 ms</th></tr></thead><tbody>${rows.join("")}</tbody></table></section>
    <p>FFmpeg EBU R128 measures integrated loudness and true peak on the exports. Sample peaks and largest adjacent jumps use the floating-point render.
    The click detector counts isolated excursions above 0.08 full scale on both sides of one sample with a return within 40% of the jump.
    It can miss longer discontinuities. Timing covers mixer updates and events for 1,800 simulated frames per scene in headless Chromium.
    Wall time includes scheduling stalls and excludes audio-thread DSP, loading and optional radio playback. <a href="metrics.json">Raw results</a></p></html>`);
  }
} finally { await browser.close(); }
