import type { Graph } from "./types";
import type { Point, RoadRoute } from "./navigation-router";

export type Roads = { type: "init"; nodes: Float32Array; edges: Uint32Array; points: Float32Array };
export type RouteRequest = Roads |
  { type: "probe"; version: number; from: Point } |
  { type: "plan"; version: number; from: Point; to: Point; walking: boolean };
export type Span = { start: number; end: number; west: number; east: number; north: number; south: number };
export type RouteReply = { type: "ready" } | { version: number; edge: number } & (
  { type: "probe" } | { type: "plan"; route: RoadRoute | null; spans: Span[] }
);

// Once at boot. Graph methods cannot be cloned and the live arrays share
// a pack buffer with traffic and the map. Only transfer our private copies.
export function copyRoads(graph: Graph): Roads {
  const edges = new Uint32Array(graph.edges.length * 4 + 1);
  let length = 0;
  for (const e of graph.edges) length += e.pts.length;
  const points = new Float32Array(length);
  let i = 0, at = 0;
  for (const e of graph.edges) {
    edges[i++] = at;
    edges[i++] = e.a;
    edges[i++] = e.b;
    edges[i++] = (e.cls << 4) | ((e.walk & 3) << 2) | (e.fwd ? 1 : 0) | (e.back ? 2 : 0);
    points.set(e.pts, at);
    at += e.pts.length;
  }
  edges[i] = at;
  return { type: "init", nodes: graph.nodes.slice(), edges, points };
}
