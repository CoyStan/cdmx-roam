import { DataUtils, type BufferGeometry } from "three";
import { allocateBoneAtlas, JOINTS, newPose, playerLegs, solve, type Body, type Clips } from "./people";

/** Retarget only the crowd texture, before uploading it. No per-frame IK or
 * changes to source clips. Linear interpolation preserves a planted toe's
 * constant backwards speed between successive atlas rows. */
export function crowdAtlas(clips: Clips, bodies: Body[], names: (b: Body) => string[], geometry: (range: number[]) => BufferGeometry) {
  const atlas = allocateBoneAtlas(clips, bodies, names);
  const { width } = atlas.texture.image, data = atlas.texture.image.data!;
  const pose = newPose(), at = new Float32Array(JOINTS * 3), row = new Float32Array(JOINTS * 12);
  bodies.forEach((body, k) => {
    const mesh = geometry(body.lods[0]), legs = playerLegs(mesh, pose, at, row), stepLegs = legs.gait(body);
    mesh.dispose();
    for (const name of names(body)) {
      const clip = clips.list[name], n = clip.n, travel = (clip.speed ?? 0) * body.hip / clip.fps;
      for (let i = 0; i < n; i++) {
        clips.sample(name, i, pose);
        // Use the same support arc as the player, at this take's original
        // cadence and travel distance. No change to pedestrian navigation.
        if (travel) {
          const phase = (1 + i / n - clip.steps![0]) % 1;
          const running = name.endsWith("jog") ? 1 : 0;
          // The 28-frame jog covers more ground per cycle than even the
          // player sprint. Use a higher heel recovery for its short plant.
          stepLegs(phase, n * travel, running, .75 * running);
        }
        solve(body, clips.parent, pose, row, 0, at);
        // Measure actual weighted shoe vertices. Retain flight in the jog.
        const low = Math.min(legs.sole(0), legs.sole(1));
        const lift = (.003 - low) * (name.endsWith("jog") ? Math.max(0, Math.min(1, (.045-low)/.032)) : 1);
        const offset = ((atlas.rows[name]+i)*width + k*JOINTS*3)*4;
        for (let j = 0; j < row.length; j++) {
          if (j%12 === 7) row[j] += lift;
          data[offset+j] = DataUtils.toHalfFloat(row[j]);
        }
        if (!i) data.copyWithin(offset+n*width*4, offset, offset+row.length);
      }
    }
  });
  return atlas;
}
