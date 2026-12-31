// Shared contract. The frame is metric: x grows east, z grows south, y is up and
// the origin is the column of the Ángel de la Independencia.
// A heading `rot` r always means "local +Z points to (sin r, 0, cos r)", which is
// exactly Object3D.rotation.y = r.
import type { ArrivalSpace } from "../world/arrival-space";
import type { WorldIndex } from "../world/chunks";
import type { Terrain } from "../world/terrain";
import type { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, Texture, Vector3, WebGLRenderer } from "three";

export type TimeOfDay = "atardecer" | "dia" | "noche";
export type Lang = "es" | "en";
export type Tier = "low" | "medium" | "high";
export type Mode = "title" | "walk" | "drive";

export interface Quality {
  tier: Tier;
  mobile: boolean;
  pixelRatio: number;
  shadowSize: number; // Shadow map side in px.
  reuseShadows?: boolean; // One extra frame between updates under sustained load.
  shadowRadius: number; // Half side of the lit box around the focus, metres.
  chunkRadius: number; // Metres of city kept loaded.
  propRadius: number; // Metres where furniture and near trees are drawn.
  facadeSize: number; // Side of a facade layer in px.
  traffic: number;
  pedestrians: number;
  post: boolean; // Bloom, grading and antialiasing through the composer.
  ao: boolean;
  maxChunks?: number; // Hard resident chunk cap on memory-constrained mobile devices.
  maxLandmarks?: number; // Hard resident skyline landmark cap on mobile devices.
  maxV2Landmarks?: number; // Hard resident procedural V2 landmark cap on mobile devices.
}

/** One 512 m chunk as baked by scripts/bake_city.py. Positions are Int16 / 50 = metres from the chunk centre. */
export interface ChunkArrays {
  // Buildings. Rings are consecutive, outer only, first point not repeated.
  // Outward normal of an edge a->b is (dz, -dx) with d = normalize(b - a).
  bv: Int16Array; // x,z pairs of every ring vertex.
  bn: Uint8Array; // Vertices per building.
  bh: Uint16Array; // Height in dm.
  bz: Uint8Array; // Zone: 0 Centro Histórico, 1 Roma, 2 Condesa/Hipódromo, 3 Juárez/Cuauhtémoc/Tabacalera, 4 other barrios, 5 San Miguel Chapultepec/Polanco.
  bs: Uint16Array; // Seed shared by all the pieces of one building.
  bf: Uint8Array; // Flags: 1 fronts Reforma, 2 fronts Insurgentes, 4 shops and offices.
  be: Uint8Array; // Per ring vertex, wall from it to the next: 0 hidden, 1 blank party wall, 2 street facade, 3 plain windows (courts, exposed towers).
  bb: Uint16Array; // Per ring vertex, height in dm where that wall starts to be visible.
  // Ground mesh.
  gp: Int16Array; // x,z pairs.
  gy: Uint8Array; // Height in cm (kerb = 15).
  gm: Uint8Array; // Material, see GROUND.
  gu: Uint16Array; // Along a strip, / 50 = metres (paint and kerb sides).
  gv: Uint8Array; // Across a strip, 0..255.
  gn: Int8Array; // Horizontal normal x,z / 127 of kerb sides, 0,0 on flat ground.
  gi: Uint16Array | Uint32Array;
  // Furniture: kind (PROP), position, rot / 256 * 2PI, scale / 100.
  pk: Uint8Array; pp: Int16Array; pr: Uint8Array; ps: Uint8Array;
  // Parked cars: position, rot / 65536 * 2PI, seed.
  cp: Int16Array; cr: Uint16Array; cs: Uint8Array;
}
export interface Chunk { cx: number; cz: number; x: number; z: number; /* centre */ data: ChunkArrays; distance: number; terrain?: Terrain }

export const GROUND = { ASPHALT: 0, SIDEWALK: 1, YARD: 2, GRASS: 3, PATH: 4, WATER: 5, PLAZA: 6, KERB: 7, KERBSIDE: 8, WHITE: 9, DASH: 10, YELLOW: 11, ZEBRA: 12 } as const;
export const PROP = { JACARANDA: 0, LAUREL: 1, AHUEHUETE: 2, FRESNO: 3, PALMA: 4, LAMP: 20, SIGNAL: 21, BENCH: 22, TACOS: 23, TAMALES: 24, PLANTER: 25, REFORMA_LAMP: 26 } as const;

export interface Edge {
  id: number; a: number; b: number; // Node ids. Travel runs a -> b.
  cls: number; // 0 motorway, 1 primary, 2 secondary, 3 tertiary, 4 residential, 5 living street, 6 service, 7 busway.
  fwd: number; back: number; // Lanes each way. back = 0 means one way.
  half: number; // Half width of the asphalt, m.
  lane: number; // Lane width, m.
  name: string;
  walk: number; // 1: right sidewalk is walkable, 2: left, 4: cars park on the kerb, 8: roundabout.
  pts: Float32Array; // x,z pairs.
  length: number;
}
export interface Graph {
  nodes: Float32Array; // x,z pairs.
  edges: Edge[];
  out: number[][]; // Edge ids that can be entered from each node (one way respected). Use e.a === node to know the sense.
  metrobus: { line: string; color: string; pts: [number, number][] }[];
  /** Closest street within `reach` metres. */
  nearest(x: number, z: number, reach?: number, accept?: (e: Edge) => boolean): { edge: Edge; distance: number; along: number; x: number; z: number; dx: number; dz: number } | null;
  /** Edges with some point inside the square of half side r. */
  around(x: number, z: number, r: number): Edge[];
  /** Point and unit tangent at `s` metres from a. */
  at(e: Edge, s: number, out: { x: number; z: number; dx: number; dz: number }): void;
}

