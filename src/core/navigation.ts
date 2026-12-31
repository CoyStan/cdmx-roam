import NavigationWorker from "./navigation.worker?worker";
import type { Graph } from "./types";
import type { Point, Destination, RoadRoute, RoutePoint } from "./navigation-router";
import { copyRoads, type RouteReply, type RouteRequest, type Span } from "./navigation-messages";

export { RoadRouter } from "./navigation-router";
export type { Point, Destination, RoadRoute, RoutePoint } from "./navigation-router";

export type TurnHint = Readonly<{ direction: "straight" | "left" | "right" | "u-turn"; distanceM: number }>;
export type NavigationSnapshot = Readonly<{
  /** Changes on route replacement/clear. Live guidance reuses the same geometry. */
  version: number;
  status: "idle" | "pending" | "active" | "unreachable";
  destination: Destination | null;
  route: RoadRoute | null;
  /** Segment on the road and distance already travelled along the polyline. */
  segment: number;
  progressM: number;
  remainingM: number;
  /** Metres left to walk to the starting street, when needed. */
  walkingM?: number;
  etaS: number;
  nextTurn: TurnHint | null;
}>;

export interface NavigatorOptions {
  /** Supply () => game.mode === "drive" to follow lane directions at the wheel. */
  isDriving?: () => boolean;
  entrance?: (destination: Destination) => (Point & { radius: number }) | undefined;
  onArrival?: (destination: Destination) => void;
  /** Assumed urban traffic speed, defaults to 36 km/h. */
  speedMps?: number;
}

function empty(version: number, destination: Destination | null = null): NavigationSnapshot {
  return Object.freeze({
    version, destination, status: destination ? "pending" : "idle", route: null,
    segment: 0, progressM: 0, remainingM: 0, etaS: 0, nextTurn: null,
  });
}

function bearing(a: Point, b: Point) { return Math.atan2(b.x - a.x, b.z - a.z); }

function guidance(points: readonly RoutePoint[], segment: number, progress: number, heading: number, remaining: number): TurnHint {
  if (segment + 1 < points.length) {
    let previous = bearing(points[segment], points[segment + 1]);
    if (Math.cos(previous - heading) < -.8) return { direction: "u-turn", distanceM: 0 };
    for (let i = segment + 1; i + 1 < points.length; i++) {
      const next = bearing(points[i], points[i + 1]);
      const angle = Math.atan2(Math.sin(next - previous), Math.cos(next - previous));
      // +Z points south, so increasing game headings turn left.
      if (Math.abs(angle) > Math.PI / 5) {
        return {
          direction: Math.abs(angle) > Math.PI * .8 ? "u-turn" : angle > 0 ? "left" : "right",
          distanceM: points[i].distanceM - progress,
        };
      }
      previous = next;
    }
  }
  return { direction: "straight", distanceM: remaining };
}

/** Feed player coordinates every playing tick, even before selecting a destination. */
export class Navigator {
  private readonly worker?: Worker;
  private readonly isDriving: () => boolean;
  private driving = false;
  private readonly entrance: NavigatorOptions["entrance"];
  private radius = 30;
  private busy = true; // Initial graph indexing also coalesces early requests.
  private failed = false;
  private failedEdge = -1;
  private checked: Point = { x: NaN, z: NaN };
  private joining = false;
  private spans: Span[] = [];
  private readonly speed: number;
  private readonly onArrival?: NavigatorOptions["onArrival"];
  private state = empty(0);
  private x = NaN;
  private z = NaN;
  private heading = 0;
  private origin: Point = { x: NaN, z: NaN };
  private offTime = 0;
  private deviation = 0;

  constructor(graph: Graph, options: NavigatorOptions = {}) {
    this.entrance = options.entrance;
    this.isDriving = options.isDriving ?? (() => false);
    try {
      this.worker = new NavigationWorker();
      this.worker.onmessage = ({ data }: MessageEvent<RouteReply>) => this.receive(data);
      this.worker.onerror = this.worker.onmessageerror = () => {
        this.failed = true;
        this.busy = false;
        if (this.state.status === "pending") this.unreachable();
      };
      const roads = copyRoads(graph);
      this.worker.postMessage(roads, [roads.nodes.buffer, roads.edges.buffer, roads.points.buffer]);
    } catch {
      this.failed = true;
      this.busy = false;
    }
    this.speed = options.speedMps && options.speedMps > 0 ? options.speedMps : 10;
    this.onArrival = options.onArrival;
  }
  get snapshot() { return this.state; }
  get version() { return this.state.version; }

