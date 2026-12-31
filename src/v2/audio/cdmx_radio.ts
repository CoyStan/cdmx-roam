// Original instrumental arrangements. The audio clock drives the sequencer,
// so rendering a slow frame cannot change the tempo or queue a burst of beats.
export interface CdmxRadioState {
  mode?: string;
  vehicle?: string | null;
  paused?: boolean;
}

export interface CdmxRadioOptions {
  /** Pass ui/state's live prefs. M and the sound button remain owned by the UI. */
  prefs?: { sound: boolean; modal?: string; horn?: boolean };
  /** Return null until createSound.wake has built its graph. Omit for standalone use. */
  getAudio?: () => { context: AudioContext; output?: AudioNode; hornOutput?: AudioNode } | null;
  /** Report the selected station (null for off) to the host HUD, even under master mute. */
  onStation?: (label: string | null) => void;
}

const stations = [
  { label: "Radio Off", bpm: 0 },
  { label: "98.5 Cumbia Sonidera FM", bpm: 96 },
  { label: "101.7 Reforma Synthwave", bpm: 116 },
  { label: "90.9 Roma Lo-Fi", bpm: 82 },
];
const hz = (key: number) => 440 * 2 ** ((key - 69) / 12);

type Shape = {
  attack?: number;
  hold?: number;
  pan?: number;
  cutoff?: number;
  endHz?: number;
  sweep?: number;
  ridges?: number;
};

/** Each part owns only its short-lived voices, never the host gain or context. */
function createPart(ctx: AudioContext, output: AudioNode, air: AudioBuffer) {
  const voices = new Map<AudioScheduledSourceNode, GainNode>();

  function play(source: AudioScheduledSourceNode, signal: AudioNode, at: number, duration: number,
    level: number, { attack = .005, hold = 0, pan = 0, cutoff, ridges = 0 }: Shape) {
    const envelope = ctx.createGain();
    const gain = envelope.gain, end = at + duration;
    gain.value = 0;
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(level, at + attack);
    // Individual ridges of the güiro, struck faster towards the end of a scrape.
    for (let i = 1; i <= ridges; i++) {
      const peak = at + attack + (hold - attack) * (i / ridges) ** .86;
      gain.linearRampToValueAtTime(level * .12, peak - .003);
      gain.linearRampToValueAtTime(level, peak);
    }
    if (hold) gain.setValueAtTime(level, at + hold);
    gain.exponentialRampToValueAtTime(.00001, end);
    if (cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = cutoff;
      signal = signal.connect(filter);
    }
    signal.connect(envelope);
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      envelope.connect(stereo).connect(output);
    } else envelope.connect(output);
    voices.set(source, envelope);
    source.onended = () => {
      voices.delete(source);
      source.disconnect();
      envelope.disconnect();
    };
    source.start(at);
    source.stop(end);
  }

  function tone(type: OscillatorType, frequency: number, at: number, duration: number, level: number, shape: Shape = {}) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, at);
    if (shape.endHz) osc.frequency.exponentialRampToValueAtTime(shape.endHz, at + (shape.sweep ?? duration * .55));
    play(osc, osc, at, duration, level, shape);
  }

  function noise(at: number, duration: number, level: number, center: number, q: number, shape: Shape = {}) {
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter();
    src.buffer = air;
    src.playbackRate.value = .93 + Math.random() * .14;
    band.type = "bandpass";
    band.frequency.setValueAtTime(center, at);
    if (shape.endHz) band.frequency.exponentialRampToValueAtTime(shape.endHz, at + duration);
    band.Q.value = q;
    play(src, src.connect(band), at, duration, level, shape);
  }

  function stop(immediate = false) {
    const now = ctx.currentTime;
    for (const [source, envelope] of voices) {
      if (immediate || ctx.state !== "running") {
        source.onended = null;
        source.disconnect();
        envelope.disconnect();
        source.stop();
        voices.delete(source);
      } else {
        const gain = envelope.gain;
        if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
        else {
          const value = gain.value;
          gain.cancelScheduledValues(now);
          gain.setValueAtTime(value, now);
        }
        gain.setTargetAtTime(0, now, .003);
        source.stop(now + .016);
      }
    }
  }
  return { tone, noise, stop };
}
type Part = ReturnType<typeof createPart>;

const sonidera = [
  [38, 62, 65, 69], [43, 62, 67, 70], [36, 60, 64, 67], [41, 60, 65, 69],
  [34, 62, 65, 70], [43, 62, 67, 70], [33, 61, 64, 67], [38, 62, 65, 69],
];

