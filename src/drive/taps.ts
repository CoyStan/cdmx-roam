import type { Input } from "../core/types";

// A down and up event can both arrive between physics steps. Keep a few
// 120 Hz ticks of a digital press, independent of the display frame rate.
// The live axes always report the real hold, including fractional thumb input.
export class DriveTaps {
  gas = 0;
  brake = 0;
  freshBrake = false;
  freshGas = false;
  drift = 0;
  steer = 0;
  private thumb = 0;
  private thumbTicks = 0;
  // If a steering flick begins and ends between physics samples, preserve
  // its actual throw. Held steering consumes the pending flick immediately.
  stick(value: number) {
    this.thumb = value;
    this.thumbTicks = value ? 3 : 0;
  }
  steering(live: number) {
    if (live || this.steer) {
      this.thumbTicks = 0;
      return live || Math.sign(this.steer);
    }
    return this.thumbTicks > 0 ? this.thumb : 0;
  }
  clear() {
    this.stick(0);
    this.gas = this.brake = this.drift = this.steer = 0;
    this.freshGas = this.freshBrake = false;
  }
  press(key: string) {
    switch (key) {
      case "gas": case "KeyW": case "ArrowUp": this.gas = 5; this.brake = 0; break;
      case "brake": case "KeyS": case "ArrowDown": this.brake = 4; this.gas = 0; break;
      case "drift": case "Space": this.drift = 5; break;
      case "left": case "KeyA": case "ArrowLeft": this.steer = -3; break;
      case "right": case "KeyD": case "ArrowRight": this.steer = 3; break;
    }
  }
  cancel(key: string) {
    if (key === "gas" || key === "brake" || key === "drift") this[key] = 0;
    if (key === "gas") this.freshGas = false;
    if (key === "brake") this.freshBrake = false;
    if (key === "left" && this.steer < 0 || key === "right" && this.steer > 0) this.steer = 0;
  }
  step() {
    this.freshGas = this.freshBrake = false;
    if (this.gas) this.gas--;
    if (this.brake) this.brake--;
    if (this.drift) this.drift--;
    if (this.thumbTicks) this.thumbTicks--;
    if (this.steer) this.steer -= Math.sign(this.steer);
  }
}

const pending = new WeakMap<Input, DriveTaps>();
export function driveTaps(i: Input) {
  let taps = pending.get(i);
  if (!taps) pending.set(i, taps = new DriveTaps());
  return taps;
}
