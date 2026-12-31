import type { Place } from "../../core/types";
import { jobs, type JobId } from "./copy";

// Marks on the pavement where a photographer can walk up to the subject.
// The traffic controller chooses the legal adjacent lane for a moving vehicle.
function site(id: JobId, x: number, z: number, heading: number): Place {
  const job = jobs[id];
  return { id: "story-foto-" + id, x, z, heading, sub: job.area, es: job.title.es, en: job.title.en };
}
export const locations: Record<JobId, Place> = {
  vera: site("vera", 926.34, 1325.96, 2.23),
  lola: site("lola", -56.9, 45.34, 2.25),
  tere: site("tere", 2771.1, -798.86, 3.062),
  studio: site("studio", 889.52, 1219.4, -2.914),
};
