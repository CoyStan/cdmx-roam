// Check the *published* build, including packs used after the first frame.
// node scripts/test-v32-42-startup.mjs --dist dist [--previous path/to/old/dist]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  dist: { type: "string", default: "dist" }, previous: { type: "string" },
} });
const cache = new Map(), previousPaths = new Set();

function checkBuild(dir) {
  const html = readFileSync(resolve(dir, "index.html"), "utf8");
  const [, base, entry] = html.match(/<script[^>]+src="([^"]*\/)assets\/([^"/]+\.js)"/) ?? [];
  assert(entry, "No entry script in " + dir);
  const source = readFileSync(resolve(dir, "assets", entry), "utf8");
  const tile = source.match(/\/(tile\.worker-[\w-]+\.js)/)?.[1];
  assert(tile, "No tile worker reference in " + entry);

  // Vite inlines the hashes in both bundles. Read the deployed values so that
  // a stale worker or a partially updated public directory fails this check.
  function hashes(js) {
    return Object.fromEntries([...js.matchAll(/["'\x60]([^"'\x60\n]+)["'\x60]\s*:\s*["'\x60]([0-9a-f]{16})["'\x60]/g)]
      .map(([, key, digest]) => [key, digest]));
  }
  const main = hashes(source);
  const worker = hashes(readFileSync(resolve(dir, "assets", tile), "utf8"));
  const changed = [], paths = new Set();
  let reused = 0, workerPacks = 0;
  for (const file of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const path = resolve(file.parentPath, file.name);
    const key = relative(dir, path).replaceAll("\\", "/");
    if (key === "index.html" || key.startsWith("assets/")) continue;
    const digest = createHash("sha256").update(readFileSync(path)).digest("hex");
    const url = base + key + "?v=" + main[key];
    const expected = base + key + "?v=" + digest.slice(0, 16);
    assert.equal(url, expected, "Stale main bundle URL for " + key);
    if (/^world\/(?:graph|c_-?\d+_-?\d+)\.bin$/.test(key)) {
      assert.equal(worker[key], digest.slice(0, 16), "Stale worker URL for " + key);
      workerPacks++;
    }
    // Immutable objects never revalidate. The index is refreshed each release.
    if (cache.has(url)) reused++;
    else {
      cache.set(url, digest);
      if (previousPaths.has(key)) changed.push(key);
    }
    assert.equal(cache.get(url), digest, "Stale cached response for " + key);
    paths.add(key);
  }
  assert(paths.has("world/graph.bin") && workerPacks > 1, "Missing graph or streamed tiles");
  for (const key of Object.keys(main)) {
    assert(paths.has(key), "Missing public file " + key);
    previousPaths.add(key);
  }
  console.log(JSON.stringify({ entry, tile, count: paths.size, workerPacks, reused, changed }));
}

if (values.previous) checkBuild(resolve(values.previous));
checkBuild(resolve(values.dist));
