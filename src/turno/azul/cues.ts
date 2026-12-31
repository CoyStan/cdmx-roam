import type { Way } from "./save";

// Logical travel of the two controls. The prop master uses the same
// horizontal register for the four cutouts in the interchangeable scenery.
export const stops=[-.78,-.35,.24,.76];
export const heights=[0,.62,-.29,.28];
export type Tip = "above" | "below" | "left" | "right";
export function correct(way:Way,beat:number,x:number,lift:number):Tip|undefined {
  if (x<stops[beat]-.135) return "right";
  if (x>stops[beat]+.135) return "left";
  if (way==="hand") return;
  if (beat===1) return lift<.42 ? "above" : undefined;
  if (beat===2) return lift>-.06 ? "below" : undefined;
  if (lift<heights[beat]-.215) return "above";
  if (lift>heights[beat]+.215) return "below";
}
