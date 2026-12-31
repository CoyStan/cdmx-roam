// Draws every pedestrian with one multi draw (and one more for shadows): each
// body has three levels of detail and each person its own clip, clothes and size.
import { BatchedMesh, BufferGeometry, Color, DataTexture, DataUtils, DynamicDrawUsage, FloatType, InstancedMesh, Matrix4, MeshBasicMaterial, NearestFilter, PlaneGeometry, Quaternion, RGBAFormat, Scene, Vector2, Vector3 } from "three";
import { dress } from "../core/env";
import { copyCalves, displayWidth, dressStanding, gestures } from "./stand";
import { crowdAtlas } from "./crowd-contact";
import { Clips, JOINTS, loadBodies, peopleMaterials, sheet, type Body } from "./people";

/** Clips by role, for men and women. */
export const ROLES = ["walk", "stroll", "happy", "texting", "jog", "idle", "wait", "talk", "listen", "call", "arms", "sit", "photo", "look", "eat"] as const;
export type Role = (typeof ROLES)[number] | "cook" | keyof typeof gestures;
const Y = new Vector3(0, 1, 0), q = new Quaternion(), s = new Vector3(), p = new Vector3(), m = new Matrix4();

export class Crowd {
  readonly mesh: BatchedMesh; readonly self: Float32Array;
  private geo: number[][] = []; private lod: Int8Array; private who: Int8Array; private texture: DataTexture;
  private readonly fromRole: (Role | undefined)[];
  private readonly fromFrame: Float64Array;
  private readonly placement: Float64Array;
  private liveSlot?: number;
  private constructor(scene: Scene, readonly size: number, readonly clips: Clips, readonly bodies: Body[], geometry: (l: number[]) => BufferGeometry, private rows: Record<string, number>, mats: ReturnType<typeof peopleMaterials>, texture: DataTexture, private bones: DataTexture) {
    this.self = texture.image.data as Float32Array; this.texture = texture;
    const all = bodies.flatMap((b) => b.lods), mesh = new BatchedMesh(size, all.reduce((a, l) => a + l[1], 0), all.reduce((a, l) => a + l[3], 0), mats.material);
    for (const b of bodies) this.geo.push(b.lods.map((l) => { const g = geometry(l), id = mesh.addGeometry(g); g.dispose(); return id; }));
    for (let i = 0; i < size; i++) { mesh.addInstance(this.geo[0][0]); mesh.setVisibleAt(i, false); }
    mesh.customDepthMaterial = mats.depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.name = "crowd"; this.mesh = mesh;
    this.lod = new Int8Array(size); this.who = new Int8Array(size);
    this.fromRole = new Array(size); this.fromFrame = new Float64Array(size);
    this.placement = new Float64Array(size * 6).fill(NaN);
    scene.add(mesh);
  }
  static async make(scene: Scene, size: number, clips: Clips, mobile = false) {
    const [{ meta, geometry }, map, mask] = await Promise.all([loadBodies("crowd"), sheet("crowd", true, 4, mobile), sheet("crowd_m", false, 4, mobile)]), bodies = meta.people as Body[];
    const names = (b: Body) => [...ROLES.map((r) => (b.woman ? "f-" : "") + r), "cook"], { texture, rows } = crowdAtlas(clips, bodies, names, geometry);
    dressStanding(texture, rows, clips, bodies, true);
    const H = Math.ceil(size / 32), self = new DataTexture(new Float32Array(128 * H * 4), 128, H, RGBAFormat, FloatType); self.minFilter = self.magFilter = NearestFilter; self.needsUpdate = true;
    const mats = peopleMaterials({ bones: { value: texture }, size: { value: new Vector2(texture.image.width, texture.image.height) }, self: { value: self }, mask: { value: mask } }, true, map);
    return new Crowd(scene, size, clips, bodies, geometry, rows, mats, self, texture);
  }
  private name(who: number, role: Role) { return role === "cook" || !this.bodies[who].woman ? role : "f-" + role; }
  clip(who: number, role: Role) {
    return role === "wave" || role === "receive" || role === "laugh" ? gestures[role] : this.clips.list[this.name(who, role)];
  }
  row(who: number, role: Role, frame?: number) {
    if (role === "wave" || role === "receive" || role === "laugh") {
      return this.rows[role] + (frame === undefined ? 0 : Math.min(gestures[role].n, Math.max(0, frame)) + .5);
    }
    const name = this.name(who, role), start = this.rows[name];
    return frame === undefined ? start : start + (frame % this.clips.list[name].n) + 0.5;
  }
  /** Transform a prop's bind-space anchor by the same half-float rows
   * and fractional frame blend the skinning shader uses. */
  attachment(i: number, bone: number, bind: Vector3, out: Vector3) {
    const o = i * 16, { data, width } = this.bones.image;
    const column = (this.self[o + 3] + 3*bone) * 4;
    const from = DataUtils.fromHalfFloat;
    const blend = this.self[o + 2];
    out.set(0, 0, 0);
    for (let n = 0; n < (blend > .002 ? 2 : 1); n++) {
      const row = this.self[o + n] - .5, y = Math.floor(row), t = row - y;
      const w = blend <= .002 ? 1 : n ? blend : 1-blend;
      for (let j = 0; j < (t ? 2 : 1); j++) {
        const a = (y + j)*width*4 + column, k = (j ? t : 1-t)*w;
        out.x += k * (from(data![a])*bind.x + from(data![a+1])*bind.y + from(data![a+2])*bind.z + from(data![a+3]));
        out.y += k * (from(data![a+4])*bind.x + from(data![a+5])*bind.y + from(data![a+6])*bind.z + from(data![a+7]));
        out.z += k * (from(data![a+8])*bind.x + from(data![a+9])*bind.y + from(data![a+10])*bind.z + from(data![a+11]));
      }
    }
    this.mesh.getMatrixAt(i, m);
    return out.applyMatrix4(m);
  }
  /** Metres per second of a gait for this body at normal rate. */
  pace(who: number, role: Role, size: number) { return (this.clip(who, role).speed ?? 1) * this.bodies[who].hip * size; }
  dress(i: number, who: number, top: number[], bottom: number[], bag: number[], flags: number, hair = 1, skin = 1) {
    const a = this.self, o = i * 16; this.who[i] = who; this.lod[i] = 0; this.mesh.setGeometryIdAt(i, this.geo[who][0]);
    this.fromRole[i] = undefined;
    a[o + 3] = who * displayWidth; a.set(top, o + 4); a[o + 7] = flags; a.set(bottom, o + 8); a[o + 11] = hair; a.set(bag, o + 12); a[o + 15] = skin;
  }
  flags(i: number, f: number) { this.self[i * 16 + 7] = f; }
  /** One live close-up per atlas. Paired clips occupy the same interval,
   * padded to the longer take. Leave a guard row beyond the loop seam
   * and fall back to regular poses if busy or a new pack has no gap.
   * Don can borrow Doña's padding. They share the senior wardrobe cut. */
  livePose(i: number, canvas: HTMLCanvasElement, spare?: number) {
    if (this.liveSlot!==undefined || !Number.isInteger(i) || i < 0 || i >= this.size) return;
    const actor=this.who[i], who=spare ?? actor;
    if (who!==actor && (this.bodies[actor]?.id!=="don" || this.bodies[who]?.id!=="dona")) return;
    const texture = this.bones, {width,height,data} = texture.image;
    if (!(data instanceof Uint16Array) || who < 0 || who >= this.bodies.length || (who+1)*displayWidth > width) return;
    let y = -1;
    for (let k=0; k<ROLES.length-1; k++) {
      const after = this.row(who,ROLES[k]) + this.clip(who,ROLES[k]).n + 2;
      if (after < this.row(who,ROLES[k+1])) { y = after; break; }
    }
    if (y < 0 || y >= height) return;
    const start = (y*width+who*displayWidth)*4, count = displayWidth*4;
    const range = {start,count};
    if (start+count > data.length || data.subarray(start,start+count).some(Boolean)) return;
    // The initial upload, including after a context restore, must provide
    // all poses. Subsequent frames only change this actor's 72 texels.
    const previous = texture.onUpdate, prior=this.self.slice(i*16,i*16+4);
    this.liveSlot=i;
    let full = true, released=false;
    function reset() { full = true; texture.clearUpdateRanges(); }
    texture.onUpdate = t => { full = false; previous?.(t); };
    canvas.addEventListener("webglcontextlost",reset);
    return {
      write: (row: Float32Array) => {
        if (released || row.length !== JOINTS*12 || this.who[i]!==actor) return;
        for (let j=0; j<row.length; j++) data[start+j] = DataUtils.toHalfFloat(row[j]);
        copyCalves(data,start);
        if (!full && !texture.updateRanges.length) texture.updateRanges.push(range);
        texture.needsUpdate = true;
        this.self[i*16] = y+.5;
        this.self[i*16+2] = 0;
        this.self[i*16+3] = who*displayWidth;
      },
      dispose: () => {
        if (released) return;
        released=true;
        this.liveSlot=undefined;
        if (this.who[i]===actor && this.self[i*16]===y+.5) this.self.set(prior,i*16);
        canvas.removeEventListener("webglcontextlost",reset);
        texture.onUpdate = previous;
        texture.clearUpdateRanges();
        data.fill(0,start,start+count);
      }
    };
  }
  /** Frames are clip frames, fractions allowed. */
  pose(i: number, a: Role, fa: number, b: Role, fb: number, blend: number) {
    const o = i * 16, w = this.who[i];
    this.self[o] = this.row(w, a, fa);
    // The outgoing frame usually stops advancing after the transition. Compare
    // its full precision inputs even at zero weight (the last step can move it).
    if (this.fromRole[i] !== b || this.fromFrame[i] !== fb) {
      this.self[o + 1] = this.row(w, b, fb);
      this.fromRole[i] = b; this.fromFrame[i] = fb;
    }
    this.self[o + 2] = blend;
  }
  place(i: number, x: number, y: number, z: number, heading: number, size: number, lod: number, visible: boolean, width = 1) {
    this.mesh.setVisibleAt(i, visible); if (!visible) return;
    if (lod !== this.lod[i]) { this.lod[i] = lod; this.mesh.setGeometryIdAt(i, this.geo[this.who[i]][lod]); }
    // Animation, visibility and LOD can all change while the body stays put.
    // Keep the last *written* transform across hiding and slot reuse.
    const a = this.placement, o = i * 6;
    if (Object.is(a[o], x) && Object.is(a[o + 1], y) && Object.is(a[o + 2], z) &&
        Object.is(a[o + 3], heading) && Object.is(a[o + 4], size) && Object.is(a[o + 5], width)) return;
    a[o] = x; a[o + 1] = y; a[o + 2] = z;
    a[o + 3] = heading; a[o + 4] = size; a[o + 5] = width;
    this.mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(Y, heading), s.set(size * width, size, size)));
  }
  flush() { this.texture.needsUpdate = true; }
}

