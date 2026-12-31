// Isolate a tab's module state across the whole ledger, including
// dependencies like the Atajo records that live outside src/turno.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { transformSync } from "rolldown/utils";

const src = new URL("../src/", import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (!context.parentURL?.startsWith(src.href) || !specifier.startsWith(".")) return next(specifier, context);
    const file = new URL(specifier, context.parentURL);
    if (!file.pathname.endsWith(".ts")) file.pathname += ".ts";
    file.search = new URL(context.parentURL).search;
    return { url: file.href, shortCircuit: true };
  },
  load(url, context, next) {
    if (!url.startsWith(src.href)) return next(url, context);
    const file = new URL(url);
    const code = readFileSync(file, "utf8").replace("import.meta.env.BASE_URL", "'/'");
    return { format: "module", source: transformSync(file.pathname, code).code, shortCircuit: true };
  },
});

export function closeTabs() { hooks.deregister(); }
let serial = 0;
export function openTab(folder = "") {
  const suffix = ".ts?tab=" + ++serial;
  return name => import(new URL("turno/" + folder + name + suffix, src));
}
