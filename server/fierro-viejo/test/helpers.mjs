// Shared by the tests: the recorded runs and the building grid the service uses.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readPack } from "../server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const fixture = (name) => JSON.parse(readFileSync(join(here, "fixtures", name), "utf8"));
const pack = readPack(join(here, "../data/edificios-v1.bin"));
export const grid = { ...pack.meta, bits: pack.arrays.bits };
