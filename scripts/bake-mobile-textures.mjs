// Generate mobile-only half-resolution WebP variants without modifying any existing public/ asset.
// Tiled atlases are resized per tile to prevent cross-tile seam bleeding.
import sharp from "sharp";
import { statSync } from "node:fs";
import path from "node:path";

const PUB = path.resolve("public");

async function resizeWhole(srcRel, dstRel, width, height, opts = {}) {
  const src = path.join(PUB, srcRel), dst = path.join(PUB, dstRel);
  await sharp(src)
    .resize(width, height, { kernel: sharp.kernel.lanczos3, fastShrinkOnLoad: false })
    .webp({ quality: opts.quality ?? 88, alphaQuality: 95, effort: 5 })
    .toFile(dst);
  const sKB = (statSync(src).size / 1024).toFixed(0);
  const dKB = (statSync(dst).size / 1024).toFixed(0);
  console.log(`  ${dstRel.padEnd(32)} ${String(width).padStart(4)}x${String(height).padEnd(4)}  ${sKB} KB -> ${dKB} KB`);
}

async function resizeTiled(srcRel, dstRel, cols, rows, outTileW, outTileH, opts = {}) {
  const src = path.join(PUB, srcRel), dst = path.join(PUB, dstRel);
  const meta = await sharp(src).metadata();
  const inTileW = Math.round(meta.width / cols);
  const inTileH = Math.round(meta.height / rows);
  const overlays = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const buf = await sharp(src)
        .extract({ left: c * inTileW, top: r * inTileH, width: inTileW, height: inTileH })
        .resize(outTileW, outTileH, { kernel: sharp.kernel.lanczos3, fastShrinkOnLoad: false })
        .toBuffer();
      overlays.push({ input: buf, left: c * outTileW, top: r * outTileH });
    }
  }
  const outW = cols * outTileW, outH = rows * outTileH;
  await sharp({ create: { width: outW, height: outH, channels: meta.hasAlpha ? 4 : 3, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(overlays)
    .webp({ quality: opts.quality ?? 88, alphaQuality: 95, effort: 5 })
    .toFile(dst);
  const sKB = (statSync(src).size / 1024).toFixed(0);
  const dKB = (statSync(dst).size / 1024).toFixed(0);
  console.log(`  ${dstRel.padEnd(32)} ${String(outW).padStart(4)}x${String(outH).padEnd(4)}  ${sKB} KB -> ${dKB} KB (${cols}x${rows} tiles)`);
}

console.log("Generating mobile-only texture variants...");
await resizeTiled("flora/far_color.webp", "flora/far_color_half.webp", 12, 15, 80, 80, { quality: 88 });
await resizeTiled("flora/far_normal.webp", "flora/far_normal_half.webp", 12, 15, 80, 80, { quality: 92 });
await resizeTiled("flora/leaves.webp", "flora/leaves_half.webp", 1, 5, 256, 256, { quality: 90 });

await resizeWhole("people/crowd.webp", "people/crowd_half.webp", 1024, 1024, { quality: 88 });
await resizeWhole("people/crowd_m.webp", "people/crowd_m_half.webp", 512, 512, { quality: 92 });
await resizeWhole("people/chavo_m.webp", "people/chavo_m_half.webp", 512, 256, { quality: 92 });
await resizeWhole("people/chavo_n.webp", "people/chavo_n_half.webp", 1024, 512, { quality: 92 });
await resizeWhole("people/estudiante_m.webp", "people/estudiante_m_half.webp", 512, 256, { quality: 92 });
await resizeWhole("people/estudiante_n.webp", "people/estudiante_n_half.webp", 1024, 512, { quality: 92 });

await resizeWhole("vehicles/color.webp", "vehicles/color_m1024.webp", 1024, 874, { quality: 92 });
await resizeWhole("vehicles/normal.webp", "vehicles/normal_half.webp", 768, 656, { quality: 92 });
await resizeWhole("vehicles/orm.webp", "vehicles/orm_half.webp", 768, 656, { quality: 92 });

await resizeTiled("ground/albedo.webp", "ground/albedo_m256.webp", 1, 8, 256, 256, { quality: 90 });
await resizeTiled("ground/detail.webp", "ground/detail_m256.webp", 1, 8, 256, 256, { quality: 92 });

await resizeTiled("sky/clouds_s.webp", "sky/clouds_m.webp", 1, 4, 1024, 256, { quality: 88 });
await resizeWhole("facades/signs.webp", "facades/signs_1024.webp", 1024, 1024, { quality: 90 });
console.log("Done.");
