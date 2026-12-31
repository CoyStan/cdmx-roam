// Rebuild the compact collision contours read by src/v2/loadV2Packs.ts.
// Stage one edited landmark without replacing the other reviewed footprints.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { project } from "./source-paths.mjs";

const { values: { only, check } } = parseArgs({ options: {
  only: { type: "string" }, check: { type: "boolean" },
} });
const directory = project + ".cache/registry/";
const { landmarks } = JSON.parse(gunzipSync(readFileSync(project + "map/landmarks/landmark_manifest.json.gz")));
const sites = landmarks.filter(site => site.kind !== "legacy");
if (only !== undefined) {
  assert(!check, "Use --check for the shipped map or --only ID for a local preview");
  const index = sites.findIndex(site => site.id === only);
  assert(index >= 0, "Unknown V2 landmark ID: " + only);
  const file = directory + "landmark_manifest.json";
  assert(existsSync(file), "Run node scripts/build_landmark_manifest.mjs first");
  const audit = JSON.parse(readFileSync(file, "utf8"));
  const edited = audit.landmarks.find(site => site.id === only);
  assert(edited && edited.kind === sites[index].kind, "Missing or incompatible audit entry for " + only);
  sites[index] = edited;
}

function encode({ coordinates }) {
  // Deltas are in world millimetres. Each ring starts at (0,0) and closes implicitly.
  return coordinates.map(polygon => polygon.map(ring => {
    assert(ring.length >= 4, "Incomplete landmark ring");
    assert.deepEqual(ring[0], ring.at(-1), "Open landmark ring");
    let x = 0, z = 0;
    const deltas = [];
    for (const [u, v] of ring.slice(0, -1)) {
      const nextX = Math.round(u * 1000), nextZ = Math.round(v * 1000);
      assert(Number.isSafeInteger(nextX) && Number.isSafeInteger(nextZ), "Invalid landmark coordinate");
      deltas.push(nextX - x, nextZ - z);
      x = nextX; z = nextZ;
    }
    return deltas;
  }));
}

const rows = sites.map(site => {
  const row = [site.id, encode(site.wall_footprint)];
  if (site.kind === "v2_new") row.push(encode(site.exclusion_footprint));
  return row;
});
if (check) {
  const shipped = JSON.parse(gunzipSync(readFileSync(project + "public/landmarks/v2-walls.bin")));
  assert.equal(shipped.length, rows.length, "Collision contour count differs from map/landmarks");
  for (const [i, row] of rows.entries()) {
    assert(JSON.stringify(row) === JSON.stringify(shipped[i]), "Check collision contours for " + row[0] + " in map/README.md");
  }
  console.log("Verified collision contours for", rows.length, "landmarks");
} else {
  mkdirSync(directory, { recursive: true });
  writeFileSync(directory + "v2-walls.bin", gzipSync(JSON.stringify(rows), { level: 9 }));
  console.log("Wrote .cache/registry/v2-walls.bin from", only ? "the map plus " + only : "the reviewed map");
}
