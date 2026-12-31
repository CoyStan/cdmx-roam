// Inspect or move one object without regenerating the streets around it.
// Offsets are in metres. Preserve the original header and every other array.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const { chunk_m: side } = JSON.parse(readFileSync(join(root, "scripts/region.json")));
const labels = {
  0: "jacaranda", 1: "laurel", 2: "ahuehuete", 3: "fresno", 4: "palma",
  20: "lámpara", 21: "semáforo", 22: "banca", 23: "tacos", 24: "tamales",
  25: "maceta", 26: "lámpara Reforma",
};
const usage = "node scripts/street.mjs list CX CZ   |   move CX CZ INDEX EAST_M SOUTH_M";

export function street(compressed) {
  const bytes = gunzipSync(compressed, { maxOutputLength: 16 * 1024 ** 2 });
  const start = 4 + bytes.readUInt32LE(0);
  const { meta: { cx, cz }, arrays: { pk, pp } } = JSON.parse(bytes.toString("utf8", 4, start));
  const count = pk[2];
  if (pk[0] !== "uint8" || pp[0] !== "int16" || pp[2] !== count * 2 ||
      ![cx, cz, start, count, pk[1], pp[1]].every(Number.isSafeInteger) ||
      Math.min(count, pk[1], pp[1]) < 0 || start + pk[1] + count > start + pp[1] ||
      start + pp[1] + 4 * count > bytes.length) throw Error("Invalid street data");

  const centerX = (cx + 0.5) * side, centerZ = (cz + 0.5) * side;
  const at = start + pp[1];
  function object(index) {
    if (!Number.isInteger(index) || index < 0 || index >= count) throw RangeError("Invalid object index");
    const kind = bytes[start + pk[1] + index];
    return {
      index, kind, label: labels[kind] ?? "otro",
      x: centerX + bytes.readInt16LE(at + 4 * index) / 50,
      z: centerZ + bytes.readInt16LE(at + 4 * index + 2) / 50,
    };
  }
  function move(index, east, south) {
    object(index);
    const offset = at + 4 * index;
    const next = [east, south].map((distance, i) => {
      const value = bytes.readInt16LE(offset + i * 2) + Math.round(50 * distance);
      if (!Number.isFinite(value) || value < -side * 25 || value >= side * 25)
        throw RangeError("Keep the object within its 512 m tile");
      return value;
    });
    const copy = Buffer.from(bytes);
    copy.writeInt16LE(next[0], offset);
    copy.writeInt16LE(next[1], offset + 2);
    return gzipSync(copy, { level: 9 });
  }
  return { cx, cz, count, object, move };
}

function main([command, x, z, ...args]) {
  const cx = Number(x), cz = Number(z);
  if (![cx, cz].every(Number.isSafeInteger) ||
      !(command === "list" && args.length === 0 || command === "move" && args.length === 3))
    throw Error(usage);
  const name = "c_" + cx + "_" + cz + ".bin";
  const tile = street(readFileSync(join(root, "public/world", name)));
  if (tile.cx !== cx || tile.cz !== cz) throw Error("Tile name and coordinates disagree");
  if (command === "list") {
    console.log("index\tkind\tlabel\tx (east)\tz (south)");
    for (let i = 0; i < tile.count; i++) {
      const p = tile.object(i);
      console.log([i, p.kind, p.label, p.x.toFixed(2), p.z.toFixed(2)].join("\t"));
    }
    return;
  }
  const [index, east, south] = args.map(Number);
  const output = tile.move(index, east, south);
  const dir = join(root, ".cache/street");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), output);
  console.log(tile.object(index), "→", street(output).object(index));
  console.log("Wrote .cache/street/" + name);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main(process.argv.slice(2));
