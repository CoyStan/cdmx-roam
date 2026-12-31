import { parseSync } from "vite";

// Check request sites before tree shaking, including lazy loaders and computed paths.
function checkSource(code, id) {
  const name = n => n?.name ?? n?.property?.name ?? n?.property?.value;
  function check(arg, node) {
    if (arg?.type === "CallExpression" && arg.callee.name === "asset") return;
    if (arg?.type === "CallExpression" && arg.callee.name === "scoreApi") return; // The Fierro Viejo score service: another host, not a public file.
    if (code.slice(arg?.start, arg?.end).match(/^["'`]data:/)) return;
    throw new Error(`Use asset() in ${id}: ${code.slice(node.start, node.end)}`);
  }
  function visit(n) {
    if (!n || typeof n !== "object") return;
    if (n.type === "CallExpression" || n.type === "NewExpression") {
      const fn = name(n.callee);
      if (["fetch", "loadAsync", "setPath", "Worker", "SharedWorker", "Audio", "Request", "importScripts", "XMLHttpRequest"].includes(fn) && n.callee.object?.type !== "ThisExpression") check(n.arguments[0], n);
      if (fn === "load" && n.callee.object && n.arguments.length && code.slice(n.callee.start, n.callee.end) !== "world.load") check(n.arguments[0], n);
      if (fn === "setAttribute" && /^(src|srcset|poster)$/.test(n.arguments[0]?.value)) check(n.arguments[1], n);
    }
    if (n.type === "AssignmentExpression" && ["src", "srcset", "poster"].includes(name(n.left))) check(n.right, n);
    for (const child of Object.values(n)) visit(child);
  }
  visit(parseSync(id, code).program);
}

export function checkAssets(base, hashes) {
  return {
    name: "check-public-assets", apply: "build", enforce: "pre",
    transform(code, id) {
      if (id.includes("/src/") && !id.includes("/node_modules/") && /\.[jt]sx?$/.test(id) &&
          /fetch|load|setPath|Worker|Audio|Request|importScripts|setAttribute|src|poster/.test(code)) checkSource(code, id);
    },
    writeBundle(_, bundle) {
      for (const [file, entry] of Object.entries(bundle)) {
        if (!/\.(css|html)$/.test(file)) continue;
        const urls = /(?:url\(\s*|(?:src|href)=|(?:og:image|twitter:image)" content=)["']?([^"'\s)]+)/gi;
        for (const [, url] of String(entry.source).matchAll(urls)) {
          if (/^(data:|#)/.test(url)) continue;
          const path = url.replace(/^https?:\/\/[^/]+/, "").slice(base.length);
          if (url.startsWith(base) && path.startsWith("assets/") && bundle[path]) continue;
          const [key, query] = path.split("?");
          if (!hashes[key] || query !== "v=" + hashes[key]) throw new Error(`Unversioned asset in ${file}: ${url}`);
        }
      }
    },
  };
}
