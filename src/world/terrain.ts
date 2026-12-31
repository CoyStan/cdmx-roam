import { readPack } from "../core/pack";
import type { Chunk, ChunkArrays } from "../core/types";
import type { heightIndex, roadMask } from "./ground-height";
import type { groundMesh } from "./ground-mesh";

export interface Terrain {
  mesh: ReturnType<typeof groundMesh>;
  heights: ReturnType<typeof heightIndex>;
  roads: ReturnType<typeof roadMask>;
}

export interface TileRequest { cx: number; cz: number; size: number }
export type TileResult = { key: string; chunk: Chunk } | { key: string; error: string };

export async function readTile({ cx, cz, size }: TileRequest): Promise<Chunk> {
  const { arrays: data } = await readPack<ChunkArrays>(`world/c_${cx}_${cz}.bin`);
  if (!data.gi?.length || !data.gp?.length) throw new Error("Empty ground");
  return { cx, cz, x: (cx + .5) * size, z: (cz + .5) * size, data, distance: 0 };
}
