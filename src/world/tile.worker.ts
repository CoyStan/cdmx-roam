import { loadGraph } from "../core/graph";
import { heightIndex, roadMask } from "./ground-height";
import { groundMesh, laneIndex } from "./ground-mesh";
import { readTile, type TileRequest, type TileResult } from "./terrain";

// All tiles share a single road index. Its versioned pack is already in the
// HTTP cache. Building the index here avoids cloning thousands of JS objects.
const roads = loadGraph().then(graph => ({ graph, lanes: laneIndex(graph) }));
self.onmessage = async ({ data }: MessageEvent<TileRequest>) => {
  const key = data.cx + "," + data.cz;
  try {
    const [chunk, { graph, lanes }] = await Promise.all([readTile(data), roads]);
    const mesh = groundMesh(chunk, graph, lanes.get(key) ?? []);
    const heights = heightIndex(chunk), mask = roadMask(chunk.data);
    chunk.terrain = { mesh, heights, roads: mask };
    // All the views in chunk.data share the one inflated pack.
    postMessage({ key, chunk } satisfies TileResult, {
      transfer: [chunk.data.gi.buffer, mesh.pos.buffer, mesh.uvw.buffer, mesh.aux.buffer,
        mesh.index.buffer, heights.offsets.buffer, heights.triangles.buffer, mask.buffer],
    });
  } catch (error) {
    postMessage({ key, error: String(error) } satisfies TileResult);
  }
};
