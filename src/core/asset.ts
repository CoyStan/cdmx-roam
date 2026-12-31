// The build embeds the manifest in hashed JS, so it never needs a cacheable bootstrap request.
declare const __ASSET_HASHES__: Record<string, string>;
const manifest = typeof __ASSET_HASHES__ === "undefined" ? {} : __ASSET_HASHES__;

export function asset(path: string, hashes: Record<string, string> = manifest, base = import.meta.env.BASE_URL) {
  if (path.startsWith("data:")) return path;
  const hash = hashes[path];
  if (!Object.hasOwn(hashes, path)) throw new Error("Unknown public asset: " + path);
  return base + path + "?v=" + hash;
}