export interface Collider {
  onRoad(x: number, z: number): boolean;
  /** Height of the walkable floor. `y` is the current height of the feet: surfaces more than `step` above it are walls. */
  floor(x: number, z: number, y: number, walking?: boolean): number;
  /** Moves a circle out of walls. Mutates p (x,z), returns true when it touched something. */
  resolve(p: { x: number; z: number }, radius: number, y: number, step?: number): boolean;
  /** True when a segment is free of buildings. Camera and spawns use it. Returns the free fraction 0..1. */
  sweep(x0: number, z0: number, x1: number, z1: number, y: number): number;
  /** Dynamic discs (parked and moving cars), rebuilt by their owners each frame. */
  dynamic: { x: number; z: number; r: number; owner: unknown }[];
}

export interface Input {
  x: number; y: number; // Move axes, -1..1. y > 0 is forward. On foot and at the wheel.
  gas: number; brake: number; handbrake: boolean;
  lookBack?: boolean;
  run: boolean; jump: boolean;
  lookX: number; lookY: number; // Radians to turn this frame. Consumed (zeroed) by the camera owner.
  zoom: number; // Wheel steps, consumed.
}

/** A pedestrian waiting at the curb can signal an approaching bus. */
export type Walker = {
  on: boolean; x: number; z: number;
  hail?: { bearing: number; age: number; platform: boolean };
};

/** Everything a system may need. Created by main.ts before any system. */
export interface Game {
  worldIndex?: WorldIndex & { outline: [number, number][] };
  renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera;
  quality: Quality;
  sun: DirectionalLight; sky: HemisphereLight;
  time: TimeOfDay; morning?: boolean; lang: Lang; mode: Mode; paused: boolean; photo: boolean;
  graph: Graph; collider: Collider; arrivals?: ArrivalSpace;
  chunks: { list: Map<string, Chunk>; onAdd: ((c: Chunk) => void)[]; onRemove: ((c: Chunk) => void)[] };
  input: Input;
  handoff?: { time: number };
  /** Hide passers-by between the tripod and subject, without stopping their walk. */
  portraitSpace?: { x: number; z: number; radiusSq: number; steam?: number; wave?: number };
  /** Reserve an outdoor stage for its cast while the player is free to move. */
  audienceSpace?: { x:number; z:number; radiusSq:number };
  releasePointer?(): void;
  canRecover?: () => boolean;
  recover?: () => void;
  lightMode?: (enabled?: boolean) => boolean;
  /** Live pedestrian positions for nearby traffic. */
  walkers?: readonly Walker[];
  /** Pedestrian group crossing the street together on a story walk. */
  crossing?: readonly { x: number; z: number }[];
  /** Where the player is (feet or vehicle), its heading and its speed in m/s. */
  focus: Vector3; heading: number; speed: number;
  firstPerson: boolean;
  /** Vehicle within reach or being driven, for the action pill. */
  action: { kind: "enter" | "exit"; name: string; vehicleId?: string; occupied?: boolean } | null;
  vehicle: string | null; // Id of the driven vehicle.
  place: { colonia: string; street: string };
  emit(event: GameEvent, detail?: unknown): void;
  /** A timed run sets this to refuse shortcuts: return true to drop the event. */
  lock?: (event: GameEvent, detail: unknown) => boolean;
  on(event: GameEvent, run: (detail: any) => void): void;
}
export type GameEvent =
  | "time" | "lang" | "mode" | "quality" | "pause" | "photo" | "sheet"
  | "action" // E pressed: enter or leave a vehicle.
  | "take" // Taking an occupied vehicle on foot. Detail is the boarding position.
  | "vehicle" // detail: id. Asks for another vehicle from the garage while driving, or spawns it next to the walker and gets in.
  | "horn" | "siren" // Toggles.
  | "view" // V: first or third person.
  | "teleport" // detail: Place
  | "step" | "jump" | "land" | "crash" | "door" // Sounds. detail: strength 0..1
  | "sound"; // detail: boolean

export interface System {
  name: string;
  update(dt: number, g: Game): void;
  /** Rebuild essential GPU data before gameplay resumes. A second loss invalidates the first restore. */
  restore?(current: () => boolean): Promise<void>;
}
export interface Place {
  id: string; es: string; en: string; sub: string; x: number; z: number; heading: number; target?: { x: number; z: number };
  /** A fast trip to a pedestrian address parks the vehicle before arrival. */
  onFoot?: boolean;
}
export type { Texture };
