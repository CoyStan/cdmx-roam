import { Vector3 } from "three";
import type { Game, Place } from "../../core/types";
import type { WalkOptions } from "../walk";
import { MOSAIC_START } from "./index";
import { createHud } from "./hud";
import { puzzle, save, stops, type Point } from "./route";

type Phase = "intro" | "travel" | "error" | "walk" | "board" | "won" | "closed";

export function openMosaic(g: Game, options: WalkOptions, cancel: () => void) {
  const view = new Vector3();
  const hud = createHud(g, { begin, cancel, aim, inspect, turn, hint, reset, back, next });
  const distance = (p: Point) => Math.hypot(p.x - g.focus.x, p.z - g.focus.z);
  const unavailable = () => g.mode !== "walk" || g.photo || options.busy?.();
  let phase: Phase = "intro", lang = g.lang, trip = 0, permit: Place | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let index = 0, corner = 0, points = 0, redraw = 0, near = false, looking = false, restore = false;
  let x = 0, z = 0, board: ReturnType<typeof puzzle>, result: ReturnType<typeof save> | undefined;

  function show() {
    if (phase === "closed") return;
    if (phase === "walk") {
      hud.walk(index, near, looking);
      redraw = 0;
    } else if (phase === "board") hud.board(index, board);
    else hud.summary(phase, points, result);
  }

  function begin() {
    if (phase !== "intro" && phase !== "error" && phase !== "won") return;
    if (unavailable()) return cancel();
    phase = "travel";
    show();
    const ticket = ++trip;
    function fail() {
      if (phase !== "travel" || trip !== ticket) return;
      clearTimeout(timer);
      phase = "error";
      show();
    }
    function jump(p: Place) {
      if (phase !== "travel" || trip !== ticket) return;
      if (unavailable()) return cancel();
      if (!(Math.hypot(p.x - MOSAIC_START.x, p.z - MOSAIC_START.z) <= 2)) return fail();
      // The host preloads collision. Open the travel lock for this object only.
      permit = { ...MOSAIC_START };
      try { g.emit("teleport", permit); } finally { permit = undefined; }
    }
    timer = setTimeout(fail, 20000);
    try {
      if (options.prepare) options.prepare(MOSAIC_START, jump, fail);
      else jump(MOSAIC_START);
    } catch { fail(); }
  }

  function arrived(p: Place) {
    // City-limit recovery and pending trips from another activity can still
    // reach the event bus. Neither can deliver the player to a puzzle.
    if (phase !== "travel" || p?.id !== MOSAIC_START.id) return cancel();
    clearTimeout(timer);
    if (!(distance(MOSAIC_START) <= 3) || unavailable()) {
      phase = "error";
      return show();
    }
    result = undefined;
    index = points = 0;
    x = g.focus.x; z = g.focus.z;
    startLeg();
  }
  function startLeg() {
    corner = 0;
    near = false;
    board = puzzle(index);
    phase = "walk";
    show();
    update(0);
  }
  function target() {
    const stop = stops[index];
    return near ? stop.look : stop.via[corner] ?? stop.at;
  }
  function leaveView() {
    if (restore && g.firstPerson) {
      g.firstPerson = false;
      g.emit("view", false);
    }
    restore = looking = false;
  }
  function valid() {
    // Sample every simulation step, even when the compass isn't redrawn.
    // At 7.2 m/s and a 50 ms step, leave room for contact corrections.
    if (unavailable() || !(Math.hypot(x - g.focus.x, z - g.focus.z) <= 2.5)) {
      cancel();
      return false;
    }
    return true;
  }
  function update(dt: number) {
    if (phase !== "walk" || g.paused || document.hidden || !Number.isFinite(dt) || dt < 0 || !valid()) return;
    x = g.focus.x; z = g.focus.z;
    const stop = stops[index], d = distance(stop.at);
    // No need to backtrack for a turn if the player took another path.
    while (corner < stop.via.length) {
      const p = stop.via[corner];
      if (distance(p) > 5 && d > Math.hypot(p.x - stop.at.x, p.z - stop.at.z) - 2) break;
      corner++;
      redraw = 0;
    }
    if (near !== (d <= (near ? 6.5 : 5))) {
      near = !near;
      if (!near) leaveView();
      show();
    }
    if ((redraw -= dt) <= 0) {
      redraw = .075;
      hud.guide(target(), near);
    }
  }

  // The compass is a one-shot look input. Walking, turning and collision
  // remain with the host, including after a player chooses to look closer.
  function aim() {
    if (phase !== "walk" || g.paused || !valid()) return;
    const p = target();
    g.camera.getWorldDirection(view);
    const yaw = Math.atan2(view.x, view.z) - Math.atan2(p.x - g.focus.x, p.z - g.focus.z);
    const pitch = near ? Math.atan2(stops[index].look.y - g.focus.y - 1.6, distance(p)) : .03;
    g.input.lookX = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    g.input.lookY = Math.asin(view.y) - pitch;
    if (near && !looking) {
      looking = true;
      restore = !g.firstPerson;
      if (restore) { g.firstPerson = true; g.emit("view", true); }
      show();
    }
  }
  function inspect() {
    if (phase !== "walk" || g.paused || !valid()) return;
    if (!near || !looking) return aim();
    if (distance(stops[index].at) > 6.5) return;
    phase = "board";
    show();
  }
  function playing() {
    return phase === "board" && !board.solved && valid() && distance(stops[index].at) <= 6.5;
  }
  function turn(i: number) {
    if (!playing()) return;
    board.turn(i);
    if (!board.solved) return hud.sync(board);
    points += board.points;
    leaveView();
    if (index === stops.length - 1) {
      phase = "won";
      result = save(points);
    }
    show();
  }
  function hint() {
    if (!playing()) return;
    board.hint();
    hud.sync(board);
  }
  function reset() {
    if (!playing()) return;
    board.reset();
    hud.sync(board);
  }
  function next() {
    if (phase !== "board" || !board.solved || !valid()) return;
    index++;
    startLeg();
    aim();
  }
  function back() {
    if (phase !== "board") return cancel();
    if (board.solved) return next();
    phase = "walk";
    show();
    update(0);
  }

  show();
  return {
    update, arrived,
    allows: (detail: unknown) => !!permit && detail === permit,
    key(e: KeyboardEvent) {
      if (phase === "walk") {
        if (g.paused || !["KeyF", "Enter", "NumpadEnter"].includes(e.code)) return false;
        if (!e.repeat) e.code === "KeyF" ? aim() : inspect();
        return true;
      }
      if (e.code === "Escape") { if (!e.repeat) back(); return true; }
      if (phase === "board" && /^(Digit|Numpad)[1-4]$/.test(e.code)) {
        if (!e.repeat) turn(Number(e.code.slice(-1)) - 1);
        return true;
      }
      // Keep native focus traversal and button activation inside the dialog.
      e.stopImmediatePropagation();
      return e.repeat && (e.code === "Enter" || e.code === "Space");
    },
    refresh() {
      if (lang === g.lang) return;
      lang = g.lang;
      show();
    },
    dispose() {
      phase = "closed";
      clearTimeout(timer);
      leaveView();
      hud.dispose();
    },
  };
}