function cumbia({ tone, noise }: Part, bar: number, step: number, t: number) {
  const chord = sonidera[bar], beat = step % 4;
  // The long scrape sweeps up, then the player catches two short return strokes.
  if (beat === 0) noise(t, .29, .106, 2450, 3, { ridges: 17, hold: .2, endHz: 5600, pan: -.32 });
  if (beat >= 2) noise(t, .105, beat === 2 ? .094 : .063, 4950, 3.8, { ridges: 5, hold: .056, endHz: 3200, pan: -.32 });
  if (step === 0 || step === 8 || step === 14) tone("sine", 142, t, .26, .19, { endHz: 49, sweep: .044, hold: .052 });
  if (step === 4 || step === 12) {
    noise(t, .13, .095, 1650, .85);
    tone("triangle", 370, t, .115, .052, { endHz: 210 });
  }
  // Tumbao anticipates the next root on beat four.
  if (step === 0 || step === 6 || step === 10 || step === 12) {
    const root = step === 12 ? sonidera[(bar + 1) % 8][0] : chord[0];
    const bass = hz(root + (step === 6 ? 7 : step === 10 ? 12 : 0));
    tone("triangle", bass, t, step === 10 ? .28 : .58, .14, { hold: .11, cutoff: 510 });
  }
  if (step === 2 || step === 7 || step === 10 || step === (bar % 2 ? 15 : 14)) {
    const short = step === 7 || step === 15;
    chord.slice(1).forEach((key, i) => {
      const f = hz(key), shape = { hold: short ? .059 : .13, pan: .18 };
      tone("sine", f, t, short ? .14 : .25, .042, shape);
      tone("triangle", f * 2.002, t, .2, .019, shape);
      if (i === bar % 3) tone("sine", f * 3, t, .12, .014);
    });
  }
}

const reformaRoots = [33, 29, 36, 31, 33, 29, 38, 40];
const arp = [0, 7, 12, 15, 19, 12, 7, 10, 0, 12, 19, 22, 15, 12, 7, 12];

function synthwave({ tone, noise }: Part, bar: number, step: number, t: number) {
  const root = reformaRoots[bar], major = [29, 36, 31, 40].includes(root);
  if (!(step % 4)) tone("sine", 158, t, .34, .18, { endHz: 46, sweep: .055, hold: .07 });
  if (step === 4 || step === 12) {
    tone("triangle", 220, t, .18, .081, { endHz: 146 });
    noise(t, .205, .083, 2400, .7, { hold: .182 });
    noise(t + .034, .16, .035, 5100, 1.3, { hold: .134, pan: -.5 });
  }
  if (!(step % 2)) {
    const f = hz(root + (step === 6 || step === 14 ? 12 : 0));
    tone("sawtooth", f, t, .25, .085, { hold: .135, cutoff: 470 });
    tone("sine", f * .997, t, .26, .06, { hold: .11 });
    if (step % 4) noise(t, .095, .046, 7300, 1.1, { pan: .35 });
  }
  if (!step) {
    for (const interval of [12, major ? 16 : 15, 19]) {
      tone("sawtooth", hz(root + interval), t, 2.16, .021, { attack: .31, hold: 1.45, pan: -.32, cutoff: 950 });
    }
  }
  const interval = arp[bar % 2 ? 15 - step : step];
  const f = hz(root + 24 + interval + (major && interval === 15 ? 1 : 0));
  const pan = step % 2 ? .55 : -.55;
  tone("triangle", f, t, .32, step % 4 ? .027 : .042, { pan });
  tone("sine", f, t + .194, .38, .012, { pan: -pan });
}

// Cmaj7, Am7, Dm7, G7. Close voicings with a separate bass player.
const roma = [[36, 60, 64, 67, 71], [33, 60, 64, 67, 69], [38, 60, 62, 65, 69], [31, 59, 62, 65, 67]];

function lofi({ tone, noise }: Part, bar: number, step: number, time: number) {
  const chord = roma[bar % 4], t = time + (step % 2 ? .034 : 0);
  if (step === 0 || step === 7 || step === 10) tone("sine", 107, t, .33, .105, { endHz: 47, sweep: .068, hold: .055 });
  if (step === 4 || step === 12) noise(t + .02, .21, .067, 1750, .8, { cutoff: 3600 });
  if (!(step % 2) || step === 11) noise(t, .114, step % 4 === 2 ? .039 : .021, 6400, 2, { pan: .28 });
  if (step === 0 || step === 10) tone("triangle", hz(chord[0] + (step ? 7 : 0)), t, 1.2, .103, { hold: .21, cutoff: 330 });
  if (step === 0 || step === (bar % 2 ? 9 : 10)) {
    chord.slice(1).forEach((key, i) => {
      const at = t + i * .012, f = hz(key), level = step ? .031 : .047;
      const pan = (i - 1.5) * .18;
      tone("sine", f, at, step ? 1.15 : 2.04, level, { attack: .012, hold: .09, pan });
      // A slightly inharmonic tine dies away faster than the rounded body.
      tone("sine", f * 3.006, at, .31, level * .32, { pan });
    });
  }
  if (bar >= 4 && (step === 6 || step === 14)) {
    tone("sine", hz(chord[step === 6 ? 3 : 2] + 12), t, .68, .028, { pan: -.22 });
  }
}

