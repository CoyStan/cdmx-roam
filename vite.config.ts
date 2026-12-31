import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { asset } from "./src/core/asset.ts";
import { checkAssets } from "./scripts/check-assets.mjs";

const base = process.env.VITE_BASE || "/cdmx-roam/";
const hashes: Record<string, string> = {};
for (const entry of readdirSync("public", { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = entry.parentPath + "/" + entry.name;
  hashes[file.slice("public/".length)] = createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 16);
}

// Tile workers only request chunks and the graph. Avoid serialising the
// landmark, audio and texture manifest again into every worker.
const worldHashes = Object.fromEntries(Object.entries(hashes).filter(([file]) => file.startsWith("world/")));

export default defineConfig({
  worker: { plugins: () => [{
    name: "tile-manifest", enforce: "pre",
    transform(code, id) {
      if (id.endsWith("/src/core/asset.ts"))
        return code.replace(/const manifest = [^;]+;/, "const manifest = " + JSON.stringify(worldHashes) + ";");
    },
  }] },
  base,
  define: { __ASSET_HASHES__: JSON.stringify(hashes) },
  experimental: {
    renderBuiltUrl(file, { type }) {
      if (type === "public") return asset(file, hashes, base);
    },
  },
  plugins: [{
    name: "social-card",
    transformIndexHtml(html) {
      return html.replaceAll("/og-card.jpg", asset("og-card.jpg", hashes, "/"));
    },
  }, checkAssets(base, hashes)],
  build: { target: "es2022", chunkSizeWarningLimit: 1400 },
  server: { watch: { ignored: ["**/.cache/**", "**/public/**", "**/qa/**"] } },
});
