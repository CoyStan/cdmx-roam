// The garage. Real dimensions in metres and the handling of each vehicle.
export type Spec = {
  motorcycle?: boolean;
  length: number; width: number; height: number; wheelbase: number; wheelRadius: number;
  reverseKmh: number; accel: number; brake: number;
  steerLow: number; steerHigh: number; // Steering lock parked and flat out, radians.
  yawResponse: number; cornering: number; // Lateral limit in g.
  grip: number; driftGrip: number; driftYaw: number;
  suspension: { frequency: number; damping: number; pitch: number; roll: number; bounce: number };
  arm: number; // Length of the chase camera.
  eye: [number, number, number]; // First person camera: x, y, z.
  axles: { front: number; rear: number; face: number; rim: number };
  gears: number; idle: number; red: number; // Engine, rpm.
};
export type Vehicle = { id: string; name: string; short: string; kindEs: string; kindEn: string; accent: string; thumb: string; topKmh: number; stats: [number, number, number, number]; spec: Spec };
const deg = Math.PI / 180;
// stats: speed, thrust, control, weight (0..10).
export const CATALOG: Vehicle[] = [
  { id: "taxi_rosa", name: "Taxi Rosa CDMX", short: "Taxi Rosa", kindEs: "Sedán urbano", kindEn: "City sedan", accent: "#ff5c9d", thumb: "vehicles/taxi_rosa.webp", topKmh: 164, stats: [6, 7, 8, 4],
    spec: { length: 4.4, width: 1.76, height: 1.645, wheelbase: 2.6, wheelRadius: 0.32, reverseKmh: 38, accel: 8.8, brake: 14.8, steerLow: 39 * deg, steerHigh: 6.4 * deg, yawResponse: 12.8, cornering: 1.36, grip: 10, driftGrip: 2.32, driftYaw: 0.87,
      suspension: { frequency: 11, damping: 0.55, pitch: 0.0052, roll: 0.0058, bounce: 0.006 }, arm: 6.4, eye: [0, 1.22, 0.62], axles: { front: 1.305, rear: -1.255, face: 0.855, rim: 0.21 }, gears: 5, idle: 850, red: 6200 } },
  { id: "patrulla_ssc", name: "Patrulla SSC", short: "Patrulla SSC", kindEs: "Sedán policial", kindEn: "Police sedan", accent: "#5b8cff", thumb: "vehicles/patrulla_ssc.webp", topKmh: 199, stats: [8, 8, 7, 6],
    spec: { length: 4.95, width: 1.9, height: 1.655, wheelbase: 2.95, wheelRadius: 0.35, reverseKmh: 44, accel: 11, brake: 16, steerLow: 36 * deg, steerHigh: 5.6 * deg, yawResponse: 13.6, cornering: 1.44, grip: 10.4, driftGrip: 2.15, driftYaw: 0.96,
      suspension: { frequency: 10.5, damping: 0.6, pitch: 0.0048, roll: 0.005, bounce: 0.005 }, arm: 6.8, eye: [0, 1.24, 0.6], axles: { front: 1.49, rear: -1.425, face: 0.905, rim: 0.24 }, gears: 6, idle: 700, red: 5800 } },
  { id: "vocho_clasico", name: "Vocho Clásico", short: "Vocho", kindEs: "Icono ligero", kindEn: "Lightweight icon", accent: "#5fce7b", thumb: "vehicles/vocho_clasico.webp", topKmh: 126, stats: [4, 5, 8, 2],
    spec: { length: 4.05, width: 1.54, height: 1.669, wheelbase: 2.4, wheelRadius: 0.32, reverseKmh: 30, accel: 7.2, brake: 12, steerLow: 45 * deg, steerHigh: 7.6 * deg, yawResponse: 15.8, cornering: 1.29, grip: 8.4, driftGrip: 1.68, driftYaw: 1.18,
      suspension: { frequency: 9, damping: 0.4, pitch: 0.0085, roll: 0.0092, bounce: 0.011 }, arm: 6, eye: [0, 1.3, 0.5], axles: { front: 1.306, rear: -1.2, face: 0.815, rim: 0.2 }, gears: 4, idle: 800, red: 4600 } },
  { id: "metrobus", name: "Metrobús", short: "Metrobús", kindEs: "Transporte BRT", kindEn: "Rapid transit bus", accent: "#ff5a4d", thumb: "vehicles/metrobus.webp", topKmh: 92, stats: [3, 2, 3, 10],
    spec: { length: 11.8, width: 2.55, height: 3.534, wheelbase: 6.1, wheelRadius: 0.48, reverseKmh: 18, accel: 3.1, brake: 7.4, steerLow: 38 * deg, steerHigh: 8 * deg, yawResponse: 3.3, cornering: 0.6, grip: 6.7, driftGrip: 2.65, driftYaw: 0.26,
      suspension: { frequency: 5.4, damping: 0.5, pitch: 0.0062, roll: 0.011, bounce: 0.012 }, arm: 13.5, eye: [0, 2.35, 5.6], axles: { front: 3.33, rear: -2.865, face: 1.262, rim: 0.3 }, gears: 6, idle: 550, red: 2400 } },
  { id: "pesero", name: "Pesero", short: "Pesero", kindEs: "Microbús clásico", kindEn: "Classic microbus", accent: "#35c2a0", thumb: "vehicles/pesero.webp", topKmh: 104, stats: [4, 3, 5, 7],
    spec: { length: 6.4, width: 2.2, height: 3.043, wheelbase: 3.6, wheelRadius: 0.41, reverseKmh: 24, accel: 4.3, brake: 8.2, steerLow: 37 * deg, steerHigh: 7.4 * deg, yawResponse: 5.7, cornering: 0.85, grip: 6.8, driftGrip: 2.1, driftYaw: 0.65,
      suspension: { frequency: 5.2, damping: 0.38, pitch: 0.012, roll: 0.016, bounce: 0.021 }, arm: 9.6, eye: [0, 2.05, 2.75], axles: { front: 2.29, rear: -1.461, face: 1.17, rim: 0.25 }, gears: 4, idle: 650, red: 3400 } },
  { id: "deportivo", name: "Deportivo Nocturno", short: "Deportivo", kindEs: "Cupé de alto desempeño", kindEn: "High performance coupé", accent: "#ffb547", thumb: "vehicles/deportivo.webp", topKmh: 258, stats: [10, 10, 9, 4],
    spec: { length: 4.55, width: 1.88, height: 1.473, wheelbase: 2.7, wheelRadius: 0.34, reverseKmh: 48, accel: 15, brake: 19.5, steerLow: 40 * deg, steerHigh: 4.9 * deg, yawResponse: 15.8, cornering: 1.76, grip: 10.2, driftGrip: 1.45, driftYaw: 1.54,
      suspension: { frequency: 14, damping: 0.75, pitch: 0.003, roll: 0.0028, bounce: 0.003 }, arm: 6.3, eye: [0, 1.12, 0.45], axles: { front: 1.404, rear: -1.312, face: 0.935, rim: 0.25 }, gears: 7, idle: 950, red: 7600 } },
];
const like = (id: string, over: Partial<Spec>): Spec => ({ ...CATALOG.find((v) => v.id === id)!.spec, ...over });
/** Civil cars borrowed in the street. They are not in the garage. */
export const STREET: Vehicle[] = [
  { id: "sedan", name: "Sedán", short: "Sedán", kindEs: "Auto particular", kindEn: "Private car", accent: "#c9d2da", thumb: "vehicles/taxi_rosa.webp", topKmh: 162, stats: [6, 6, 8, 4], spec: like("taxi_rosa", {}) },
  { id: "hatch", name: "Compacto", short: "Compacto", kindEs: "Auto particular", kindEn: "Private car", accent: "#c9d2da", thumb: "vehicles/taxi_rosa.webp", topKmh: 154, stats: [6, 6, 8, 3], spec: like("taxi_rosa", { length: 4.1, accel: 8.2 }) },
  { id: "suv", name: "Camioneta familiar", short: "Camioneta", kindEs: "Auto particular", kindEn: "Private car", accent: "#c9d2da", thumb: "vehicles/taxi_rosa.webp", topKmh: 160, stats: [6, 6, 7, 6], spec: like("taxi_rosa", { length: 4.25, width: 1.86, height: 1.9, wheelRadius: 0.35, accel: 7.75, arm: 6.9, eye: [0, 1.45, 0.62], suspension: { frequency: 9, damping: 0.45, pitch: 0.007, roll: 0.009, bounce: 0.008 } }) },
  { id: "berlina", name: "Berlina", short: "Berlina", kindEs: "Auto particular", kindEn: "Private car", accent: "#c9d2da", thumb: "vehicles/deportivo.webp", topKmh: 205, stats: [8, 8, 7, 6], spec: like("patrulla_ssc", {}) },
  { id: "vocho", name: "Vocho", short: "Vocho", kindEs: "Icono ligero", kindEn: "Lightweight icon", accent: "#5fce7b", thumb: "vehicles/vocho_clasico.webp", topKmh: 126, stats: [4, 5, 8, 2], spec: like("vocho_clasico", {}) },
  { id: "camioneta", name: "Camioneta de reparto", short: "Reparto", kindEs: "Reparto", kindEn: "Delivery van", accent: "#d9dde0", thumb: "vehicles/pesero.webp", topKmh: 108, stats: [4, 3, 5, 7], spec: like("pesero", {}) },
];
export const vehicleOf = (id: string) => CATALOG.find((v) => v.id === id) ?? STREET.find((v) => v.id === id);
export const specOf = (id: string): Spec => (vehicleOf(id) ?? CATALOG[id === "remolque" ? 3 : 0]).spec;
