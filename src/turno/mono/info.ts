import type { Place } from "../../core/types";
import type { Pose } from "../../drive/place";

// Eastbound Reforma, outer lane at Lola’s curb. The two picture cars
// point the same way. Start driving from the spot the player picked.
export const monoCabs: readonly [Pose, Pose] = [
  { x: -61.81, z: 43.42, heading: 2.0349 },
  { x: -55.55, z: 40.275, heading: 2.0359 },
];
export const monoPickup = monoCabs[1];
export const monoSite: Place = {
  id: "story-foto-mono", es: "El moñito", en: "The little bow", sub: "El Ángel",
  x: -56.9, z: 45.34, heading: 2.25, onFoot: true,
};

// The driving target is the same landmark approach as the visit to Tere.
// The portrait taxi sits a little farther east in the usual Foto Roma spot.
export const monoDrop: Pose = { x: 2771.09, z: -804.46, heading: 1.4107 };
export const monoBay: Pose = { x: 2772.73, z: -804.98, heading: 1.414 };
