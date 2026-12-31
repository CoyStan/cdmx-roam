// Packs the Fierro viejo score service as one folder that runs by itself:
//   node scripts/pack-fierro-server.mjs [out.tar.gz]
// The rules are copied next to the server, so the archive does not need the game's sources.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const out = resolve(process.argv[2] ?? "fierro-viejo-server.tar.gz");
const from = "server/fierro-viejo", shared = "src/v2/fierro/shared";
const work = mkdtempSync(join(tmpdir(), "fierro-pack-")), dir = join(work, "fierro-viejo-server");
mkdirSync(join(dir, "shared"), { recursive: true }); mkdirSync(join(dir, "data"));
for (const f of ["server.mjs", "names.mjs", "README.md"]) cpSync(join(from, f), join(dir, f));
for (const f of readdirSync(shared).filter((f) => f.endsWith(".mjs"))) cpSync(join(shared, f), join(dir, "shared", f));
writeFileSync(join(dir, "shared.mjs"), `// The rules the game plays by, copied from the game at pack time.\nexport * from "./shared/rules.mjs";\nexport * from "./shared/route.mjs";\nexport * from "./shared/validate.mjs";\n`);
cpSync(join(from, "data/edificios-v1.bin"), join(dir, "data/edificios-v1.bin"));
cpSync("public/fierro-viejo/puntos-v1.bin", join(dir, "data/puntos-v1.bin"));
cpSync(join(from, "test"), join(dir, "test"), { recursive: true });
writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "fierro-viejo-server", private: true, type: "module", engines: { node: ">=22" }, scripts: { start: "node --max-old-space-size=32 --max-semi-space-size=1 server.mjs", test: "node --test test/*.test.mjs" } }, null, 2) + "\n");
// The packed copy must pass its own tests before it is worth an archive.
execFileSync(process.execPath, ["--test", ...readdirSync(join(dir, "test")).filter((f) => f.endsWith(".test.mjs")).map((f) => "test/" + f)], { cwd: dir, stdio: ["ignore", "ignore", "inherit"] });
execFileSync("tar", ["--sort=name", "--owner=0", "--group=0", "--numeric-owner", "--mtime=2026-12-26 00:00Z", "-czf", out, "-C", work, "fierro-viejo-server"]);
rmSync(work, { recursive: true, force: true });
console.log("packed", out);
