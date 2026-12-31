// Offline source directories. Keep Vite's /@fs URLs and the older packers
// that append file names happy, including on machines with spaces in a path.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const project = fileURLToPath(new URL("../", import.meta.url)).replaceAll("\\", "/");
export function sourceDir(variable, relative) {
  const path = resolve(process.env[variable] || project + relative);
  return path.replaceAll("\\", "/") + "/";
}
