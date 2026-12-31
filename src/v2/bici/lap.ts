import type { Game } from "../../core/types";
import { gates, glide, project, required, seconds, zone } from "./course";
import { handoff, smooth } from "./score";

type Rider = Pick<Game, "focus" | "heading" | "input" | "speed" | "mode" | "vehicle">;
export type Outcome = "won" | "missed" | "late" | "lost" | "interrupted";
export type Feedback = "bump" | "turn" | "miss" | "clean" | "sent";

export class Lap {
  remaining = seconds;
  index = 0;
  delivered = 0;
  bonus = 0;
  coast = 0;
  clean = true;
  message?: Feedback;
  s = 0;
  offset = 0;
  private flash = 0;
  private lean = 0;
  private x: number;
  private y: number;
  private z: number;
  private heading: number;

  constructor(g: Rider) {
    const { x, y, z } = g.focus;
    this.x = x;
    this.y = y;
    this.z = z;
    this.heading = g.heading;
    this.s = project(g.focus).s;
  }
  get score() { return this.delivered * handoff + this.bonus; }
  get gate() { return gates[this.index]; }
  get distance() { return this.gate.s - this.s; }
  get inside() { return Math.abs(this.distance) <= zone && this.offset <= 4; }

  private say(reason: Feedback) {
    this.message = reason;
    this.flash = 2;
  }

  bump(reason: "bump" | "turn" = "bump") {
    if (this.clean) this.say(reason);
    this.clean = false;
    this.coast = 0;
  }

  tick(g: Rider, dt: number): Outcome | undefined {
    const { focus: p, input, heading, speed } = g;
    const travelled = Math.hypot(p.x - this.x, p.z - this.z);
    // The bike tops out at 32 km/h. Leave room for contact resolution
    // and one interpolated physics step, never credit a jump as coasting.
    if (g.mode !== "drive" || g.vehicle !== "ecobici" || input.jump ||
        !(travelled <= 1.4 + 12 * dt && Math.abs(p.y - this.y) < .7 &&
          speed >= 0 && speed < 16 && Number.isFinite(heading))) return "interrupted";
    this.remaining -= dt;
    if (this.remaining <= 0) return "late";
    if ((this.flash -= dt) <= 0) this.message = undefined;
    const { s, offset } = project(p);
    if (offset > 25) return "lost";
    const advance = s - this.s;
    const previousOffset = this.offset;
    this.s = s;
    this.offset = offset;
    this.lean = speed * Math.abs(Math.sin(heading - this.heading)) > 7.5 * dt
      ? this.lean + dt : Math.max(0, this.lean - 2 * dt);
    if (this.lean > .38) this.bump("turn");

    const forward = (p.x - this.x) * Math.sin(heading) + (p.z - this.z) * Math.cos(heading);
    this.x = p.x;
    this.y = p.y;
    this.z = p.z;
    this.heading = heading;
    // One continuous freewheel through a marked stretch. Waiting, reversing,
    // braking or crossing the avenue sideways cannot complete a handoff.
    if (this.inside && speed > 1.5 && input.gas < .05 && Math.abs(input.y) < .05 &&
        input.brake < .05 && !input.handbrake && forward > 0 && advance > 0) {
      // A step can straddle the gold zone. Count only its inside portion.
      const entry = Math.max(0, (this.distance + advance - zone) / advance,
        previousOffset > 4 ? (previousOffset - 4) / (previousOffset - offset) : 0);
      this.coast += (1 - Math.min(1, entry)) * Math.min(advance, forward, speed * dt);
    } else this.coast = 0;

    if (this.coast >= glide) {
      ++this.delivered;
      if (this.clean) this.bonus += smooth;
      this.say(this.clean ? "clean" : "sent");
    } else if (this.distance < -zone) this.say("miss");
    else return;
    ++this.index;
    this.coast = this.lean = 0;
    this.clean = true;
    if (this.delivered + gates.length - this.index < required) return "missed";
    if (this.index === gates.length) return "won";
  }
}