  setDestination(target: Destination) {
    const entrance = this.entrance?.(target);
    const { x, z } = entrance ?? target;
    const destination = Object.freeze({ id: target.id, name: target.name, x, z });
    this.radius = entrance?.radius ?? 30;
    this.state = empty(this.version + 1, destination);
    if (!Number.isFinite(this.x)) return;
    if (Math.hypot(destination.x - this.x, destination.z - this.z) < this.radius) this.arrive(destination);
    else if (!this.busy) this.plan(destination);
  }

  clearRoute() {
    if (this.state.destination) this.state = empty(this.version + 1);
    this.spans = [];
    this.offTime = this.deviation = 0;
  }

  private arrive(destination: Destination) {
    this.clearRoute();
    this.onArrival?.(destination);
  }

  dispose() {
    this.clearRoute();
    this.failed = true;
    this.worker?.terminate();
  }

  update(playerX: number, playerZ: number, headingRad: number, dt: number): NavigationSnapshot {
    if (!Number.isFinite(playerX) || !Number.isFinite(playerZ) || !Number.isFinite(headingRad)) return this.state;
    const moved = playerX !== this.x || playerZ !== this.z || headingRad !== this.heading;
    this.x = playerX; this.z = playerZ; this.heading = headingRad;
    const { destination, status } = this.state;
    if (!destination) return this.state;
    const direct = Math.hypot(destination.x - playerX, destination.z - playerZ);
    if (direct < this.radius) {
      this.arrive(destination);
      return this.state;
    }
    const driving = this.isDriving();
    if (status === "pending") {
      if (!this.busy) this.plan(destination);
    } else if (this.driving !== driving) {
      this.replan(destination);
    } else if (status === "unreachable") {
      // Only probe after movement. Sampling at most twice a second also
      // catches a player who crosses a junction and then stops.
      if (!this.busy && !this.failed && (playerX !== this.checked.x || playerZ !== this.checked.z)) {
        if (Number.isFinite(dt) && dt > 0) this.offTime += dt;
        if (this.offTime >= .5) {
          this.offTime = 0;
          this.checked = { x: playerX, z: playerZ };
          this.send({ type: "probe", version: this.version, from: this.checked });
        }
      }
    } else {
      if (moved && this.state.route) this.track(this.state.route, destination, direct);
      if (this.deviation <= 35 || this.onApproach()) this.offTime = 0;
      else if (Number.isFinite(dt) && dt > 0) {
        this.offTime += dt;
        if (this.offTime >= 1.2) this.replan(destination);
      }
    }
    return this.state;
  }

