// Regression test for mobile-only memory reductions (desktop stays byte-identical).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { createServer } from "vite";

const ROOT = path.resolve(import.meta.dirname, "..");

// 1. Verify every mobile asset exists with expected reduced dimensions.
const expected = [
  ["flora/far_color_half.webp", 960, 1200],
  ["flora/far_normal_half.webp", 960, 1200],
  ["flora/leaves_half.webp", 256, 1280],
  ["people/crowd_half.webp", 1024, 1024],
  ["people/crowd_m_half.webp", 512, 512],
  ["people/chavo_m_half.webp", 512, 256],
  ["people/chavo_n_half.webp", 1024, 512],
  ["people/estudiante_m_half.webp", 512, 256],
  ["people/estudiante_n_half.webp", 1024, 512],
  ["vehicles/color_m1024.webp", 1024, 874],
  ["vehicles/normal_half.webp", 768, 656],
  ["vehicles/orm_half.webp", 768, 656],
  ["ground/albedo_m256.webp", 256, 2048],
  ["ground/detail_m256.webp", 256, 2048],
  ["sky/clouds_m.webp", 1024, 1024],
  ["facades/signs_1024.webp", 1024, 1024],
];
for (const [rel, w, h] of expected) {
  const full = path.join(ROOT, "public", rel);
  assert.ok(fs.existsSync(full), `missing ${rel}`);
  const meta = await sharp(full).metadata();
  assert.equal(meta.width, w, `${rel} width`);
  assert.equal(meta.height, h, `${rel} height`);
}

// 2. Verify pickQuality shadowSize on desktop vs mobile & plates/finishShader parity.
const vite = await createServer({
  root: ROOT,
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
  logLevel: "error",
});
try {
  let coarse = false, sw = 1920, sh = 1080;
  globalThis.location = { search: "?q=medium", href: "http://127.0.0.1/?q=medium" };
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  globalThis.matchMedia = () => ({ matches: coarse });
  globalThis.devicePixelRatio = 2;
  Object.defineProperty(globalThis, "screen", { configurable: true, get: () => ({ width: sw, height: sh }) });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { hardwareConcurrency: 8, deviceMemory: 8 } });

  const { pickQuality } = await vite.ssrLoadModule("/src/core/config.ts");
  const desktopMed = pickQuality();
  assert.equal(desktopMed.mobile, false);
  assert.equal(desktopMed.shadowSize, 1536, "desktop medium keeps 1536 shadow map");

  coarse = true; sw = 390; sh = 844;
  const mobileMed = pickQuality();
  assert.equal(mobileMed.mobile, true);
  assert.equal(mobileMed.shadowSize, 1024, "mobile medium uses 1024 shadow map");
  assert.equal(mobileMed.post, false, "mobile medium disables offscreen post-processing FBOs");
  assert.ok(mobileMed.pixelRatio <= 1.15, "mobile medium caps pixelRatio <= 1.15");

  // iOS Safari omits navigator.deviceMemory; default mobile selection must stay in low tier.
  globalThis.location = { search: "", href: "http://127.0.0.1/" };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { hardwareConcurrency: 6, deviceMemory: undefined } });
  const { pickQuality: pickIos } = await vite.ssrLoadModule("/src/core/config.ts?ios");
  const iosDefault = pickIos();
  assert.equal(iosDefault.mobile, true);
  assert.equal(iosDefault.tier, "low", "iOS Safari (deviceMemory undefined) defaults to low tier");
  assert.equal(iosDefault.post, false, "iOS Safari defaults to post: false");
  assert.ok(iosDefault.pixelRatio <= 1, "iOS Safari caps pixelRatio <= 1");
  assert.ok(iosDefault.chunkRadius <= 650, "iOS Safari tightens chunkRadius");
  assert.ok((iosDefault.maxChunks ?? 0) > 0 && (iosDefault.maxLandmarks ?? 0) > 0, "mobile sets resident caps");

  // Desktop high tier remains untouched.
  coarse = false; sw = 1920; sh = 1080;
  const desktopHigh = pickIos();
  assert.equal(desktopHigh.mobile, false);
  assert.equal(desktopHigh.tier, "high");
  assert.equal(desktopHigh.post, true);
  assert.equal(desktopHigh.ao, true);
  assert.equal(desktopHigh.shadowSize, 2048);
  assert.equal(desktopHigh.chunkRadius, 2100);
  assert.equal(desktopHigh.maxChunks, undefined);
  assert.equal(desktopHigh.maxLandmarks, undefined);

  // Canvas stub for plates()
  const created = [];
  globalThis.document = {
    createElement(tag) {
      if (tag !== "canvas") return {};
      const c = {
        width: 0, height: 0,
        getContext() {
          return {
            textAlign: "", fillStyle: "", font: "",
            fillRect() {}, fillText() {},
          };
        },
      };
      created.push(c);
      return c;
    },
  };
  const { plates, FINISH, finishShader } = await vite.ssrLoadModule("/src/v2/vehicles/cdmx_traffic_variants.ts");
  assert.equal(finishShader(false), FINISH, "desktop plate shader must be byte-identical");
  assert.notEqual(finishShader(true), FINISH, "mobile plate shader uses 8x8 grid");
  const deskPlates = plates(false);
  const mobPlates = plates(true);
  assert.equal(deskPlates.image.width, 2048);
  assert.equal(deskPlates.image.height, 1024);
  assert.equal(mobPlates.image.width, 1024);
  assert.equal(mobPlates.image.height, 512);
} finally {
  await vite.close();
}
console.log("PASS test-mobile-memory");
