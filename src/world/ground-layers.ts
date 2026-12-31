import {
  DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace,
  type WebGLRenderer,
} from "three";
import { asset } from "../core/asset";

const depth = 8;

/** Keep compressed street atlases for a GPU reset. Only one stack needs a
 * staging buffer at a time. The uniforms keep their identities on restore. */
async function stack(path: string, size: number, srgb: boolean, renderer: WebGLRenderer) {
  const response = await fetch(asset(path));
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  const blob = await response.blob();
  const texture = new DataArrayTexture(null, size, size, depth);
  if (srgb) texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  async function upload(current: () => boolean) {
    const image = await createImageBitmap(blob);
    try {
      if (!current()) return;
      if (image.height !== depth * image.width) throw new Error("Invalid street atlas " + path);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const c = canvas.getContext("2d", { willReadFrequently: true })!;
      c.imageSmoothingQuality = "high";
      const bytes = size * size * 4, data = new Uint8Array(bytes * depth);
      for (let i = 0; i < depth; i++) {
        c.drawImage(image, 0, i * image.width, image.width, image.width, 0, 0, size, size);
        data.set(c.getImageData(0, 0, size, size).data, i * bytes);
      }
      canvas.width = 0;
      texture.image.data = data;
      texture.source.dataReady = true;
      texture.needsUpdate = true;
      // WebGL has copied the bytes before initTexture returns.
      renderer.initTexture(texture);
    } finally {
      texture.image.data = null;
      texture.source.dataReady = false;
      image.close();
    }
  }
  return { texture, upload };
}

export async function streetLayers(renderer: WebGLRenderer, mobile: boolean, high: boolean) {
  // The phone atlases have 256 px layers on every preset. Upscaling those
  // two stacks on High costs 60 MiB of staging data plus 80 MiB with GPU mipmaps.
  const size = mobile ? 256 : high ? 1024 : 512;
  const [albedo, detail] = await Promise.all([
    stack(mobile ? "ground/albedo_m256.webp" : "ground/albedo.webp", size, true, renderer),
    stack(mobile ? "ground/detail_m256.webp" : "ground/detail.webp", size, false, renderer),
  ]);
  async function restore(current: () => boolean) {
    await albedo.upload(current);
    if (current()) await detail.upload(current);
  }
  try {
    await restore(() => !renderer.getContext().isContextLost());
    return { albedo: albedo.texture, detail: detail.texture, restore };
  } catch (error) {
    albedo.texture.dispose();
    detail.texture.dispose();
    throw error;
  }
}
