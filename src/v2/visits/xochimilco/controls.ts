import { MathUtils } from "three";
import type { VisitOptions } from "../types";

const styles = `
.xochi-ui {
  position:absolute; inset:auto max(10px,env(safe-area-inset-right)) calc(14px + env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));
  margin:auto; max-width:440px; color:#fff7df; font:500 16px/1.14 "Barlow Condensed",sans-serif;
  text-align:center; user-select:none; pointer-events:none; box-sizing:border-box;
}
.xochi-ui .xochi-pad {
  border:1px solid #f8f2d332; border-radius:22px; padding:10px;
  background:#082526ed; box-shadow:0 6px 28px #06171c50;
}
.xochi-ui .xochi-trip {
  display:flex; align-items:center; gap:14px; margin:0 5px 10px; font-variant-numeric:tabular-nums;
}
.xochi-ui .xochi-track { flex:1; height:3px; border-radius:2px; background:#fff7df42; position:relative }
.xochi-ui .xochi-progress { position:absolute; inset:0 auto 0 0; width:0; background:#ffcc59 }
.xochi-ui .xochi-flower { position:absolute; right:-9px; top:-8px; width:19px; height:19px }
.xochi-ui .xochi-actions { display:grid; gap:7px; grid-template-columns:1fr 1.18fr 1fr }
:is(#ui,*) .xochi-ui button {
  display:flex; align-items:center; justify-content:center; gap:5px;
  border:1px solid #fff7df3d; background:#ffffff12; color:inherit; border-radius:14px;
  margin:0; padding:0 4px; font:600 18px/1 "Barlow Condensed",sans-serif; min-height:50px;
  touch-action:none; pointer-events:auto; cursor:pointer; white-space:nowrap;
}
:is(#ui,*) .xochi-ui button[data-next] { background:#ffce5b; border-color:#ffd87a; color:#15272a }
:is(#ui,*) .xochi-ui button:active, :is(#ui,*) .xochi-ui button[data-held] { background:#ff99bd; color:#321327 }
:is(#ui,*) .xochi-ui button:focus-visible { outline:3px solid white; outline-offset:2px }
.xochi-ui button svg { flex:none; width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:2; stroke-linejoin:round; stroke-linecap:round }
.xochi-ui .xochi-hint { margin:8px auto 0; font-size:15px; color:#d2e7db }
@media(max-width:365px){
  :is(#ui,*) .xochi-ui button { font-size:16px; gap:3px }
  .xochi-ui .xochi-pad { padding:8px }
  .xochi-ui .xochi-hint { font-size:14px }
}
@media(max-height:520px) and (min-width:540px){
  .xochi-ui { bottom:calc(6px + env(safe-area-inset-bottom)); max-width:690px }
  .xochi-ui .xochi-pad { display:grid; grid-template-columns:1fr 1.32fr; gap:3px 16px; padding:7px 8px 7px 15px; border-radius:18px }
  .xochi-ui .xochi-actions { grid-column:2; grid-row:1/3 }
  .xochi-ui .xochi-trip { margin:0 }
  .xochi-ui .xochi-hint { margin:0; font-size:14px; align-self:center }
  :is(#ui,*) .xochi-ui button { min-height:46px; font-size:16px; gap:3px }
}`;

