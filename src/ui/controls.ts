// Keyboard, mouse and touch into g.input. lookX > 0 turns right, lookY > 0 looks down.
import type { Game } from "../core/types";
import { driveTaps } from "../drive/taps";
import { jumpInput, prefs, type Actions } from "./state";

const HELD = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight", "Space"]);
type Pad = "left" | "right" | "gas" | "brake" | "drift" | "jump" | "run" | "horn";
type Hold = { button: HTMLButtonElement; owner?: number | symbol };
const pending = new Map<number, { button: HTMLButtonElement; x: number; y: number }>();

/** A second touch may never generate click, even when reported as primary.
 * Route taps through the button's existing activation, including controls
 * mounted later by the radar, street scenes and missions. Holds own their pointers. */
export function bindHudTaps(hud: HTMLElement) {
  const touched = new WeakSet<HTMLButtonElement>();
  let release: {x:number;y:number;t:number} | undefined;
  const target = (e: Event) => (e.target as Element).closest<HTMLButtonElement>("button:not(.pad, .horn)");
  hud.addEventListener("pointerdown", e => {
    release = undefined;
    pending.delete(e.pointerId);
    const button = target(e);
    if (!button) return;
    touched.delete(button);
    if (e.pointerType !== "touch" || button.disabled) return;
    e.preventDefault();
    touched.add(button);
    pending.set(e.pointerId, { button, x: e.clientX, y: e.clientY });
    try { button.setPointerCapture(e.pointerId); } catch { /* Touch has implicit capture. */ }
  });
  const cancel = (e: PointerEvent) => pending.delete(e.pointerId);
  hud.addEventListener("lostpointercapture", cancel);
  hud.addEventListener("pointercancel", cancel);
  hud.addEventListener("pointerup", e => {
    const down = pending.get(e.pointerId);
    if (!down) return;
    cancel(e);
    // A real mouse click during this touch may have removed the marker.
    touched.add(down.button);
    // The first touch on a hybrid device can move the HUD under the finger.
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12 && down.button.getClientRects().length) {
      release = { x:e.clientX, y:e.clientY, t:e.timeStamp };
      down.button.click();
    }
  });
  // Keep mouse clicks and keyboard, assistive and scripted activation. Ignore
  // the compatibility click that some browsers deliver after a touch release.
  hud.addEventListener("click", e => {
    const button = target(e);
    // A pointerup can swap the whole action row. Chromium can send its
    // follow-up click to the *new* button under the finger. A fresh press
    // clears this guard even if a player intentionally taps very quickly.
    const echo = release && e.timeStamp-release.t < 650 &&
      Math.hypot(e.clientX-release.x,e.clientY-release.y)<12;
    if (e.detail && (echo || button && touched.has(button))) {
      release = undefined;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener("blur", () => pending.clear());
}

export function createControls(g: Game, a: Actions, stick: HTMLElement) {
  const canvas = g.renderer.domElement, keys = new Set<string>(), i = g.input, knob = stick.firstElementChild as HTMLElement;
  const jump = jumpInput(i);
  const taps = driveTaps(i);
  let freed = -1e9, looked = false;
  const touch = { x:0, y:0 };
  const pads = new Map<Pad,Hold>();
  const held = (pad: Pad) => pads.get(pad)?.owner !== undefined;
  const live = () => g.mode !== "title" && !g.paused && !g.photo && !prefs.modal;
  const has = (...k: string[]) => (k.some((c) => keys.has(c)) ? 1 : 0);
  function apply() {
    const on = live() ? 1 : 0, drive = g.mode === "drive";
    const up = has("KeyW", "ArrowUp"), down = has("KeyS", "ArrowDown"), side = has("KeyD", "ArrowRight") - has("KeyA", "ArrowLeft"), space = has("Space");
    const gas = +held("gas"), brake = +held("brake");
    i.x = on * Math.max(-1, Math.min(1, side + touch.x + (drive ? +held("right") - +held("left") : 0))); i.y = on * Math.max(-1, Math.min(1, up - down + (drive ? gas - brake : touch.y)));
    const throttle = drive ? on * Math.max(up, gas) : 0;
    if (throttle && !i.gas) taps.freshGas = true;
    i.gas = throttle;
    // Count the pedal as released only once every key and finger is up.
    const pedal = drive ? on * Math.max(down, brake) : 0;
    if (pedal && !i.brake) taps.freshBrake = true;
    i.brake = pedal;
    i.handbrake = !!on && drive && (!!space || held("drift"));
    const moving = Math.hypot(i.x, i.y) > .06;
    if (!moving || drive) jump.runGrace = 0;
    i.run = !!on && !drive && (!!has("ShiftLeft", "ShiftRight") || (moving && held("run")));
    const runButton = pads.get("run")?.button;
    if (runButton && runButton.classList.contains("on") !== i.run) {
      runButton.classList.toggle("on", i.run);
      runButton.setAttribute("aria-pressed", String(i.run));
    }
    const downJump = !!on && !drive && (!!space || held("jump"));
    if (downJump && !i.jump) jump.pressed = true;
    i.jump = downJump;
  }
  let turnOwner: number | symbol | undefined;
  function cancelHold(id: number, key?: Pad) {
    if (key && !(key === "brake" && has("KeyS", "ArrowDown"))) taps.cancel(key);
    if (id === turnOwner && g.bikeGuide) g.bikeGuide.turnPress = 0;
  }
  function setOwner(key: Pad, pad: Hold, owner?: number | symbol) {
    pad.owner = owner;
    if (owner !== undefined && g.mode === "drive") taps.press(key);
    // A quick tap can start and finish between two low-end display frames.
    if (owner !== undefined && g.bikeGuide && (key === "left" || key === "right")) {
      turnOwner = owner;
      g.bikeGuide.turnPress = key === "left" ? -1 : 1;
    }
    if (key !== "run") pad.button.classList.toggle("down", held(key));
    if (key === "horn") a.horn(held(key));
    apply();
  }
  // Keep capture on the original button. A driver can roll one thumb from
  // gas to brake while the other steers, even across a third finger's lift.
  // Touch.target never follows the drag and touch identifiers aren't pointer IDs.
  const arrows: Pad[] = ["left","right"], pedals: Pad[] = ["gas","brake","drift"];
  const steps: Pad[] = ["run","jump"];
  type Roll = {
    origin: HTMLButtonElement; walking: boolean; key?: Pad; dwell?: number;
    pedalTop?: number; pedalBottom?: number; dwellX: number; dwellY: number;
    boxes: {key:Pad; box:DOMRect}[];
  };
  const rolls = new Map<number,Roll>();
  function forget(id: number) {
    const roll = rolls.get(id);
    if (roll) {
      window.clearTimeout(roll.dwell);
      rolls.delete(id);
    }
  }
  function track(id: number, key: Pad, origin: HTMLButtonElement) {
    const group = arrows.includes(key) ? arrows : pedals.includes(key) ? pedals : steps.includes(key) ? steps : undefined;
    if (!group) return;
    const boxes = [];
    for (const name of group) {
      const box = pads.get(name)?.button.getBoundingClientRect();
      if (box?.width) boxes.push({key:name,box});
    }
    if (boxes.length < 2) return;
    const roll: Roll = { origin,walking:g.mode === "walk",key,boxes,dwellX:0,dwellY:0 };
    // Gas is taller. A horizontal roll at either end should still reach
    // the brake. Only expand the hit area for an already captured pedal.
    if (group === pedals) {
      roll.pedalTop = Math.min(...boxes.map(b => b.box.top));
      roll.pedalBottom = Math.max(...boxes.map(b => b.box.bottom));
    }
    rolls.set(id,roll);
  }
  window.addEventListener("pointermove", e => {
    const id = e.pointerId, roll = rolls.get(id);
    if (!roll || (g.mode === "walk") !== roll.walking || !live()) return;
    const x = e.clientX, y = e.clientY;
    const next = roll.boxes.find(({box:b}) => x >= b.left && x <= b.right &&
      y >= (roll.pedalTop ?? b.top)-5 && y <= (roll.pedalBottom ?? b.bottom)+5)?.key;
    if (roll.dwell !== undefined && (next !== "drift" || Math.hypot(x-roll.dwellX,y-roll.dwellY) > 6)) {
      window.clearTimeout(roll.dwell);
      roll.dwell = undefined;
    }
    // Tolerate small gaps and slips at the outer edge. Slide up to coast.
    if (!next) {
      if (roll.walking) return;
      if (roll.pedalTop !== undefined) {
        const last = roll.boxes.find(b => b.key === roll.key)?.box;
        if (last && x >= last.left-15 && x <= last.right+15 &&
            y >= roll.pedalTop-20 && y <= roll.pedalBottom!+20) return;
      } else if (!roll.boxes.every(({box}) => y < box.top-20)) return;
    }
    if (next === roll.key || roll.dwell !== undefined) return;
    if (roll.key) {
      const pad = pads.get(roll.key)!;
      if (pad.owner === id) {
        // A direct thumb roll carries the same sprint momentum as
        // lifting Run and tapping Jump. Keep the other thumb on the stick.
        if (roll.key === "run") liftRun(next === "jump");
        setOwner(roll.key,pad);
      }
      roll.key = undefined;
    }
    if (!next || held(next)) return;
    const press = () => {
      roll.dwell = undefined;
      if (rolls.get(id) !== roll || (g.mode === "walk") !== roll.walking || !live() || held(next)) return;
      roll.key = next;
      setOwner(next,pads.get(next)!,id);
    };
    // Passing over the handbrake on the way to the brake isn't a slide.
    // Direct presses still latch immediately, even between render frames.
    if (next === "drift") {
      roll.dwellX = x; roll.dwellY = y;
      roll.dwell = window.setTimeout(press,82);
    } else press();
  },{capture:true,passive:true});
  function bindHold(key: Pad, button: HTMLButtonElement) {
    const pad: Hold = {button};
    pads.set(key,pad);
    const enabled = () => live() && (g.mode === "walk") === (key === "run" || key === "jump");
    button.addEventListener("pointerdown", e => {
      if (!enabled() || e.button !== 0) return;
      e.preventDefault();
      // Replace any lost press before capture can release an older pointer.
      if (typeof pad.owner === "number") forget(pad.owner);
      if (e.pointerType === "touch") track(e.pointerId,key,button);
      setOwner(key,pad,e.pointerId);
      try { button.setPointerCapture(e.pointerId); } catch { /* window handles release */ }
    });
    button.addEventListener("contextmenu", e => e.preventDefault());
    button.addEventListener("click", e => {
      if (e.detail || held(key) || !enabled()) return;
      // Only a keyboard or assistive click needs a pulse. A real finger,
      // including pointer zero, can never be released by this timeout.
      const pulse = Symbol();
      setOwner(key,pad,pulse);
      setTimeout(() => { if (pad.owner === pulse) setOwner(key,pad); },180);
    });
  }

  function cancelJump() {
    jump.pressed = false;
    jump.reset = true;
    jump.runGrace = jump.x = jump.y = 0;
  }
  function liftRun(released: boolean) {
    jump.runGrace = released && i.run && live() && Math.hypot(touch.x,touch.y) > .06 ? .115 : 0;
  }
  function finish(e: PointerEvent) {
    if (e.type !== "pointerup" && rolls.has(e.pointerId)) cancelHold(e.pointerId);
    forget(e.pointerId);
    for (const [key,pad] of pads) if (pad.owner === e.pointerId) {
      if (e.type !== "pointerup") cancelHold(e.pointerId,key);
      if (key === "run") liftRun(e.type === "pointerup");
      if (key === "jump" && e.type !== "pointerup" && !keys.has("Space")) cancelJump();
      setOwner(key,pad);
    }
    end(e);
  }
  for (const name of ["pointerup","pointercancel","lostpointercapture"] as const)
    window.addEventListener(name,finish,true);

  function clear() {
    taps.clear();
    if (g.bikeGuide) g.bikeGuide.turnPress = 0;
    turnOwner = undefined;
    for (const id of rolls.keys()) forget(id);
    keys.clear();
    pending.clear();
    cancelJump();
    look = -1;
    contacts.clear();
    for (const [key,pad] of pads) if (held(key)) setOwner(key,pad);
    a.horn(false, "key");
    a.horn(false);
    i.lookX = i.lookY = i.zoom = 0;
    drop();
    apply();
  }

  // Physical WASD works on AZERTY. Also accept the labelled keys when
  // browsers report a different physical position, or omit code.
  function movement(e: KeyboardEvent) {
    if (HELD.has(e.code)) return e.code;
    if (HELD.has(e.key)) return e.key;
    return /^[wasd]$/i.test(e.key) ? "Key"+e.key.toUpperCase() : e.code;
  }
  window.addEventListener("keydown", (e) => {
    if (g.mode === "title") { if (e.code === "Escape" && prefs.modal) a.open(prefs.modal); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = (e.target as HTMLElement)?.matches?.("input, select, textarea");
    // A dragged range keeps focus. Leave arrows, Home and End to the
    // browser without stranding the player inside the lens control.
    if (!e.repeat && typing && (e.target as HTMLInputElement).type==="range" && !prefs.modal && !g.photo) {
      if (e.code==="Escape") return a.open("pause");
      if (e.code==="KeyM") return a.sound();
    }
    if (e.code === "Tab" && (typing || prefs.modal || e.shiftKey || e.target instanceof HTMLButtonElement)) return;
    if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
    const code = movement(e);
    if (e.code === "Tab" || (HELD.has(code) && !prefs.modal && !typing)) e.preventDefault();
    // A cleared key must wait for a fresh down, even after a menu closes.
    if (typing || e.repeat) return;
    if (HELD.has(code)) {
      if (live()) {
        if (g.mode === "drive") taps.press(code);
        if (g.bikeGuide && g.mode === "drive") {
          const direction = code === "KeyA" || code === "ArrowLeft" ? -1 :
            code === "KeyD" || code === "ArrowRight" ? 1 : 0;
          if (direction) {
            turnOwner = undefined;
            g.bikeGuide.turnPress = direction;
          }
        }
        keys.add(code);
        apply();
        if (g.mode === "walk" && (code.startsWith("Arrow") || /^Key[WASD]$/.test(code))) {
          jump.x = i.x;
          jump.y = i.y;
        }
      }
      return;
    }
    if (e.code === "Escape") { if (performance.now() - freed < 400) return; if (g.photo) a.photo(false); else a.open(prefs.modal || "pause"); return; }
    const panel = e.code === "KeyG" && e.shiftKey ? "atlas" : e.code === "KeyC" || e.code === "Tab" ? "garage" : "";
    if (panel) {
      // Restricted activities hide these actions in Pause. Keyboard
      // shortcuts must follow the same rules as their menu buttons.
      if (prefs.modal === "pause") {
        const button = document.querySelector<HTMLButtonElement>(".pause .pause-" + panel);
        if (!button || button.disabled || !button.getClientRects().length) return;
      }
      return a.open(panel);
    }
    if (e.code === "KeyM") return a.sound();
    if (e.code === "KeyT" && e.shiftKey) return a.time();
    if (prefs.modal) return;
    if (e.code === "F2" && !g.photo && !g.paused) {
      e.preventDefault();
      prefs.quietRoam = !prefs.quietRoam;
      return;
    }
    if (e.code === "KeyE") a.action(); else if (e.code === "KeyV") a.view();
    else if (e.code === "KeyH") a.horn(true, "key"); else if (e.code === "KeyF") { if (g.mode === "drive") a.siren(); }
  });
  window.addEventListener("keyup", (e) => { if (e.code === "KeyH") a.horn(false, "key"); if (keys.delete(movement(e))) apply(); });
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", clear);

  // Look: drag with any button, or click once to lock the pointer.
  const SENS = 0.0024, TOUCH = 0.0052;
  let look = -1, thumb = -1, lx = 0, ly = 0, ox = 0, oy = 0, moved = 0, mine = false;
  // Touch identifiers and pointer IDs are different namespaces. Both
  // canvas gestures have the same target, so pair them at their origin.
  const contacts = new Map<number,number>();
  function reconcile(event: TouchEvent) {
    const active = Array.from(event.touches);
    const on = (button: HTMLElement) => active.some(t => button.contains(t.target as Node));
    for (const [key,pad] of pads) if (typeof pad.owner === "number" && !on(rolls.get(pad.owner)?.origin ?? pad.button)) {
      if (event.type === "touchcancel") cancelHold(pad.owner,key);
      if (key === "run") liftRun(event.type === "touchend");
      if (key === "jump" && event.type === "touchcancel" && !keys.has("Space")) cancelJump();
      setOwner(key,pad);
    }
    for (const [id,roll] of rolls) if (!on(roll.origin)) forget(id);
    for (const [id,tap] of pending) if (!on(tap.button)) pending.delete(id);
    const fingers = active.filter(t => t.target === canvas);
    for (const id of [thumb,look]) {
      if (id < 0) continue;
      if (!contacts.has(id)) {
        const x = id === thumb ? ox : lx, y = id === thumb ? oy : ly;
        const finger = fingers.find(t => Math.hypot(t.clientX-x,t.clientY-y)<3 &&
          t.identifier !== contacts.get(id===thumb ? look : thumb));
        if (finger) contacts.set(id,finger.identifier);
      }
      if (fingers.some(t => t.identifier === contacts.get(id))) continue;
      contacts.delete(id);
      if (id === thumb) { drop(event.type === "touchend"); apply(); }
      else look = -1;
    }
  }
  for (const name of ["touchstart","touchend","touchcancel"] as const)
    window.addEventListener(name,reconcile,{ capture:true, passive:true });
  const turn = (dx: number, dy: number, k: number) => { if (Math.abs(dx) + Math.abs(dy) >= 2) looked = true; i.lookX += dx * k; i.lookY += dy * k; };
  function drop(released = false) {
    if (!released) taps.stick(0);
    thumb = -1; touch.x = touch.y = 0;
    stick.classList.remove("on"); knob.style.transform = "";
  }
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    if (!live()) return;
    (document.activeElement as HTMLElement)?.blur?.();
    if (e.pointerType !== "mouse" && e.clientX < innerWidth * 0.45) {
      if (thumb >= 0) { contacts.delete(thumb); drop(); apply(); }
      taps.stick(0);
      thumb = e.pointerId; ox = e.clientX; oy = e.clientY;
      stick.style.setProperty("--stick-x", ox - 64 + "px");
      stick.style.setProperty("--stick-y", oy - 64 + "px");
      stick.classList.add("on");
    } else if (look < 0 || e.pointerType === "touch") {
      contacts.delete(look);
      look = e.pointerId; lx = e.clientX; ly = e.clientY; moved = 0;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId === thumb) {
      const R = Math.min(50, Math.max(36, Math.min(innerWidth, innerHeight) * .115));
      const dx = e.clientX - ox, dy = g.mode === "drive" ? 0 : e.clientY - oy, l = Math.hypot(dx, dy), k = l > R ? R / l : 1;
      knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
      // Keep fine corrections around centre even on a small screen, with
      // full steering still available at the edge of the thumb pad.
      const drive = g.mode === "drive", dead = drive ? 6 : 4;
      const n = Math.min(1, Math.max(0, (l - dead) / (R - dead)));
      const response = drive ? n * (.43 + .57 * n) : n;
      const u = l > 0 ? response / l : 0;
      touch.x = dx * u; touch.y = -dy * u; apply();
      if (drive) taps.stick(touch.x && i.x);
    } else if (e.pointerId === look && !document.pointerLockElement) {
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      if (live()) turn(dx, dy, e.pointerType === "mouse" ? SENS * 1.4 : TOUCH);
    }
  });
  function end(e: PointerEvent) {
    contacts.delete(e.pointerId);
    if (e.pointerId === thumb) { drop(e.type === "pointerup"); apply(); }
    if (e.pointerId !== look) return;
    look = -1;
    if (e.type === "pointerup" && e.pointerType === "mouse" && e.button === 0 && moved < 5 && live() && !g.portraitSpace && !document.pointerLockElement)
      try { (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not allowed here */ }
  }
  document.addEventListener("mousemove", (e) => { if (document.pointerLockElement === canvas && live() && Math.abs(e.movementX) < 400) turn(e.movementX, e.movementY, SENS); });
  g.releasePointer = () => {
    if (document.pointerLockElement !== canvas) return;
    mine = false;
    document.exitPointerLock?.();
  };
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement) { mine = true; return; }
    if (mine && live() && !g.photo && document.hasFocus()) { freed = performance.now(); a.open("pause"); } // Esc released the pointer.
    mine = false;
  });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (live()) i.zoom += Math.sign(e.deltaY); }, { passive: false });
  for (const e of ["gesturestart", "dblclick"]) document.addEventListener(e, (v) => v.preventDefault());
  g.on("photo", clear); g.on("mode", clear); g.on("pause", clear); g.on("teleport", clear);
  g.on("sheet", clear);
  window.addEventListener("pagehide", clear);
  window.addEventListener("orientationchange", clear);
  screen.orientation?.addEventListener("change", clear);
  return { apply, clear, live, bindHold, looked: () => looked };
}
