import type { Bank } from "./bank";
import { play } from "./nodes";

export type MissionCue = "tension" | "success" | "fail" | "chase" | "calm";

declare module "../../core/types" {
  interface Game {
    playCue?(cue: MissionCue): void;
    setDialogue?(active: boolean): void;
  }
}

const levels = { tension: .17, success: .235, fail: .2, chase: .205, calm: .145 };

export function createCues(output: AudioNode, radio: GainNode, bank: Bank) {
  let fade: (() => void) | undefined;
  function stop() {
    fade?.();
    fade = undefined;
    const t = output.context.currentTime;
    radio.gain.cancelScheduledValues(t);
    radio.gain.setTargetAtTime(.68, t, .26);
  }
  return {
    stop,
    play(key: MissionCue) {
      if (!bank[key]) return;
      stop();
      const t = output.context.currentTime;
      radio.gain.setTargetAtTime(.16, t, .042);
      radio.gain.setTargetAtTime(.68, t + bank[key].duration - .25, .36);
      fade = play(output, bank[key], levels[key]);
    },
  };
}