function honk({ tone, noise }: Part, id: string, t: number) {
  if (/metrob[uú]s|bombero|pesero/i.test(id)) {
    const root = /bombero/i.test(id) ? 132 : 158;
    for (const ratio of [1, 1.26, 1.5]) {
      tone("sawtooth", root * ratio, t, .72, .105, { attack: .038, hold: .48, endHz: root * ratio * .978, cutoff: 1550 });
    }
    noise(t, .39, .076, 880, 1.6, { hold: .055 });
  } else if (/moto/i.test(id)) {
    tone("square", 892, t, .135, .083, { hold: .082, endHz: 865, cutoff: 2750 });
  } else if (/bici/i.test(id)) {
    for (const f of [1260, 1895, 3010]) tone("sine", f, t, .6, .038);
  } else {
    const vocho = /vocho/i.test(id);
    for (const f of vocho ? [485, 618] : [403, 509]) {
      tone("sawtooth", f, t, vocho ? .2 : .265, .105, { hold: vocho ? .125 : .18, endHz: f * .986, cutoff: 2350 });
      tone("sine", 2 * f, t, .19, .028, { hold: .09 });
    }
  }
}

function makeMixer(context: AudioContext, output: AudioNode = context.destination, hornOutput: AudioNode = output) {
  const air = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = air.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return { context, music: createPart(context, output, air), horn: createPart(context, hornOutput, air) };
}

function stationToast() {
  let pill: HTMLElement | undefined, timer: ReturnType<typeof setTimeout> | undefined;
  function hide() {
    if (!pill) return;
    clearTimeout(timer);
    pill.remove();
    pill = undefined;
  }
  function show(label: string) {
    if (typeof document === "undefined" || !document.body) return;
    hide();
    pill = document.createElement("div");
    pill.setAttribute("role", "status");
    pill.style.cssText = `
      position:fixed;z-index:4;left:50%;transform:translateX(-50%);
      bottom:calc(30px + env(safe-area-inset-bottom,0px));pointer-events:none;
      display:flex;align-items:center;gap:10px;padding:5px 16px 5px 5px;
      border-radius:24px;background:var(--cream,#f8f1e4);color:#361429;
      box-shadow:0 4px 16px #26061b40;white-space:nowrap;
      font:600 clamp(14px,3.8vw,18px)/1.1 "Barlow Condensed","Arial Narrow",sans-serif;`;
    const badge = document.createElement("span");
    badge.style.cssText = "border-radius:18px;background:#c50068;color:#fff8e8;padding:8px 10px;font-size:12px;letter-spacing:.12em";
    badge.textContent = "CDMX";
    pill.append(badge, label);
    (document.querySelector("#ui .hud") ?? document.body).append(pill);
    timer = setTimeout(hide, 2500);
  }
  return { show, hide };
}

function savedMute() {
  try { return localStorage.getItem("cdmx-sound") === "0"; } catch { return false; }
}

