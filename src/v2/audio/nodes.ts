export function bus(to: AudioNode, level = 1) {
  const node = to.context.createGain();
  node.gain.value = level;
  node.connect(to);
  return node;
}

export function pan(to: AudioNode, value = 0) {
  const p = to.context.createStereoPanner();
  p.pan.value = value;
  p.connect(to);
  return p;
}

export function filter(to: AudioNode, hz: number) {
  const f = to.context.createBiquadFilter();
  f.frequency.value = hz;
  f.Q.value = -3;
  f.connect(to);
  return f;
}

export function loop(to: AudioNode, buffer: AudioBuffer | undefined, rate = 1, pitchFade = .048) {
  if (!buffer) return;
  const c = to.context, source = c.createBufferSource(), gain = bus(to, 0);
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = rate;
  source.connect(gain);
  source.start(0, Math.random() * buffer.duration);
  let last = 0, pitch = rate;
  return {
    set(level: number, fade = .18, speed = pitch) {
      if (Math.abs(level - last) > .0006 || (!level && last)) {
        gain.gain.setTargetAtTime(last = level, c.currentTime, fade);
      }
      if (Math.abs(speed - pitch) > .003) {
        source.playbackRate.setTargetAtTime(pitch = speed, c.currentTime, pitchFade);
      }
    },
    retire() {
      gain.gain.setTargetAtTime(0, c.currentTime, .012);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.stop(c.currentTime + .08);
    },
  };
}

export function play(to: AudioNode, buffer: AudioBuffer | undefined, level: number, rate = 1, side = 0) {
  if (!buffer || level <= 0) return;
  const c = to.context, s = c.createBufferSource(), g = bus(side ? pan(to, side) : to, 0);
  const t = c.currentTime, end = t + buffer.duration / rate;
  s.buffer = buffer;
  s.playbackRate.value = rate;
  s.connect(g);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + .002);
  g.gain.setValueAtTime(level, end - .015);
  g.gain.linearRampToValueAtTime(0, end);
  s.start(t);
  return () => {
    if (c.currentTime >= end) return;
    const now = c.currentTime;
    if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(now);
    else {
      const value = g.gain.value;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(value, now);
    }
    g.gain.setTargetAtTime(0, now, .023);
    s.stop(now + .2);
  };
}

// Two damped returns with different wall distances. Change the sends and
// feedback, never a running delay time (pitch glide on a room change).
export function reflections(dry: AudioNode, output: AudioNode) {
  const c = dry.context;
  const taps = [.032, .087].map((seconds, i) => {
    const delay = c.createDelay(.1), send = bus(delay, 0);
    delay.delayTime.value = seconds;
    dry.connect(send);
    const wall = filter(pan(output, i ? .55 : -.48), i ? 2150 : 3600);
    delay.connect(wall);
    const feedback = bus(delay, .1);
    wall.connect(feedback);
    return { send, feedback };
  });
  let room = "";
  return (kind: "tunnel" | "plaza" | "street" | "park") => {
    if (room === kind) return;
    room = kind;
    const [a, b, tail] = kind === "tunnel" ? [.31, .26, .62] : kind === "plaza" ? [.046, .14, .31]
      : kind === "park" ? [.022, .012, .08] : [.155, .056, .24];
    taps.forEach(({ send, feedback }, i) => {
      send.gain.setTargetAtTime(i ? b : a, c.currentTime, .21);
      feedback.gain.setTargetAtTime(tail, c.currentTime, .25);
    });
  };
}