export function makeControls({ lang, mobile, controls, signal }: VisitOptions, reach: number) {
  const es = lang === "es";
  const ui = document.createElement("div");
  ui.className = "xochi-ui";
  const instructions = es ? "Mantén presionada una flecha · Arrastra para mirar" : "Hold an arrow to move · Drag to look around";
  const keys = es ? "W/S para impulsar · A/D o arrastra para mirar" : "W/S to pole the boat · A/D or drag to look";
  ui.innerHTML = `<style>${styles}</style>
    <div class="xochi-pad" role="group" aria-label="${es ? "Recorrido de 6 m en el embarcadero" : "6 m trip within the landing"}">
      <div class="xochi-trip">
        <b>REFORMA</b>
        <div class="xochi-track"><div class="xochi-progress">
          <svg class="xochi-flower" viewBox="-10 -10 20 20" aria-hidden="true">
            <g fill="#ff6699">${Array.from({length:6},(_,i) => `<circle cy="-5" r="4.2" transform="rotate(${i*60})"/>`).join("")}</g>
            <circle r="3.7" fill="#ffda59"/>
          </svg>
        </div></div>
        <span class="xochi-distance"></span>
      </div>
      <div class="xochi-actions">
        <button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15M5 12l7 7 7-7"/></svg>${es ? "Regresar" : "Return"}</button>
        <button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V5M5 12l7-7 7 7"/></svg>${es ? "Avanzar" : "Push off"}</button>
        <button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg><span></span></button>
      </div>
      <div class="xochi-hint">${mobile ? instructions : keys}</div>
    </div>`;
  controls.append(ui);
  const [back, out, view] = ui.querySelectorAll("button");
  const distance = ui.querySelector<HTMLElement>(".xochi-distance")!;
  const bar = ui.querySelector<HTMLElement>(".xochi-progress")!;
  const label = view.querySelector("span")!;
  const held = new Set<string>();
  const pointers = new Map<number, number>();
  const events = new AbortController(), listener = { signal: events.signal };
  let look: { id: number; x: number; y: number } | undefined;
  let aboard = false, yaw = 0, pitch = 0, impulse = 0, last = "";
  const clamp = MathUtils.clamp;
  function switchView(next: boolean) {
    aboard = next;
    yaw = pitch = 0;
    label.textContent = aboard ? (es ? "Por fuera" : "Outside") : (es ? "A bordo" : "On board");
  }
  switchView(false);
  view.addEventListener("click", () => switchView(!aboard), listener);
  // Native clicks from Enter, Space, or assistive technology give one stroke.
  for (const button of [out,back]) button.addEventListener("click", e => {
    if (!e.detail) impulse = button === out ? .8 : -.8;
  }, listener);

  function turn(dx: number, dy: number) {
    yaw = aboard ? clamp(yaw + dx,-2.18,2.18) : clamp(yaw + dx,-1.75,.65);
    pitch = clamp(pitch + dy,-.31,.32);
  }
  controls.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    const button = (e.target as Element).closest("button");
    if (button === view) return;
    if (button === out || button === back) {
      const dir = button === out ? 1 : -1;
      pointers.set(e.pointerId,dir);
      impulse = dir*.32;
    } else if (!button && !look) {
      look = { id:e.pointerId, x:e.clientX, y:e.clientY };
    } else return;
    controls.setPointerCapture(e.pointerId);
  }, listener);
  controls.addEventListener("pointermove", e => {
    if (look?.id !== e.pointerId) return;
    const scale = 2.8 / Math.max(320,controls.clientWidth);
    turn((look.x-e.clientX)*scale,(e.clientY-look.y)*scale*.52);
    look.x = e.clientX;
    look.y = e.clientY;
  }, listener);
  function end(e: PointerEvent) {
    if (look?.id === e.pointerId) look = undefined;
    if (pointers.delete(e.pointerId) && e.type !== "pointerup") impulse = 0;
  }
  controls.addEventListener("pointerup", end, listener);
  controls.addEventListener("pointercancel", end, listener);
  controls.addEventListener("lostpointercapture", end, listener);

  function release() {
    for (const id of pointers.keys()) if (controls.hasPointerCapture(id)) controls.releasePointerCapture(id);
    if (look && controls.hasPointerCapture(look.id)) controls.releasePointerCapture(look.id);
    pointers.clear();
    look = undefined;
    held.clear();
    impulse = 0;
    out.removeAttribute("data-held");
    back.removeAttribute("data-held");
  }
  function dispose() {
    release();
    events.abort();
    ui.remove();
  }
  signal.addEventListener("abort", dispose, { once:true, signal: events.signal });
  if (signal.aborted) dispose();

  const down = (code: string, arrow: string) => Number(held.has(code) || held.has(arrow));
  return {
    get aboard() { return aboard; },
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    key(e: KeyboardEvent) {
      if (events.signal.aborted || !/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) return;
      if (e.type === "keydown") held.add(e.code);
      else held.delete(e.code);
      e.preventDefault();
    },
    read(dt: number) {
      if (events.signal.aborted) return 0;
      const dx = down("KeyD","ArrowRight") - down("KeyA","ArrowLeft");
      turn(-dx*dt*1.35,0);
      let push = down("KeyW","ArrowUp") - down("KeyS","ArrowDown");
      for (const dir of pointers.values()) push += dir;
      if (!push) push = Math.sign(impulse);
      impulse = Math.sign(impulse)*Math.max(0,Math.abs(impulse)-dt);
      out.toggleAttribute("data-held",push > 0);
      back.toggleAttribute("data-held",push < 0);
      return Math.sign(push);
    },
    show(m: number, speed: number) {
      const text = m === 0 ? (es ? "Muelle" : "Dock")+" · 0 / "+reach+" m" :
        m === reach ? (es ? "Regresa" : "Head back")+" · "+reach+" m" : m.toFixed(1)+" / "+reach+" m";
      if (last !== text) {
        distance.textContent = last = text;
        bar.style.width = (m/reach*100)+"%";
      }
      out.toggleAttribute("data-next",m < reach && speed >= 0);
      back.toggleAttribute("data-next",m === reach || speed < 0);
    },
    release, dispose,
  };
}
