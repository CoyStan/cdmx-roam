import { Vector3 } from "three";
import type { Game } from "../../core/types";
import { drawings, tile } from "./glaze";
import { best, stops, type Point, type puzzle, type save } from "./route";
import "./mosaic.css";

type Board = ReturnType<typeof puzzle>;
type Actions = {
  begin(): void; cancel(): void; aim(): void; inspect(): void;
  turn(i: number): void; hint(): void; reset(): void; back(): void; next(): void;
};

export function createHud(g: Game, actions: Actions) {
  const tr = (es: string, en: string) => g.lang === "es" ? es : en;
  const root = document.querySelector<HTMLElement>("#ui")!;
  const hud = document.createElement("div"), card = document.createElement("dialog");
  hud.className = "mosaic-hud";
  card.className = "mosaic-card";
  card.setAttribute("aria-labelledby", "mosaic-title");
  card.oncancel = e => { e.preventDefault(); actions.back(); };
  root.classList.add("mosaic-active");
  root.append(card);
  root.querySelector(".hud")!.append(hud);
  hud.innerHTML = `<div class="mo-guide">
    <button type="button" class="mo-aim"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 1L30 30L16 23L2 30Z"/></svg><span></span></button>
    <div role="status"></div></div>
    <span class="mo-mark" aria-hidden="true"></span><button type="button" class="mo-open"></button>`;
  const aim = hud.querySelector<HTMLButtonElement>(".mo-aim")!, arrow = aim.querySelector("svg")!;
  const distance = aim.querySelector("span")!, mark = hud.querySelector<HTMLElement>(".mo-mark")!;
  const open = hud.querySelector<HTMLButtonElement>(".mo-open")!, copy = hud.querySelector('[role="status"]')!;
  aim.onclick = () => { aim.blur(); actions.aim(); };
  open.onclick = () => { open.blur(); actions.inspect(); };
  const view = new Vector3(), project = new Vector3();
  const record = () => {
    const score = best();
    return score ? tr("Récord local", "Local best") + " · " + score + " pts" : tr("Récord en este dispositivo", "Best score on this device");
  };

  function close() {
    if (!card.open) return;
    card.close();
    g.paused = false;
    g.emit("pause", false);
  }
  function dialog(tag: string, title: string, art: string, body: string) {
    hud.hidden = true;
    card.lang = g.lang;
    card.innerHTML = `${drawings}
      <section><header>${tag}</header><h2 id="mosaic-title">${title}</h2>${art}</section>
      <div class="mo-copy">${body}<footer></footer></div>`;
    if (!card.open) {
      g.paused = true;
      g.emit("pause", true);
      if (document.pointerLockElement) document.exitPointerLock();
      card.showModal();
    }
    card.scrollTop = 0;
  }
  function button(label: string, action: () => void, primary = false) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.classList.toggle("mo-primary", primary);
    card.querySelector("footer")!.append(b);
    b.onclick = action;
    return b;
  }
  // HUD taps are delegated on pointerup. A later compatibility click must
  // not rotate a newly revealed piece (or start the next walk).
  let pressed: EventTarget | null = null;
  card.onpointerdown = e => { pressed = (e.target as Element).closest("button"); };
  card.onpointercancel = () => { pressed = null; };
  card.addEventListener("click", e => {
    if (e.detail && pressed !== (e.target as Element).closest("button")) e.stopPropagation();
    pressed = null;
  }, true);

  function summary(phase: "intro" | "travel" | "error" | "won", points: number, result?: ReturnType<typeof save>) {
    const intro = phase === "intro", won = phase === "won";
    const title = intro ? tr("Mosaico de Coyoacán", "Coyoacán mosaic")
      : won ? tr("¡Quedó precioso!", "What a beauty!")
      : phase === "travel" ? tr("Rumbo al jardín…", "Off to the garden…")
      : tr("No pudimos llegar", "Couldn’t get there");
    const art = intro || won ? `<div class="${won ? "mo-mural" : "mo-samples"}">${tile(0)}${tile(1)}${tile(2)}</div>` : "";
    const body = intro
      ? `<p>${tr("Soy Inés, azulejera. ¿Me ayudas a terminar mi mosaico? Sigue la flecha a pie y gira las piezas en cada parada.",
        "I’m Inés, a tile maker. Help me finish my mosaic! Follow the arrow on foot and turn the pieces at each stop.")}</p>
        <small>${tr("Sin reloj. 100 por diseño. +50 sin pistas ni giros de más. Reiniciar tras girar anula el bono.",
          "No timer. 100 per design. +50 for no hints or extra turns. Resetting after a turn costs the bonus.")}</small><strong>${record()}</strong>`
      : won ? `<p>${tr("“Ya tengo los dos jardines en una sola pieza.”", "“Both gardens in one piece. Just what I wanted.”")} · Inés</p>
          <strong class="mo-score">${points} pts</strong><small>${result?.record ? tr("¡Nuevo récord local!", "New local best!") : record()}
          ${result?.persisted === false ? tr(" · Solo esta sesión", " · This session only") : ""}</small>`
      : `<p>${phase === "travel" ? "Jardín Centenario · Coyoacán" : tr("Prueba otra vez cuando cargue la plaza.", "Try again when the plaza loads.")}</p>`;
    dialog(won ? tr("Hecho en Coyoacán", "Made in Coyoacán") : tr("Taller de Inés", "Inés’ tile studio"), title, art, body);
    if (phase !== "travel") button(intro ? tr("Ir al jardín", "Go to the garden") :
      won ? tr("Otro mosaico", "Play again") : tr("Reintentar", "Retry"), actions.begin, true);
    button(tr("Volver a la calle", "Back to the street"), actions.cancel);
    card.querySelector("button")!.focus({ preventScroll: true });
  }

  function sync(p: Board) {
    const buttons = card.querySelectorAll<HTMLButtonElement>(".mo-board button");
    let matched = 0;
    buttons.forEach((b, i) => {
      const turns = p.turns[i], count = (4 - turns % 4) % 4;
      if (!count) matched++;
      b.querySelector("svg")!.style.transform = `rotate(${turns * 90}deg)`;
      b.setAttribute("aria-label", tr("Girar pieza ", "Turn piece ") + (i + 1) +
        (p.guided ? count ? tr(", giros pendientes ", ", turns left ") + count : tr(", lista", ", in place") : ""));
    });
    const i = p.turns.findIndex(n => n % 4);
    const hint = card.querySelector<HTMLElement>(".mo-hint")!;
    hint.hidden = !p.guided;
    const status = card.querySelector<HTMLElement>(".mo-state")!;
    status.textContent = matched + tr(" de 4 en su lugar", " of 4 in place");
    if (p.guided && i >= 0) {
      const n = 4 - p.turns[i] % 4;
      status.textContent = tr("Pieza ", "Piece ") + (i + 1) + " · " + n +
        (n === 1 ? tr(" giro", " turn") : tr(" giros", " turns")) + " ↻";
    }
  }
  function board(index: number, p: Board) {
    const [name, , detail, title] = stops[index][g.lang];
    const tag = (index + 1) + " / 3 · " + name;
    if (p.solved) {
      dialog(tag, title, `<div class="mo-done">${tile(index)}</div>`,
        `<strong>+${p.points} pts</strong><p>${index === 0 ? tr("“¡Ya entró el sol! Falta el agua.”", "“There’s our sun! Now for the water.”")
          : tr("“¡Hasta parece que aúllan! Vamos al quiosco.”", "“I can almost hear them howl! On to the bandstand.”")}</p>`);
      button(tr("Seguir a pie", "Keep walking"), actions.next, true).focus({ preventScroll: true });
      return;
    }
    const pieces = p.turns.map((_, i) =>
      `<button type="button">${tile(index, i)}<kbd>${i + 1}</kbd></button>`).join("");
    dialog(tag, title, `<div class="mo-board">${pieces}</div>`,
      `<p>${detail}</p><small>${tr("Toca una pieza o pulsa 1–4 para girarla ↻", "Tap a piece or press 1–4 to turn it ↻")}</small>
        <div class="mo-help"><span class="mo-hint">${tile(index)}</span><strong class="mo-state" role="status"></strong></div>`);
    card.querySelectorAll<HTMLButtonElement>(".mo-board button").forEach((b, i) => { b.onclick = () => actions.turn(i); });
    button(tr("Pista", "Hint"), actions.hint).className = "mo-tip";
    button(tr("Reiniciar", "Reset"), actions.reset);
    button(tr("Mirar de nuevo", "Look again"), actions.back);
    sync(p);
    card.querySelector("button")!.focus({ preventScroll: true });
  }

  return {
    summary, board, sync,
    walk(index: number, near: boolean, looking: boolean) {
      close();
      hud.hidden = false;
      hud.lang = g.lang;
      const [name, clue, detail] = stops[index][g.lang];
      const align = tr("Orientar vista", "Face target");
      aim.title = align + " (F)";
      aim.setAttribute("aria-label", aim.title);
      copy.innerHTML = `<small>${index + 1} / 3 · ${index === 1 ? "Jardín Centenario" : "Jardín Hidalgo"}</small>
        <strong>${name}</strong><span>${looking ? detail : near ? clue : tr("Toca la flecha o pulsa F para orientarte.", "Tap the arrow or press F to face the path.")}</span>`;
      open.hidden = !near;
      open.innerHTML = (looking ? tr("Armar azulejo", "Piece it together") : tr("Mirar de cerca", "Look closer")) + " <kbd>↵</kbd>";
    },
    guide(target: Point, near: boolean) {
      const dx = target.x - g.focus.x, dz = target.z - g.focus.z;
      g.camera.getWorldDirection(view);
      const delta = Math.atan2(view.x, view.z) - Math.atan2(dx, dz);
      arrow.style.transform = "rotate(" + delta.toFixed(3) + "rad)";
      const label = near ? tr("Mirar", "Look") : Math.round(Math.hypot(dx, dz)) + " m";
      if (distance.textContent !== label) distance.textContent = label;
      mark.hidden = true;
      if (near) return;
      project.set(target.x, 2.5, target.z).project(g.camera);
      if (project.z > 1 || project.z < -1 || Math.abs(project.x) > .91 || Math.abs(project.y) > .66) return;
      mark.style.left = (50 + project.x * 50).toFixed(2) + "%";
      mark.style.top = (50 - project.y * 50).toFixed(2) + "%";
      mark.hidden = false;
    },
    dispose() {
      close();
      card.remove();
      hud.remove();
      root.classList.remove("mosaic-active");
    },
  };
}
