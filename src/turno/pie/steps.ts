export const sequence = ["left","right","up","right","down","right","left","up","left","down","up","right","down"] as const;
export type Step = typeof sequence[number];
export const direction:Record<Step,"left"|"right"|"turn"|"forward">={
  left:"left",right:"right",up:"forward",down:"turn",
};
export const span=(step:Step)=>step==="down"?4:2;
export const beats=sequence.map((_,i)=>4+sequence.slice(0,i).reduce((sum,step)=>sum+span(step),0));
export const endBeat=beats.at(-1)!+span(sequence[sequence.length-1]);
export const early=1.15, late=.82;
export const downbeat=.6; // Measured quarter note, in seconds, at 100 BPM.

export function callAt(beat:number) {
  return beats.findIndex(at=>at+late>=beat);
}
export function activeAt(beat:number) {
  for (let i=beats.length-1;i>=0;i--) if (beats[i]<=beat) return i;
  return -1;
}
// Separate the music clock from the input windows. Pausing, a hidden
// tab or a missing audio device should never eat the next move.
export function lesson() {
  const presses=new Map<number,number>();
  return {
    give(beat:number,step:Step) {
      const i=callAt(beat);
      if (i<0 || presses.has(i) || beat<beats[i]-early || step!==sequence[i]) return false;
      presses.set(i,Math.max(0,beat-beats[i]));
      return true;
    },
    presses,
    current(beat:number) {
      const i=activeAt(beat);
      if (i<0) return;
      const step=sequence[i], elapsed=beat-beats[i], length=span(step);
      const lag=presses.get(i);
      return {move:direction[step],phase:elapsed/length,
        pupil:lag===undefined?"rest" as const:direction[step],
        pupilPhase:lag===undefined?0:Math.max(0,(elapsed-lag)/(length-lag))};
    },
  };
}
