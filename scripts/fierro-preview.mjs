// Serves the production build the way the site will serve it, on this machine only:
// dist under /cdmx-roam/ and the Fierro viejo score service behind /cdmx-roam-api/
// with the prefix stripped, which is what Caddy's handle_path does.
//
//   VITE_FIERRO_API=/cdmx-roam-api node node_modules/vite/bin/vite.js build
//   node scripts/fierro-preview.mjs [--port 5310] [--dist dist] [--data dir] [--down 60]
//
// The service is the real server.mjs in its own process, with the memory flags of its
// run note and only this page's origin allowed. --down n kills it n seconds after a run
// gets its starting signal, to see the game keep a local score.
import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdtempSync, statSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";

const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf("--" + k); return i < 0 ? d : a[i + 1]; };
const port = +opt("port", 5310), up = port + 1, dist = resolve(opt("dist", "dist")), down = +opt("down", 0);
const data = opt("data", "") || mkdtempSync(join(tmpdir(), "fierro-preview-"));
const SITE = "/cdmx-roam/", API = "/cdmx-roam-api";
if (!existsSync(join(dist, "index.html"))) { console.error("no build in " + dist); process.exit(1); }

const service = spawn(process.execPath, ["--max-old-space-size=32", "--max-semi-space-size=1", "server/fierro-viejo/server.mjs"], {
  env: { ...process.env, PORT: String(up), HOST: "127.0.0.1", FIERRO_SECRET: "solo-para-probar-en-esta-maquina", FIERRO_DATA: data, FIERRO_ORIGINS: `http://127.0.0.1:${port}`, FIERRO_TRUST_PROXY: "1" },
  stdio: ["ignore", "inherit", "inherit"],
});
let alive = true; service.on("exit", () => { alive = false; console.log("score service stopped"); });

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".txt": "text/plain; charset=utf-8" };
const seen = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === API || url.pathname.startsWith(API + "/")) {
    const path = url.pathname.slice(API.length) || "/";
    seen.push(req.method + " " + path); console.log(new Date().toISOString().slice(11, 19), req.method, path, req.headers.origin ? "origin " + req.headers.origin : "no origin");
    if (down && req.method === "POST" && path.endsWith("/go")) setTimeout(() => { console.log(`stopping the score service ${down} s into the run`); service.kill("SIGKILL"); }, down * 1000);
    const peer = req.socket.remoteAddress ?? "";
    const out = request({ host: "127.0.0.1", port: up, method: req.method, path: path + url.search, headers: { ...req.headers, "x-forwarded-for": peer, "x-forwarded-proto": "http", "x-forwarded-host": req.headers.host ?? "" } }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
    out.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); }); // A dead upstream: 502 and no body, as Caddy answers.
    req.pipe(out);
    return;
  }
  if (url.pathname === "/") { res.writeHead(302, { location: SITE }); return res.end(); }
  if (!url.pathname.startsWith(SITE) || !["GET", "HEAD"].includes(req.method)) { res.writeHead(404); return res.end(); }
  let file = normalize(join(dist, decodeURIComponent(url.pathname.slice(SITE.length))));
  if (!file.startsWith(dist)) { res.writeHead(403); return res.end(); }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "content-length": statSync(file).size, "cache-control": "no-store" });
  if (req.method === "HEAD") return res.end();
  createReadStream(file).pipe(res);
});
server.listen(port, "127.0.0.1", () => console.log(`preview on http://127.0.0.1:${port}${SITE}  service on ${up} (${alive ? "up" : "down"}), data in ${data}`));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { console.log("calls seen:", seen.join(", ")); service.kill(); server.close(); setTimeout(() => process.exit(0), 300); });
