// Losslessly repack the original masonry and the new relief in one mesh.
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression } from "@gltf-transform/extensions";
import { compactPrimitive } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { readFileSync } from "node:fs";

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
  "meshopt.encoder": MeshoptEncoder,
});
const lod = process.argv.includes("--lod");
const file = "public/landmarks/castillo_chapultepec" + (lod ? ".lod1" : "") + ".glb";
const doc = await io.readBinary(readFileSync(file.replace("public/", "art/base/")));
const mesh = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const idx = mesh.getIndices(),
  pos = mesh.getAttribute("POSITION"),
  original = idx.getArray();
const vertices = Array.from({ length: pos.getCount() }, (_, i) => pos.getElement(i, []));
if (process.argv.includes("--read")) {
  console.log(
    JSON.stringify(
      Array.from({ length: original.length / 3 }, (_, i) =>
        Array.from(original.subarray(i * 3, i * 3 + 3), (k) => vertices[k]),
      ),
    ),
  );
} else {
  const { keep, points, normals, colors, panels, faces } = JSON.parse(readFileSync(0));
  const indices = keep.flatMap((i) => Array.from(original.subarray(i * 3, i * 3 + 3)));
  for (const v of faces.flat()) indices.push(vertices.length + v);
  idx.setArray(new Uint32Array(indices));
  for (const [name, data] of Object.entries({
    POSITION: points.flat(),
    NORMAL: normals.flat(),
    COLOR_0: colors.flatMap((c) => [...c, 255]),
    _PANEL: panels,
  })) {
    const a = mesh.getAttribute(name),
      old = a.getArray(),
      out = new old.constructor(old.length + data.length);
    out.set(old);
    out.set(data, old.length);
    a.setArray(out);
  }
  compactPrimitive(mesh);
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  await io.write(file, doc);
}
