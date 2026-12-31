import TileWorker from "./tile.worker?worker";
import type { Chunk } from "../core/types";
import { readTile, type TileRequest, type TileResult } from "./terrain";

interface Pending { request: TileRequest; resolve: (chunk: Chunk | Promise<Chunk>) => void }

/** Chunks owns deduplication, priority, arrival checks and the publish queue.
 * A failed worker must never turn a valid tile into a permanent exclusion. */
export class TileLoader {
  private worker?: Worker;
  private pending = new Map<string, Pending>();

  constructor() {
    try {
      const worker = this.worker = new TileWorker();
      worker.onmessage = ({ data }: MessageEvent<TileResult>) => {
        const job = this.pending.get(data.key);
        if (!job) return;
        this.pending.delete(data.key);
        if ("chunk" in data) job.resolve(data.chunk);
        else job.resolve(readTile(job.request));
      };
      worker.onmessageerror = worker.onerror = () => {
        worker.terminate();
        this.worker = undefined;
        for (const job of this.pending.values()) job.resolve(readTile(job.request));
        this.pending.clear();
      };
    } catch {
      // Worker creation can be blocked by the host's content security policy.
    }
  }

  request(cx: number, cz: number, size: number) {
    const worker = this.worker, request = { cx, cz, size };
    if (!worker) return readTile(request);
    return new Promise<Chunk>(resolve => {
      this.pending.set(cx + "," + cz, { request, resolve });
      worker.postMessage(request);
    });
  }
}
