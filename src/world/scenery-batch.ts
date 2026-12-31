import { BatchedMesh, BufferGeometry, Frustum, Matrix4, Sphere, type Camera } from "three";

// One bit per instance. Taking the lowest set bit visits IDs in draw order.
function firstBit(bits: number) { return 31 - Math.clz32(bits & -bits); }

class CullPass {
  readonly clip = new Matrix4();
  readonly tested: Int32Array;
  readonly visible: Int32Array;
  coordinateSystem?: Camera["coordinateSystem"];
  reversedDepth?: boolean;

  constructor(words: number) {
    this.tested = new Int32Array(words);
    this.visible = new Int32Array(words);
  }
}

/**
 * Unsorted scenery with immutable model geometries. Three normally fetches
 * every instance matrix and transforms its bounding sphere in both passes.
 * Placements stay put for many frames, so cache spheres in batch space in a
 * flat Float32Array until a model or transform changes. Three still owns the
 * draw list and uploads.
 */
export class SceneryBatch extends BatchedMesh {
  override sortObjects = false;
  override perObjectFrustumCulled = false;
  private readonly view = new Frustum();
  private readonly scratch = new Matrix4();
  private readonly tempSphere = new Sphere();
  private readonly spheres = new Float32Array(this.maxInstanceCount * 4);
  private readonly enabled = new Int32Array(Math.ceil(this.maxInstanceCount / 32));
  private readonly dirty = new Int32Array(this.enabled.length);
  private readonly drawn = new Int32Array(this.enabled.length);
  private readonly main = new CullPass(this.enabled.length);
  private readonly shadow = new CullPass(this.enabled.length);
  private geoSpheres = new Float32Array(64 * 4);
  private geoCached = new Uint8Array(64);
  private words = 0;
  private hasDirty = false;

  override setGeometryAt(geometryId: number, geometry: BufferGeometry) {
    if (geometryId < this.geoCached.length) this.geoCached[geometryId] = 0;
    return super.setGeometryAt(geometryId, geometry);
  }
  override addInstance(model: number) {
    const id = super.addInstance(model);
    const word = id >>> 5, bit = 1 << id;
    if (word >= this.words) this.words = word + 1;
    this.enabled[word] |= bit;
    this.drawn[word] |= bit;
    this.dirty[word] |= bit;
    this.hasDirty = true;
    return id;
  }
  override deleteInstance(id: number) {
    const word = id >>> 5, bit = 1 << id;
    this.enabled[word] &= ~bit;
    this.drawn[word] &= ~bit;
    return super.deleteInstance(id);
  }
  override setMatrixAt(id: number, matrix: Matrix4) {
    this.dirty[id >>> 5] |= 1 << id;
    this.hasDirty = true;
    return super.setMatrixAt(id, matrix);
  }
  override setGeometryIdAt(id: number, model: number) {
    this.dirty[id >>> 5] |= 1 << id;
    this.hasDirty = true;
    return super.setGeometryIdAt(id, model);
  }
  override setVisibleAt(id: number, visible: boolean) {
    const word = id >>> 5, bit = 1 << id;
    if (visible) {
      this.enabled[word] |= bit;
      if (this.dirty[word] & bit) this.hasDirty = true;
    } else {
      this.enabled[word] &= ~bit;
      if (this.drawn[word] & bit) {
        this.drawn[word] &= ~bit;
        super.setVisibleAt(id, false);
      }
    }
    return this;
  }
  override getVisibleAt(id: number) { return !!(this.enabled[id >>> 5] & (1 << id)); }

  private ensureGeoSphere(gid: number) {
    if (gid >= this.geoCached.length) {
      const cap = Math.max(gid + 1, this.geoCached.length * 2);
      const ns = new Float32Array(cap * 4); ns.set(this.geoSpheres); this.geoSpheres = ns;
      const nc = new Uint8Array(cap); nc.set(this.geoCached); this.geoCached = nc;
    }
    if (!this.geoCached[gid]) {
      this.getBoundingSphereAt(gid, this.tempSphere);
      const g4 = gid * 4;
      this.geoSpheres[g4] = this.tempSphere.center.x;
      this.geoSpheres[g4 + 1] = this.tempSphere.center.y;
      this.geoSpheres[g4 + 2] = this.tempSphere.center.z;
      this.geoSpheres[g4 + 3] = this.tempSphere.radius;
      this.geoCached[gid] = 1;
    }
  }