  // Walking from a park to the starting street can take several minutes.
  // Only reroute when the player also leaves that initial approach.
  private onApproach() {
    const first = this.state.route?.points[0] ?? this.origin;
    const dx = first.x - this.origin.x, dz = first.z - this.origin.z;
    const x = this.x - this.origin.x, z = this.z - this.origin.z;
    const t = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz || 1)));
    return (x - t * dx) ** 2 + (z - t * dz) ** 2 <= 35 ** 2;
  }

  private send(message: RouteRequest) {
    if (!this.worker) return;
    this.busy = true;
    this.worker.postMessage(message);
  }

  private replan(destination: Destination) {
    this.state = empty(this.version + 1, destination);
    this.plan(destination);
  }

  private plan(destination: Destination) {
    this.driving = this.isDriving();
    if (this.failed) return this.unreachable();
    // A replacement while busy only changes the desired destination. Send
    // the latest one when the outstanding reply drains, never a backlog.
    if (this.busy) return;
    this.origin = { x: this.x, z: this.z };
    this.offTime = 0;
    this.send({ type: "plan", version: this.version, from: this.origin, to: destination, walking: !this.driving });
  }

  private unreachable() {
    this.state = Object.freeze({ ...empty(this.version + 1, this.state.destination), status: "unreachable" });
  }

  private receive(reply: RouteReply) {
    this.busy = false;
    const { destination, status, version } = this.state;
    if (!destination || this.failed) return;
    if (reply.type === "ready" || reply.version !== version) {
      if (status === "pending" && Number.isFinite(this.x)) this.plan(destination);
      return;
    }
    if (reply.type === "probe") {
      if (reply.edge !== this.failedEdge) this.replan(destination);
      return;
    }
    if (this.driving !== this.isDriving()) return this.replan(destination);
    if (!reply.route) {
      this.failedEdge = reply.edge;
      this.checked = this.origin;
      this.unreachable();
      return;
    }
    this.spans = reply.spans;
    this.joining = !!reply.route.walkingStart;
    const direct = Math.hypot(destination.x - this.x, destination.z - this.z);
    this.track(reply.route, destination, direct, version + 1);
  }

  private track(route: RoadRoute, destination: Destination, direct: number, version = this.version) {
    const { points } = route;
    let best = (this.x - points[0].x) ** 2 + (this.z - points[0].z) ** 2;
    if (best <= 4 ** 2) this.joining = false;
    let progressM = 0, segment = 0;
    // Prefer the earlier segment at a crossing, particularly for one-way loops.
    for (const span of this.spans) {
      if (this.joining) break;
      const dx = Math.max(0, span.west - this.x, this.x - span.east);
      const dz = Math.max(0, span.north - this.z, this.z - span.south);
      if (dx * dx + dz * dz >= best) continue;
      for (let i = span.start; i < span.end; i++) {
        const a = points[i], b = points[i + 1], dx = b.x - a.x, dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((this.x - a.x) * dx + (this.z - a.z) * dz) / (dx * dx + dz * dz)));
        const d2 = (this.x - a.x - t * dx) ** 2 + (this.z - a.z - t * dz) ** 2;
        if (d2 < best) {
          best = d2; segment = i;
          progressM = a.distanceM + (b.distanceM - a.distanceM) * t;
        }
      }
    }
    const end = points[points.length - 1];
    const gap = Math.hypot(end.x - destination.x, end.z - destination.z);
    const road = route.distanceM - progressM;
    // Landmarks can be deep inside a pedestrian plaza. Do not draw a street
    // across it or announce arrival before the player reaches the actual pin.
    const approach = !this.joining && road < 30 && direct <= gap + 30;
    this.deviation = approach ? 0 : Math.sqrt(best);
    const walking = approach ? direct : this.deviation + gap;
    const driving = approach ? 0 : road;
    const remainingM = walking + driving;
    const etaS = Math.ceil(walking / 1.5 + driving / (this.driving ? this.speed : 1.5));
    const nextTurn = this.joining ? { direction: "straight" as const, distanceM: this.deviation } :
      approach ? { direction: "straight" as const, distanceM: direct } :
      guidance(points, segment, progressM, this.heading, remainingM);
    this.state = Object.freeze({
      version, status: "active", destination, route, segment, progressM,
      remainingM, walkingM: this.joining ? this.deviation : undefined, etaS, nextTurn: Object.freeze(nextTurn),
    });
  }
}

export function createNavigator(graph: Graph, options?: NavigatorOptions) {
  return new Navigator(graph, options);
}

/** Atlas/Passport may request a destination, or pass null to cancel. */
export const NAVIGATION_EVENT = "cdmx:navigate";
export function requestRoute(destination: Destination | null, host: EventTarget = window) {
  host.dispatchEvent(new CustomEvent(NAVIGATION_EVENT, { detail: destination }));
}

/** Bind once at game startup. The returned function removes the listener. */
export function bindNavigation(navigator: Navigator, host: EventTarget = window) {
  const listen = (event: Event) => {
    const target = (event as CustomEvent<Destination | null>).detail;
    if (target === null) navigator.clearRoute();
    else if (target && typeof target.name === "string" && Number.isFinite(target.x) && Number.isFinite(target.z))
      navigator.setDestination(target);
  };
  host.addEventListener(NAVIGATION_EVENT, listen);
  return () => host.removeEventListener(NAVIGATION_EVENT, listen);
}
