import { reducedMotion } from "../../core/camera/boom";
import type { Game } from "../../core/types";
import { cityCrowd, turnoSlot } from "../../life/city-crowd";
import type { Crowd } from "../../life/crowd";
import { linear } from "../../life/people";
import { BEBA } from "../../life/wardrobe";
import { contactShadows } from "../../v2/scenes/shadows";
import { FONDA, fromCart } from "../fonda-site";
import { fromCafe, VERA_CAFE } from "./site";

const current = new WeakMap<Game, () => void>();
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x*x*(3-2*x);

// Both addresses use the same portrait slot and the same short bob that
// keeps Vera's eyes clear on a low shot across the counter.
function atMark(g: Game, mark: { x: number; z: number }, heading: number, cafe: boolean) {
  current.get(g)?.();
  current.set(g, dispose);
  const slot = turnoSlot(g, "portrait");
  let crowd: Crowd | undefined, who = -1, dead = false;
  let shade: ReturnType<typeof contactShadows> | undefined;
  cityCrowd(g).then(actors => {
    if (dead) return;
    who = actors.bodies.findIndex(body => body.id === "ejecutiva");
    if (who < 0) return;
    actors.dress(slot, who, linear(0x058880), linear(0x55213d), linear(0xf14854), BEBA, .59, .916);
    crowd = actors;
    if (cafe) {
      shade = contactShadows();
      shade.begin();
      shade.put(mark.x, VERA_CAFE.y, mark.z, heading, .77, .54);
      g.scene.add(shade.mesh);
    }
  }, () => { /* Leave the interaction available without the optional crowd pack. */ });

  function update(y: number, t: number, reach: number) {
    if (dead || !crowd) return;
    const idle = crowd.clip(who, "idle"), pass = crowd.clip(who, "receive");
    if (!cafe) {
      // Preserve the handoff over Beto's stove during Mamá's visit.
      crowd.pose(slot, "idle", t*idle.fps*.78, "receive", pass.n*.56, .13+.77*reach);
    } else {
      const calm = reducedMotion();
      if (!calm && t < 1.64) {
        // A raised wrist points the opposite way to an outstretched one.
        // Finish the wave before the offer so blending cannot fold the arm.
        const phase = clamp(t/1.64);
        crowd.pose(slot, "wave", crowd.clip(who, "wave").n*phase, "receive", 0, 0);
      } else {
        // The last wave key and first offer share a planted stance.
        const settle = calm ? 1 : ease(clamp((t-1.64)/.48));
        const cue = settle*ease(clamp(reach));
        const offer = pass.n*(.05*settle+.45*cue);
        crowd.pose(slot, "receive", offer, "idle", calm ? 0 : t*idle.fps*.69, settle*(.87-.81*cue));
      }
    }
    crowd.place(slot, mark.x, y, mark.z, heading, crowd.bodies[who].scale, 0, true);
    crowd.flush();
  }
  function dispose() {
    if (dead) return;
    dead = true;
    current.delete(g);
    crowd?.mesh.setVisibleAt(slot, false);
    if (shade) {
      shade.mesh.removeFromParent();
      shade.mesh.dispose();
      shade.mesh.geometry.dispose();
      shade.mesh.material.dispose();
    }
  }
  return { update, dispose };
}

// The fonda supplies the kitchen shadow and the customer's floor height.
export function hostAtFonda(g: Game) {
  return atMark(g, fromCart(-.93, -.21), FONDA.heading+.43, false);
}

export function createVera(g: Game) {
  // Split the eyeline between the corner approach and the visitor's
  // mark. The waving hand lifts on the open door side of the counter.
  const host = atMark(g, fromCafe(.65, 1.35), VERA_CAFE.heading-.72, true);
  return {
    update(t: number, reach: number) { host.update(VERA_CAFE.y, t, reach); },
    dispose: host.dispose,
  };
}
