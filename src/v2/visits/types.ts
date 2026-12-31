import type { PerspectiveCamera, Scene } from "three";
import type { Game } from "../../core/types";

/** A self-contained view of a site beyond the street map. The host keeps the
 * city paused, isolates input and renders this scene with the existing context.
 * Views never receive the city, renderer, navigation, scores or saved position.
 */
export type VisitOptions = {
  lang: Game["lang"];
  time: Game["time"];
  mobile: boolean;
  /** Interactive overlay within the host, underneath its permanent exit bar. */
  controls: HTMLElement;
  /** Aborted before dispose, including on setup failure or page teardown. */
  signal: AbortSignal;
};

export type Visit = {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Called before the first draw, then on viewport changes. CSS pixels. */
  resize(width: number, height: number): void;
  update(dt: number): void;
  /** The host calls this for non-global key events, including key release. */
  key?(event: KeyboardEvent): void;
  /** Clear all held actions when focus is lost. */
  release(): void;
  dispose(): void;
};

export type VisitFactory = (options: VisitOptions) => Visit;