/** Soft contact shadows under the feet. Slot 0 belongs to the player. */
let shared: Contacts | null = null;
export class Contacts {
  readonly mesh: InstancedMesh; private used = 1;
  private readonly range = { start: 0, count: 0 };
  static of(scene: Scene) { return (shared ??= new Contacts(scene)); }
  constructor(scene: Scene) {
    const g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat = dress(new MeshBasicMaterial({ color: new Color(0x000000), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), "life-contact", (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position.xz * 2.;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt;").replace("#include <map_fragment>", "float cr = 1. - min(1., length(vAt)); diffuseColor.a = cr * cr * (3. - 2. * cr) * .5;\n#ifdef STREET_DETAIL\ndiffuseColor.a *= 1.58;\n#endif\n");
    });
    this.mesh = new InstancedMesh(g, mat, 129); this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.count = 1; this.mesh.name = "contacts"; this.mesh.setMatrixAt(0, m.makeScale(0, 0, 0)); scene.add(this.mesh);
  }
  begin() { this.used = 1; }
  private write(i: number, x: number, y: number, z: number, size: number) {
    // InstancedMesh starts with identity matrices. Only scale and translation
    // vary, including the player slot which starts with all three scales zero.
    const a = this.mesh.instanceMatrix.array, o = i * 16;
    a[o] = a[o + 10] = size; a[o + 5] = 1;
    a[o + 12] = x; a[o + 13] = y + 0.025; a[o + 14] = z;
  }
  private upload(count: number) {
    // One contiguous prefix for the player and packed walkers. Keep pending
    // writes until Three consumes the range, even across skipped renders.
    const attr = this.mesh.instanceMatrix;
    if (!attr.updateRanges.length) {
      this.range.count = count * 16;
      attr.updateRanges.push(this.range);
    } else this.range.count = Math.max(this.range.count, count * 16);
    attr.needsUpdate = true;
  }
  put(x: number, y: number, z: number, size: number) { if (this.used < 129) this.write(this.used++, x, y, z, size); }
  set(i: number, x: number, y: number, z: number, size: number) {
    this.write(i, x, y, z, size);
    this.upload(i + 1);
  }
  end() { this.mesh.count = this.used; if (this.used > 1) this.upload(this.used); }
}
