import { visitLight } from "../../sky/atmosphere";
import { env } from "../../core/env";
import type { Game } from "../../core/types";
import { el, ICON } from "../../ui/dom";
import type { Visit, VisitFactory } from "./types";
import "./host.css";

export type VisitSite = {
  id: string; es: string; en: string;
  load(): Promise<{ createVisit: VisitFactory }>;
};

type Options = { busy(): boolean; sites: readonly VisitSite[] };

function button(cls: string) {
  const b = el(cls, "button");
  b.type = "button";
  return b;
}

/** Pause stays open behind the native dialog. Only the visit owns the frame,
 * including while a module is loading or the player is deciding to retry. */
export function createVisits(g: Game, options: Options) {
  const menu = document.querySelector<HTMLElement>("#ui .pause .menu")!;
  const sheet = menu.closest<HTMLElement>(".sheet")!;
  const panel = menu.closest<HTMLElement>(".pause")!;
  const summary = el("", "summary"), note = el("", "p");
  note.setAttribute("role", "status");
  const list = el("visits-menu", "details", summary, note);
  const lifetime = new AbortController();
  const tr = (es: string, en: string) => g.lang === "en" ? en : es;
  const entries = options.sites.map(site => {
    const b = button("item");
    b.dataset.visit = site.id;
    b.setAttribute("aria-haspopup", "dialog");
    b.addEventListener("click", () => open(site, b), { signal: lifetime.signal });
    list.append(b);
    return b;
  });
  function labels() {
    // The menu names the neighborhoods. The buttons keep the full visit titles.
    summary.textContent = options.sites.map(site => site[g.lang].split(" · ", 1)[0]).join(tr(" y ", " & "));
    note.textContent = tr("Fuera del mapa. Al salir, vuelves aquí.", "Off the map. You’ll come back to this spot.");
    entries.forEach((b, i) => { b.textContent = options.sites[i][g.lang]; });
  }
  labels();
  // The UI updates <html lang> synchronously. Game.on has no unsubscribe.
  const observer = new MutationObserver(labels);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  observer.observe(sheet, { attributes: true, attributeFilter: ["hidden"] });
  list.addEventListener("toggle", labels, { signal: lifetime.signal });
  if (entries.length) menu.append(list);

  let current: { close(): void; draw(dt: number): void } | undefined;
  const available = () => g.paused && !sheet.hidden && !g.photo && g.mode !== "title" && !options.busy();
  function open(site: VisitSite, opener: HTMLButtonElement) {
    if (current || lifetime.signal.aborted) return;
    if (!available()) {
      note.textContent = tr("Vuelve al modo libre en tercera persona para hacer una visita.",
        "Return to free roam in third person to start a visit.");
      return;
    }
    // A prior eligibility notice can change the height of the menu.
    const scroll = panel.scrollTop;
    labels();
    const events = new AbortController(), { signal } = events;
    const back = button("visits-back"), retry = button("visits-retry");
    back.innerHTML = ICON.back;
    back.append(tr("Pausa", "Pause"));
    back.setAttribute("aria-label", tr("Volver a Pausa", "Back to Pause"));
    back.setAttribute("aria-keyshortcuts", "Escape");
    retry.textContent = tr("Reintentar", "Retry");
    const title = el("", "h2", site[g.lang]);
    title.id = "visits-title";
    const bar = el("visits-bar", "header", back, title);
    const message = el("", "p");
    message.setAttribute("role", "status");
    const status = el("visits-status", "div", message, retry);
    const dialog = el("visits-host", "dialog", bar, status);
    dialog.setAttribute("aria-labelledby", title.id);
    let attempt: AbortController | undefined, view: Visit | undefined;
    let controls: HTMLElement | undefined, clock = env.uTime.value;
    const light = visitLight(g.time), previousSun = env.uSunDir.value.clone();

    function unload() {
      const old = view;
      view = undefined;
      attempt?.abort();
      controls?.remove();
      controls = undefined;
      try { old?.release(); } catch (error) { console.warn("Visit release", error); }
      try { old?.dispose(); } catch (error) { console.warn("Visit disposal", error); }
    }
    function close() {
      if (signal.aborted) return;
      events.abort();
      unload();
      dialog.close();
      dialog.remove();
      current = undefined;
      if (opener.isConnected && !sheet.hidden) {
        opener.focus({ preventScroll: true });
        panel.scrollTop = scroll;
      }
    }
    function fail(error: unknown) {
      if (signal.aborted) return;
      console.warn("Visit", site.id, error);
      unload();
      status.hidden = retry.hidden = false;
      message.textContent = tr("No se pudo abrir la visita.", "Couldn’t open the visit.");
      retry.focus({ preventScroll: true });
    }
    function resize() {
      view?.resize(innerWidth, innerHeight);
    }
    async function load() {
      if (!available()) return close();
      attempt = new AbortController();
      const loading = attempt.signal;
      retry.hidden = true;
      message.textContent = tr("Abriendo la visita…", "Opening visit…");
      back.focus({ preventScroll: true });
      try {
        const { createVisit } = await site.load();
        if (loading.aborted) return;
        if (!dialog.open || !available()) return close();
        controls = el("visits-controls");
        dialog.append(controls);
        const created = createVisit({ lang: g.lang, time: g.time, mobile: g.quality.mobile, controls, signal: loading });
        if (loading.aborted) return created.dispose();
        view = created;
        resize();
        status.hidden = true;
      } catch (error) {
        if (!loading.aborted) fail(error);
      }
    }

    function key(e: KeyboardEvent) {
      e.stopImmediatePropagation();
      if (e.key === "Escape" || e.code === "Escape") {
        e.preventDefault();
        if (e.type === "keydown" && !e.repeat) close();
        return;
      }
      if (e.key === "Tab" || e.code === "Tab") {
        e.preventDefault();
        if (e.type === "keyup") return;
        const items = [...dialog.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, summary, [tabindex]")]
          .filter(b => b.tabIndex >= 0 && !b.matches(":disabled") && !b.closest("[inert]") &&
            b.getClientRects().length && getComputedStyle(b).visibility === "visible");
        const i = items.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
        items[next]?.focus();
        return;
      }
      if ((e.key === "Enter" || e.key === " " || e.code === "Space") && e.target instanceof HTMLButtonElement) {
        if (e.repeat) e.preventDefault();
        return; // Preserve native activation, including Space on keyup.
      }
      try { view?.key?.(e); } catch (error) { fail(error); }
    }
    function release() {
      try { view?.release(); } catch (error) { fail(error); }
    }
    function resized() {
      release();
      try { resize(); } catch (error) { fail(error); }
    }

    function drawScene(dt: number) {
      if (!available()) return close();
      if (!view || document.hidden || g.renderer.getContext().isContextLost()) return;
      const { renderer } = g, { scene, camera } = view;
      const time = env.uTime.value, clear = renderer.autoClear, shadows = renderer.shadowMap.needsUpdate;
      const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
      const { environment, environmentIntensity } = scene;
      const night = env.uNight.value, exposure = renderer.toneMappingExposure;
      previousSun.copy(env.uSunDir.value);
      try {
        env.uTime.value = clock += dt;
        env.uNight.value = light.night;
        env.uSunDir.value.copy(light.sun);
        renderer.toneMappingExposure = light.exposure;
        view.update(dt);
        // Borrow the paused sky only for this draw. Never hand it to site cleanup.
        if (!environment) {
          scene.environment = g.scene.environment;
          scene.environmentIntensity = light.envI;
        }
        renderer.info.reset();
        renderer.autoClear = true;
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
      } finally {
        env.uTime.value = time;
        env.uNight.value = night;
        env.uSunDir.value.copy(previousSun);
        renderer.toneMappingExposure = exposure;
        scene.environment = environment;
        scene.environmentIntensity = environmentIntensity;
        renderer.autoClear = clear;
        renderer.shadowMap.needsUpdate = shadows;
        if (target) renderer.setRenderTarget(target, face, mip);
      }
    }

    current = {
      close,
      draw(dt) {
        try { drawScene(dt); } catch (error) { fail(error); }
      },
    };
    back.addEventListener("click", e => { e.stopPropagation(); close(); }, { signal });
    retry.addEventListener("click", () => { if (!retry.hidden) void load(); }, { signal });
    dialog.addEventListener("cancel", e => { e.preventDefault(); close(); }, { signal });
    dialog.addEventListener("close", close, { signal });
    for (const name of ["keydown", "keyup"] as const) window.addEventListener(name, key, { capture: true, signal });
    // Native modality also covers children added later. Guard scripted clicks
    // on Pause and captured pointers that started outside the dialog.
    for (const name of ["click", "pointerdown", "pointerup", "pointermove", "touchend", "wheel"]) {
      window.addEventListener(name, e => {
        if (e.target instanceof Node && !dialog.contains(e.target)) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      }, { capture: true, passive: false, signal });
      dialog.addEventListener(name, e => e.stopPropagation(), { signal });
    }
    window.addEventListener("blur", release, { signal });
    window.addEventListener("resize", resized, { signal });
    document.addEventListener("visibilitychange", release, { signal });
    g.renderer.domElement.addEventListener("webglcontextlost", release, { signal });
    g.renderer.domElement.addEventListener("webglcontextrestored", resized, { signal });
    menu.closest("#ui")!.append(dialog);
    dialog.showModal();
    void load();
  }

  return {
    active: () => !!current,
    render(dt: number) {
      if (!current) return false;
      current.draw(dt);
      return true;
    },
    dispose() {
      lifetime.abort();
      observer.disconnect();
      current?.close();
      list.remove();
    },
  };
}
