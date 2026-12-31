import { RoadRouter, type RoadEdge, type RoadRoute } from "./navigation-router";
import type { Roads, RouteReply, RouteRequest, Span } from "./navigation-messages";

function unpack({ nodes, edges, points }: Roads) {
  const roads: RoadEdge[] = [];
  for (let i = 0; i + 4 < edges.length; i += 4) {
    const pts = points.subarray(edges[i], edges[i + 4]), flags = edges[i + 3];
    let length = 0;
    for (let j = 2; j < pts.length; j += 2)
      length += Math.hypot(pts[j] - pts[j - 2], pts[j + 1] - pts[j - 1]);
    roads.push({ id: roads.length, a: edges[i + 1], b: edges[i + 2], cls: flags >>> 4, walk: (flags >>> 2) & 3,
      fwd: flags & 1, back: (flags >>> 1) & 1, pts, length });
  }
  return new RoadRouter({ nodes, edges: roads });
}

// Cheap lower bounds for live tracking. Preserve exact nearest-segment
// selection at crossings without projecting onto every street every frame.
function bounds(route: RoadRoute | null) {
  const spans: Span[] = [];
  if (!route) return spans;
  const { points } = route;
  for (let start = 0; start + 1 < points.length; start += 16) {
    const end = Math.min(start + 16, points.length - 1);
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (let i = start; i <= end; i++) {
      const { x, z } = points[i];
      west = Math.min(west, x); east = Math.max(east, x);
      north = Math.min(north, z); south = Math.max(south, z);
    }
    spans.push({ start, end, west, east, north, south });
  }
  return spans;
}

let router: RoadRouter;
self.onmessage = ({ data }: MessageEvent<RouteRequest>) => {
  if (data.type === "init") {
    router = unpack(data);
    self.postMessage({ type: "ready" } satisfies RouteReply);
    return;
  }
  const { type, version, from } = data;
  const start = router.snap(from);
  const edge = start?.edge.id ?? -1;
  if (type === "probe") {
    self.postMessage({ type, version, edge } satisfies RouteReply);
    return;
  }
  const route = router.route(from, data.to, data.walking, start);
  self.postMessage({ type, version, edge, route, spans: bounds(route) } satisfies RouteReply);
};
