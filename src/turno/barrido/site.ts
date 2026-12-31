import type { Pose } from "../../drive/place";

// Westbound on Álvaro Obregón. Start eight metres in front of Luz’s
// parked Vocho, on the same carriageway as the first delivery.
export const START: Pose = { x:794.2179, z:959.5403, heading:-1.365168 };

// The pin needs to be on the road. Targeting the lens instead snaps GPS
// to the eastbound lanes and sends the scooter around the block. Park by
// the median just past the lamp, leaving the westbound outer lane to Luz.
export const PARK: Pose = { x:49.8565, z:1118.1639, heading:-1.3578 };

// Standing on the raised camellón at y=.15, looking across both lanes at
// Vera's sign. The line from the dismount passes east of the planter.
export const LENS = { x:43.5957, y:1.60, z:1127.0588, heading:-2.6306 };
