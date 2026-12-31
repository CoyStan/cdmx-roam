// Update only the triangle count of a near model after a detail pass.
// Its bounding box, height field and low-detail proxy stay as baked.
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

export function updateLandmarkCount(file, triangles) {
  if (!Number.isSafeInteger(triangles) || triangles < 1) throw Error("Invalid triangle count");
  const catalogue = new URL("../public/landmarks/landmarks.json", import.meta.url);
  const data = JSON.parse(readFileSync(catalogue, "utf8"));
  const id = basename(file, ".glb");
  const hero = data.heroes.find(h => h.id === id);
  if (!hero) throw Error("Unknown landmark: " + id);
  if (hero.tris === triangles) return;
  hero.tris = triangles;
  writeFileSync(catalogue, JSON.stringify(data));
}
