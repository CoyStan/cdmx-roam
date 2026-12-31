// Eight 120 Hz steps at 15 fps, plus one step of scheduling jitter.
// Keep loading stalls and background tabs bounded. The same clock must
// drive the player, traffic, rivals and timed activities.
export function frameSeconds(deltaMs: number, playing = true) {
  return Math.max(0, Math.min(playing ? .075 : .05, deltaMs / 1000));
}