  private updateBounds() {
    const { scratch: matrix, spheres, dirty, enabled } = this;
    const me = matrix.elements;
    for (let word = 0; word < this.words; word++) {
      const changed = dirty[word] & enabled[word];
      if (!changed) continue;
      // Hidden edits stay pending. Refreshing a sphere invalidates both views,
      // even if only one will render this frame.
      this.main.tested[word] &= ~changed;
      this.shadow.tested[word] &= ~changed;
      for (let bits = changed; bits; bits &= bits - 1) {
        const id = word * 32 + firstBit(bits);
        this.getMatrixAt(id, matrix);
        const gid = this.getGeometryIdAt(id);
        this.ensureGeoSphere(gid);
        const g4 = gid * 4, o = id * 4;
        const gx = this.geoSpheres[g4], gy = this.geoSpheres[g4 + 1], gz = this.geoSpheres[g4 + 2], gr = this.geoSpheres[g4 + 3];
        const e0 = me[0], e1 = me[1], e2 = me[2];
        const e4 = me[4], e5 = me[5], e6 = me[6];
        const e8 = me[8], e9 = me[9], e10 = me[10];
        spheres[o] = e0 * gx + e4 * gy + e8 * gz + me[12];
        spheres[o + 1] = e1 * gx + e5 * gy + e9 * gz + me[13];
        spheres[o + 2] = e2 * gx + e6 * gy + e10 * gz + me[14];
        const sx = e0 * e0 + e1 * e1 + e2 * e2;
        const sy = e4 * e4 + e5 * e5 + e6 * e6;
        const sz = e8 * e8 + e9 * e9 + e10 * e10;
        const maxS = sx > sy ? (sx > sz ? sx : sz) : (sy > sz ? sy : sz);
        spheres[o + 3] = gr * Math.sqrt(maxS);
      }
      dirty[word] &= ~changed;
    }
    this.hasDirty = false;
  }

  private cull(camera: Camera, pass: CullPass) {
    if (this.hasDirty) this.updateBounds();
    const { view, scratch: matrix, spheres, enabled, drawn } = this;
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld);
    const { coordinateSystem, reversedDepth } = camera;
    if (coordinateSystem !== pass.coordinateSystem || reversedDepth !== pass.reversedDepth || !matrix.equals(pass.clip)) {
      pass.clip.copy(matrix);
      pass.coordinateSystem = coordinateSystem;
      pass.reversedDepth = reversedDepth;
      pass.tested.fill(0, 0, this.words);
    }
    view.setFromProjectionMatrix(matrix, coordinateSystem, reversedDepth);

    const planes = view.planes;
    const pl0 = planes[0], n0 = pl0.normal, p0x = n0.x, p0y = n0.y, p0z = n0.z, p0w = pl0.constant;
    const pl1 = planes[1], n1 = pl1.normal, p1x = n1.x, p1y = n1.y, p1z = n1.z, p1w = pl1.constant;
    const pl2 = planes[2], n2 = pl2.normal, p2x = n2.x, p2y = n2.y, p2z = n2.z, p2w = pl2.constant;
    const pl3 = planes[3], n3 = pl3.normal, p3x = n3.x, p3y = n3.y, p3z = n3.z, p3w = pl3.constant;
    const pl4 = planes[4], n4 = pl4.normal, p4x = n4.x, p4y = n4.y, p4z = n4.z, p4w = pl4.constant;
    const pl5 = planes[5], n5 = pl5.normal, p5x = n5.x, p5y = n5.y, p5z = n5.z, p5w = pl5.constant;
    for (let word = 0; word < this.words; word++) {
      const active = enabled[word];
      if (!active) continue;
      const pending = active & ~pass.tested[word];
      let visible = pass.visible[word] & active & ~pending;
      for (let bits = pending; bits; bits &= bits - 1) {
        const bit = firstBit(bits), o = (word * 32 + bit) * 4;
        const cx = spheres[o], cy = spheres[o + 1], cz = spheres[o + 2], negR = -spheres[o + 3];
        if (p0x * cx + p0y * cy + p0z * cz + p0w >= negR &&
            p1x * cx + p1y * cy + p1z * cz + p1w >= negR &&
            p2x * cx + p2y * cy + p2z * cz + p2w >= negR &&
            p3x * cx + p3y * cy + p3z * cz + p3w >= negR &&
            p4x * cx + p4y * cy + p4z * cz + p4w >= negR &&
            p5x * cx + p5y * cy + p5z * cz + p5w >= negR) visible |= 1 << bit;
      }
      if (pending) {
        pass.tested[word] = active;
        pass.visible[word] = visible;
      }
      // Three shares one draw list across passes. Apply only the differences.
      let bits = visible ^ drawn[word];
      if (!bits) continue;
      drawn[word] = visible;
      for (; bits; bits &= bits - 1) {
        const bit = firstBit(bits);
        super.setVisibleAt(word * 32 + bit, !!(visible & (1 << bit)));
      }
    }
  }

  override onBeforeRender(...args: Parameters<BatchedMesh["onBeforeRender"]>) {
    this.cull(args[2], this.main);
    super.onBeforeRender(...args);
  }
  override onBeforeShadow(...args: Parameters<BatchedMesh["onBeforeShadow"]>) {
    this.cull(args[3], this.shadow);
    super.onBeforeShadow(...args);
  }
}
