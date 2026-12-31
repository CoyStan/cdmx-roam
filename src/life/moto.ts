// Scooter hard points, in vehicle-local metres. The positive X grip is
// under the left hand. Keep the pose solver and both fleet shaders in sync.
export const MOTO = {
  barZ: .46, gripX: .304, gripY: 1.06, gripZ: .39,
  steeringRatio: .68, handleLimit: .29,
  dialY: 1.164, dialZ: .431, dialTilt: .83,
  pitchPivot: .42, footboard: .313,
} as const;
