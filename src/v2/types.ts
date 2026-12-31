import type * as THREE from "three";
import type { dress, env } from "../core/env";
import type { Game } from "../core/types";
import { project } from "../core/region";
export { project };

export interface V2BuildContext {
  readonly THREE: typeof THREE;
  readonly game: Game;
  readonly env: typeof env;
  readonly dress: typeof dress;
  project: typeof project;
  /** Ground at a game position, including loaded curbs and landmark fields. */
  elevation(x: number, z: number): number;
}

/** Build local geometry once. The registry supplies translation and heading in radians. */
export interface V2LandmarkSpec {
  id: string;
  name: string;
  district?: string;
  lat: number;
  lon: number;
  heading?: number;
  radius?: number;
  /** Lot dimensions and optional local centre offset for a site without a baked exclusion mask. */
  footprint?: [width: number, depth: number, offsetX?: number, offsetZ?: number];
  replaces?: string;
  build(three: typeof THREE, context: V2BuildContext): THREE.Object3D | { group: THREE.Object3D };
}

export interface V2PropPlacement {
  kind: string;
  lat: number;
  lon: number;
  heading?: number;
  scale?: number;
}
