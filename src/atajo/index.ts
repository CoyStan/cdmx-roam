import type { Game, Place } from "../core/types";
import type { Mesh } from "three";
import type { Navigator } from "../core/navigation";
import { OPENING } from "../core/config";
import type { Car, Fleet } from "../drive/fleet";
import { drive } from "../drive/driving";
import { BAKERY_BAY as PARK } from "../world/orizaba";
import { el, tr, ICON } from "../ui/dom";
import { prefs, type Actions } from "../ui/state";
import type { Race } from "./race";
import { records } from "./records";
import "./invitation.css";

type Host = {
  busy(): boolean;
  clear(): void;
  cancelGlide(): void;
  closeModal(): void;
  dismissLuz(): void;
  enableGuidance(): void;
  prepareProp?: (mesh: Mesh) => void;
  prepare(p: Place, ready: () => void, fail: () => void): void;
  notify(s: string): void;
  actions: Actions;
};

export function installAtajo(g: Game, fleet: Fleet, nav: Navigator, host: Host) {
  const bay = fleet.kinds.deportivo.discs.map(({z,r})=>({
    x:PARK.x+Math.sin(PARK.heading)*z, z:PARK.z+Math.cos(PARK.heading)*z, r:r+.18,
  }));
  const ui = document.getElementById("ui")!, hud = ui.querySelector(".hud")!;
  const line = el("aj-line", "span"), detail = el("aj-detail", "small");
  const hotkey = el("aj-key", "kbd", "J"), art = el("aj-flag", "i");
  const invite = el("aj-invite", "button", art, el("", "span", line, detail), hotkey);
  const item = el("item aj-item", "button");
  const again = el("item aj-restart", "button");
  const quit = el("item aj-end", "button");
  const pause = ui.querySelector<HTMLElement>(".pause .menu .first")!;
  const wait = el("aj-wait", "button");
  wait.setAttribute("aria-live", "polite");
  const menu = el("aj-menu", "div", item, again, quit);
  for (const b of [invite, item, again, quit, wait]) b.type = "button";
  invite.hidden = wait.hidden = menu.hidden = true;
  pause.after(menu);
  hud.append(invite, wait);

  let run: Race | undefined, pending = false, ticket = 0;
  let loan: Car | undefined, loanSeen = false, lastNear = true, offered = 10, quiet = 0;
  let priorLock: Game["lock"];
  let disposed = false;
  let landmarks: ReturnType<typeof import("./landmarks").createLandmarks> | undefined;
  let loadingShops = false;
  function street(dt: number) {
    if (landmarks) return landmarks.update(dt);
    if (loadingShops || g.mode === "title") return;
    const {x,z} = g.focus;
    if ((x-1049)**2 + (z-1280)**2 > 400**2 && (x-1350)**2 + (z-1461)**2 > 400**2 &&
        (x-765)**2 + (z-1690)**2 > 500**2) return;
    loadingShops = true;
    void import("./landmarks").then(({ createLandmarks }) => {
      if (!disposed) landmarks = createLandmarks(g, host.prepareProp);
    }, () => { /* optional scenery, keep playing with a stale cached shell */ });
  }
  const active = () => !!run || pending;
  const canStart = () => !disposed && !active() && !host.busy() && !drive.step && !fleet.pilot &&
    (g.mode === "drive" || g.mode === "walk") && !g.photo &&
    // A visit owns its native dialog while Pause remains underneath.
    (prefs.modal ? prefs.modal === "pause" && !ui.querySelector("dialog[open]") : !g.paused);
  const gate: Game["lock"] = (event, detail) => {
    if (priorLock?.(event,detail)) return true;
    if (event === "teleport" && (detail as Place)?.id === "city-limit") {
      close();
      return false;
    }
    // A deliberate exit or vehicle swap in free drive returns the city.
    // Guard the short transfer while we don't yet have a driver.
    if (event === "action" || event === "vehicle" || event === "teleport") {
      if (pending) return true;
      close();
    }
    return false;
  };
  const actions = { restart, close, recover: () => run?.recover(), lead: () => run?.lead() };
  function offer(show: boolean) {
    if (invite.hidden === !show) return;
    invite.hidden = !show;
    ui.classList.toggle("atajo-offer",show);
  }
  function restrict(on: boolean) {
    ui.classList.toggle("atajo-on",on);
    if (on) {
      priorLock = g.lock;
      g.lock = gate;
    } else {
      if (g.lock === gate) g.lock = priorLock;
      priorLock = undefined;
    }
  }
  function close() {
    if (!active()) return;
    ++ticket;
    pending = false;
    wait.hidden = true;
    run?.dispose();
    run = undefined;
    quiet = 25;
    restrict(false);
    host.clear();
    if (prefs.modal === "pause") host.closeModal();
    sync();
  }
  function unavailable() {
    close();
    host.notify(tr("No llegó el deportivo. Prueba otra vez en Pausa.","Car unavailable. Try again from Pause."));
  }
  function restart() {
    if (!run || pending) return;
    host.closeModal();
    host.clear();
    run.restart();
  }
  // A rematch is usually synchronous. After a long wrong turn, wait
  // for road contacts before placing either car back in Roma.
  function transfer(p: Place, apply: () => boolean) {
    if (!run || pending) return;
    const token = ++ticket;
    pending = true;
    const fail = () => { if (ticket === token) unavailable(); };
    host.prepare(p, () => {
      if (ticket !== token || !run) return;
      wait.hidden = true;
      pending = false;
      host.clear();
      if (!apply()) fail();
    }, fail);
    wait.hidden = !pending;
  }
  function begin() {
    if (!canStart()) return;
    const token = ++ticket;
    pending = true;
    invitation = 0;
    restrict(true);
    offer(false);
    host.closeModal();
    host.clear();
    wait.hidden = false;
    wait.textContent = tr("A Querétaro y Orizaba  ×","To Querétaro & Orizaba  ×");
    const fail = () => { if (token === ticket) unavailable(); };
    void import("./race").then(({ grid, race }) => {
      if (token !== ticket) return;
      host.prepare(grid, () => {
        if (token !== ticket) return;
        host.dismissLuz();
        const car = loan && fleet.cars.has(loan) && !loan.own ? loan : undefined;
        run = race(g, fleet, nav, { ...host, transfer }, actions, car);
        if (!run) return fail();
        wait.hidden = true;
        pending = false;
        sync();
      }, fail);
    }).catch(fail);
  }

  function sync() {
    const es = g.lang === "es";
    const title = tr("¿Te sabes un atajo?", "Know a shortcut?");
    line.textContent = title;
    detail.textContent = tr("Reta a Luz en el deportivo", "Race Luz in the sports car");
    item.innerHTML = ICON.car;
    item.append(el("", "span", tr("Corre contra Luz en Roma","Race Luz in Roma")), el("", "kbd", "J"));
    again.textContent = es ? "Otra vuelta" : "Race again";
    quit.textContent = es ? "Seguir en paseo libre" : "Back to free roam";
    item.hidden = active();
    again.hidden = !run;
    quit.hidden = !active();
    menu.hidden = !active() && !canStart();
    if (prefs.modal === "pause" && pause.nextElementSibling !== menu) pause.after(menu);
    run?.refresh();
  }
  invite.onclick = () => { if (!invite.hidden && !g.paused) begin(); };
  item.onclick = () => { if (prefs.modal === "pause") begin(); };
  wait.onclick = quit.onclick = close;
  again.onclick = restart;
  host.actions.panel("pause",open => { if (open) sync(); });
  g.on("lang",sync);
  g.on("mode",()=> { offer(false); });
  sync();
  function park() {
    if (loan && !fleet.cars.has(loan)) loan = undefined;
    const d = Math.hypot(g.focus.x-OPENING.x,g.focus.z-OPENING.z);
    if (d > 135 && loan && !loan.own) {
      fleet.remove(loan);
      loan = undefined;
    }
    if (loan?.own) loanSeen = true;
    if (loan || loanSeen || g.mode !== "walk" || d > 65 || !canStart()) return;
    // A queue in the adjacent lane can sit beside a perfectly open bay.
    for (const c of fleet.cars) {
      if (Math.abs(c.x-PARK.x)>16 || Math.abs(c.z-PARK.z)>16) continue;
      for (const p of bay) if (c.reach(p.x,p.z) < p.r) return;
    }
    loan = fleet.add("deportivo","parked",["#27343f",.81]) ?? undefined;
    if (!loan) return;
    Object.assign(loan, PARK);
    loan.tag = "post";
    loan.y = g.collider.floor(PARK.x,PARK.z,.15);
    loan.dirty = true;
  }
  // A rider leaving the delivery can be blocks away from the bakery.
  // Give a first-timer the same optional invitation at that stop. Never
  // bring it back at a traffic light or interrupt a destination they chose.
  let invitation = 0;
  function freeRoam() {
    if (!records("avenue").best() && !records("cut").best()) invitation = 9;
  }
  let check = 0;
  return {
    active, begin, canStart, freeRoam, radar: () => run?.radar,
    key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented ||
          (e.target as HTMLElement)?.matches?.("input, textarea, select, [contenteditable]")) return;
      // Leave labelled movement to the controller (e.g. W on KeyZ).
      if (/^[wasd]$/i.test(e.key)) return;
      if (e.code === "KeyJ" && canStart()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) begin();
        return;
      }
      if (!active() || ["Escape","KeyM","KeyV"].includes(e.code)) return;
      // Passport captures L even in Pause and would replace the race menu.
      if (e.code === "KeyL" || e.key === "l" || e.key === "L") {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (g.paused) return;
      if (e.code === "Tab") { e.stopImmediatePropagation(); return; }
      if (!["KeyQ","KeyR","KeyZ","KeyB","KeyC","KeyP","KeyG","KeyN","KeyT"].includes(e.code)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === "KeyQ") close();
      if (e.code === "KeyR") restart();
      if (e.code === "KeyZ") run?.recover();
      if (e.code === "KeyB") run?.lead();
    },
    update(dt:number) {
      street(dt);
      if (run) return run.update(dt);
      if (pending || g.mode === "title" || g.paused) return;
      quiet -= dt;
      if ((check -= dt) <= 0) { check = .35; park(); }
      const near = Math.hypot(g.focus.x - OPENING.x, g.focus.z - OPENING.z) < 14;
      // The first visit is for exploring. Only invite on a return to the bakery.
      if (near && !lastNear) offered = 0;
      lastNear = near;
      const bakery = near && g.mode === "walk" && g.speed < 2.5 && offered < 10;
      const driving = g.mode === "drive";
      if (invitation > 0) {
        invitation = g.speed > (driving ? 1 : 2.5) || g.vehicle === "deportivo" ||
          nav.snapshot.destination || g.photo || host.busy() ? 0 : Math.max(0, invitation - dt);
      }
      const show = (bakery || invitation > 0) && !g.pursuit && quiet <= 0 && !prefs.modal && !prefs.quietRoam &&
        !nav.snapshot.destination && canStart();
      if (show && bakery) offered += dt;
      offer(show);
    },
    dispose() {
      disposed = true;
      close();
      landmarks?.dispose();
      if (loan && !loan.own) fleet.remove(loan);
      menu.remove(); invite.remove(); wait.remove();
    },
  };
}