export function createCdmxRadio({ prefs, getAudio, onStation }: CdmxRadioOptions = {}) {
  const toast = onStation ? undefined : stationToast();
  const win = typeof window === "undefined" ? undefined : window;
  const doc = typeof document === "undefined" ? undefined : document;
  let state: CdmxRadioState = {};
  let mixer: ReturnType<typeof makeMixer> | undefined;
  let station = 0, tick = 0, next = 0, hornRequest = 0;
  let disposed = false, manualMute = false, storedMute = !prefs && savedMute();
  let wasMuted = muted(), held = false, silent = true;

  function muted() { return manualMute || (prefs ? !prefs.sound : storedMute); }
  function driving() { return !disposed && !doc?.hidden && !state.paused && (!state.mode || state.mode === "drive"); }
  function getStationLabel() { return stations[muted() ? 0 : station].label; }
  function announce() {
    if (onStation) onStation(station ? stations[station].label : null);
    else toast?.show(getStationLabel());
  }

  function connect() {
    if (mixer) return mixer;
    if (getAudio) {
      const shared = getAudio();
      if (shared && shared.context.state !== "closed") mixer = makeMixer(shared.context, shared.output, shared.hornOutput);
    } else {
      const Constructor = win?.AudioContext ?? (win as { webkitAudioContext?: typeof AudioContext } | undefined)?.webkitAudioContext;
      if (Constructor) {
        try { mixer = makeMixer(new Constructor({ latencyHint: "interactive" })); }
        catch { /* Playback can be disabled by the browser. Retry on another gesture. */ }
      }
    }
    return mixer;
  }

  function silence() {
    if (silent) return;
    silent = true;
    hornRequest++;
    mixer?.music.stop();
    mixer?.horn.stop();
    next = 0;
  }

  function sync() {
    if (disposed) return;
    if (!driving()) toast?.hide();
    else if (wasMuted !== muted() && station) announce();
    wasMuted = muted();
    if (wasMuted || !driving()) silence();
  }

  function schedule() {
    if (!station || !mixer || mixer.context.state !== "running" || !driving() || muted()) return;
    silent = false;
    const now = mixer.context.currentTime, step = 15 / stations[station].bpm;
    if (!next) next = now + .008;
    if (next < now) {
      const skipped = Math.ceil((now - next) / step);
      tick = (tick + skipped) % 128;
      next += skipped * step;
    }
    while (next < now + .16) {
      const play = station === 1 ? cumbia : station === 2 ? synthwave : lofi;
      play(mixer.music, Math.floor(tick / 16), tick % 16, next);
      tick = (tick + 1) % 128;
      next += step;
    }
  }

  // Resume only in a user action. The frame loop never retries a denied resume.
  function wake(vehicleId?: string) {
    if (!driving() || muted() || (!station && !vehicleId)) return;
    const bus = connect();
    if (!bus || bus.context.state === "closed") return;
    silent = false;
    const request = vehicleId ? ++hornRequest : 0;
    function ready() {
      if (!bus || !driving() || muted() || bus.context.state !== "running") return;
      if (vehicleId && request === hornRequest) {
        bus.horn.stop();
        honk(bus.horn, vehicleId, bus.context.currentTime + .003);
      }
      schedule();
    }
    if (bus.context.state === "running") ready();
    else void bus.context.resume().then(ready, () => { /* Wait for a fresh gesture. */ });
  }

  function nextStation() {
    if (!driving() || prefs?.modal) return;
    if (!muted()) {
      mixer?.music.stop();
      station = (station + 1) % stations.length;
      tick = next = 0;
      wake();
    }
    announce();
  }

  function triggerHorn(vehicleId: string) { wake(vehicleId || "taxi_rosa"); }

  function setMuted(value: boolean) {
    if (disposed) return;
    manualMute = value;
    sync();
    if (!muted()) wake();
  }

  function gesture() {
    if (station && mixer?.context.state !== "running") wake();
  }

  function keydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.isComposing ||
      target?.isContentEditable || target?.matches?.("input,textarea,select")) return;
    if (e.code === "KeyM") {
      // Let createControls finish applying the master preference first.
      queueMicrotask(() => {
        if (disposed) return;
        if (!prefs) storedMute = savedMute();
        sync();
        gesture();
      });
      return;
    }
    if (e.code === "KeyR") return nextStation();
    if (!driving() || prefs?.modal) return;
    if (e.code === "KeyH") {
      held = true;
      triggerHorn(state.vehicle ?? "taxi_rosa");
    } else gesture();
  }

  function update(_dt: number, frame: CdmxRadioState) {
    if (disposed) return;
    state = frame;
    sync();
    // The HUD horn sets the same flag as H. Only sound its rising edge once.
    if (prefs?.horn && !held) triggerHorn(state.vehicle ?? "taxi_rosa");
    held = !!prefs?.horn;
    if (!driving() || muted() || !station) return;
    if (!mixer && getAudio) connect();
    schedule();
  }

  win?.addEventListener("keydown", keydown);
  win?.addEventListener("pointerdown", gesture);
  win?.addEventListener("touchend", gesture);
  doc?.addEventListener("visibilitychange", sync);

  function dispose() {
    if (disposed) return;
    disposed = true;
    win?.removeEventListener("keydown", keydown);
    win?.removeEventListener("pointerdown", gesture);
    win?.removeEventListener("touchend", gesture);
    doc?.removeEventListener("visibilitychange", sync);
    toast?.hide();
    silence();
    if (mixer && !getAudio && mixer.context.state !== "closed") void mixer.context.close().catch(() => {});
    mixer = undefined;
    station = 0;
    state = {};
  }

  return { update, nextStation, triggerHorn, setMuted, getStationLabel, dispose };
}
