import { asset } from "./asset";
// Reads the packs written by scripts/bake_city.py. The bytes are always gzip, so
// the size on the wire never depends on how the server is configured.
const TYPES = { int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array } as const;

export async function inflate(url: string): Promise<ArrayBuffer> {
  const r = await fetch(asset(url));
  if (!r.ok || !r.body) throw new Error(`${r.status} ${url}`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes.buffer; // A proxy already opened it.
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

export async function readPack<T>(url: string): Promise<{ meta: any; arrays: T }> {
  const b = await inflate(url), n = new DataView(b).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const arrays: Record<string, ArrayLike<number>> = {};
  for (const [k, [type, at, count]] of Object.entries<[keyof typeof TYPES, number, number]>(head.arrays)) arrays[k] = new TYPES[type](b, 4 + n + at, count);
  return { meta: head.meta, arrays: arrays as T };
}
