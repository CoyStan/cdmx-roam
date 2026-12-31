import type { Navigator } from "../../core/navigation";
import type { Game, Place } from "../../core/types";
import { prefs } from "../../ui/state";
import { reducedMotion } from "../../core/camera/boom";
import { el } from "../../ui/dom";
import type { createSweep } from "../barrido/chapter";
import { capture } from "../camera";
import { createShiftSound } from "../sound";
import { assign, exhibit, prints, readBook, readPrint, submit } from "./book";
import type { Entry, PortfolioHost } from "./bridge";
import { jobs, type JobId } from "./copy";
import { createJournal } from "./journal";
import { locations } from "./locations";
import { createShoot } from "./shoot";
import { createFinder, type Command, type View } from "./view";
import { createCourier } from "./courier";
import { readWallet } from "./wallet";
import { createMondayMenu, names } from "../monday/menu";
import { errands } from "./deliveries";
import { nextBlue } from "../azul/save";
import { nextFamily } from "../visita/save";
import { nextPie } from "../pie/save";
import { nextAguas } from "../aguas/save";
import { isRibbon, nextLeg } from "../mono/save";
import { refreshMarket } from "../aguas/after";
import { readResidency } from "../monday/save";

export function createAssignments(g: Game, nav: Navigator, host: PortfolioHost, panel: HTMLElement,
  open: () => void, refresh: () => void) {
  let run: ReturnType<typeof start> | undefined;
  let ride: ReturnType<typeof createCourier> | undefined;
  let sweep:ReturnType<typeof createSweep>|undefined, request=0;
  const framing = () => !!run && run.view.phase !== "trip" || !!monday.run()?.framing() || !!sweep?.framing();
  function endSweep(book=false) {
    sweep?.dispose();
    sweep=undefined;
    if (book) open();
  }
  function sweepOptions() {
    sweep?.pause();
    const en=g.lang==="en";
    const resume=el("first","button",en?"Resume":"Continuar");
    const leave=el("","button",en?"Free roam":"Paseo libre");
    leave.dataset.br="leave";
    resume.onclick=()=>{ if (prefs.modal==="portfolio") host.actions.open("portfolio"); };
    leave.onclick=()=>{
      if (prefs.modal!=="portfolio") return;
      host.actions.open("portfolio");
      endSweep();
    };
    panel.replaceChildren(el("br-options","section",
      el("","h2",en?"The panning shot":"El barrido"),resume,leave));
  }
  async function startSweep() {
    const ticket=++request;
    const en=g.lang==="en";
    const close=el("first","button",en?"Cancel":"Cancelar");
    close.onclick=()=>{ if (prefs.modal==="portfolio") host.actions.open("portfolio"); };
    const note=el("","p",en?"Getting the camera…":"Preparando la cámara…");
    panel.replaceChildren(el("br-options","section",note,close));
    try {
      const { createSweep }=await import("../barrido/chapter");
      if (request!==ticket || prefs.modal!=="portfolio") return;
      host.actions.open("portfolio");
      sweep=createSweep(g,nav,host,open,endSweep);
      sweep.begin();
    } catch {
      if (ticket===request) note.textContent=en?"Couldn’t open the camera. Try again from First shift.":
        "No se pudo abrir la cámara. Inténtalo desde Primer turno.";
      else if (sweep) {
        endSweep();
        host.notify(en?"Couldn’t start the ride.":"No se pudo iniciar el paseo.");
      }
    }
  }
  function backToBook() { journal.draw(readBook().pages.studio ? "studio" : "vera"); }
  const monday = createMondayMenu(g,nav,host,panel,open,backToBook,()=>{
    if (!run && !ride && !monday.active() && assign("tere")) run=start("tere",true);
  });
  const journal = createJournal(g,panel,() => ride?.options() ?? (run && { id: run.view.id, framing: framing() }), (choice,id) => {
    if (prefs.modal !== "portfolio") return;
    if (choice==="upstairs") {
      if (run || ride || monday.active() || !readBook().pages.studio || !readResidency().key) return;
      journal.close();
      monday.upstairs();
      return;
    }
    if (choice==="aguas" || choice==="mono" || choice==="cafe") {
      journal.close();
      monday.draw(choice==="cafe"?"cafe":choice==="mono"?nextLeg():nextAguas());
      return;
    }
    if (choice==="cine" || choice === "monday" || choice === "azul" || choice === "visita" || choice==="finish" || choice==="pie") {
      journal.close();
      monday.draw(choice==="cine" ? "cine" : choice==="pie" ? nextPie() : choice === "azul" ? nextBlue() :
        choice === "visita" ? nextFamily() : choice==="finish" ? "finish" : undefined);
      return;
    }
    if (choice === "guide") {
      ride?.toggleGuide();
      journal.draw(id);
      panel.querySelector<HTMLElement>('[data-task="guide"]')?.focus();
      return;
    }
    host.actions.open("portfolio");
    if (choice === "close") return;
    if (ride) {
      if (choice === "leave") endRide();
      return;
    }
    if (choice === "leave") return end();
    if (choice === "summon" && !run && readWallet().owned) {
      refresh();
      g.emit("vehicle","moto");
      return;
    }
    if (choice === "ride" && !run && (id === "lola" || id === "studio")) {
      const source = id === "lola" ? "vera" : "tere";
      if (!readBook().pages[source] || !assign(id)) return;
      ride = createCourier(g,nav,host,id,open,endRide);
      ride.begin();
      return;
    }
    if (!run && assign(id)) run = start(id);
    if (run?.view.id === id && choice === "near") run.act("near");
  }, refresh,()=>host.completed());
  // One listener per controller, never one per repeat or attempted trip.
  g.on("teleport", (place: Place) => { run?.arrived(place); ride?.arrived(place); sweep?.arrived(place); });
  g.on("pause", (on:boolean)=>{if (on) sweep?.pause();});
  g.on("crash",(impact:number) => ride?.bump(impact));

  function endRide(next = false) {
    if (!ride) return;
    const {id} = ride.options();
    ride.dispose();
    ride = undefined;
    if (next && assign(id)) {
      run = start(id,true);
    } else if (readBook().active === id) assign();
  }

  function end(next = false) {
    const former = run;
    run = undefined;
    former?.dispose();
    if (former && former.view.phase !== "sent" && readBook().active === former.view.id) assign();
    if (next) open();
  }

  function start(id: JobId, fromDelivery = false) {
    const book = readBook(), site = locations[id];
    const savedRoute = nav.snapshot.destination;
    const view: View = { id, phase: "trip", pick: book.pages[id]?.pick ?? 0, lead: book.lead ?? "vera",
      frameTime: 0, cue: -1, timer: 0, quality: 0, added: 0, failed: false, loading: false,
      near: false, ready: false, distance: 0 };
    const finder = createFinder(g,nav,host.completed(),act);
    const sound = createShiftSound(g,true);
    const calm = reducedMotion();
    const canvas = g.renderer.domElement;
    let shot: ReturnType<typeof createShoot> | undefined;
    let pointer = -1, px = 0, py = 0, pending = false, travelling = 0, heardBalloon = false;
    const before = g.lock;
    const lock: NonNullable<Game["lock"]> = (event,detail) => {
      if (before?.(event,detail)) return true;
      if (event === "photo" && detail !== false) { g.photo = false; return true; }
      if (event === "teleport") {
        const dest = (detail as Place)?.id;
        return dest !== "city-limit" && (dest !== site.id || !view.loading);
      }
      return (event === "vehicle" || event === "action") && (view.loading || view.phase !== "trip");
    };
    g.lock = lock;
    host.clear();
    function drag(e: PointerEvent) {
      if (e.pointerId === pointer && /up|cancel|lost/.test(e.type)) {
        pointer = -1;
        if (view.phase !== "trip" && !g.paused) e.stopImmediatePropagation();
        return;
      }
      if (view.phase === "trip" || g.paused) return;
      e.stopImmediatePropagation();
      if (view.phase !== "frame" || view.timer > 0 || pending) return;
      if (e.type === "pointerdown" && pointer < 0) {
        pointer = e.pointerId;
        canvas.setPointerCapture(pointer);
      } else if (e.pointerId !== pointer || e.type !== "pointermove") return;
      else {
        // Grab the image with a finger. One screen-height drag spans the
        // visible vertical angle, even after zooming or rotating the phone.
        const step = 2*Math.tan(g.camera.fov*Math.PI/360)/Math.max(1,canvas.clientHeight);
        shot?.move((px-e.clientX)*step,(e.clientY-py)*step);
      }
      px = e.clientX; py = e.clientY;
    }
    const wheel = (e: WheelEvent) => {
      if (view.phase === "trip" || g.paused) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (view.phase === "frame" && !view.timer && !pending) shot?.zoom(-2*Math.sign(e.deltaY));
    };
    const gestures = ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"] as const;
    for (const type of gestures) canvas.addEventListener(type,drag,true);
    canvas.addEventListener("wheel",wheel,{capture:true,passive:false});
    function distance() {
      view.distance = Math.hypot(g.focus.x-site.x,g.focus.z-site.z);
      view.near = !view.loading && view.distance <= (fromDelivery ? 46 : 18);
      if (view.near && nav.snapshot.destination?.id === site.id) nav.clearRoute();
      if (!view.near && !view.loading && nav.snapshot.destination?.id !== site.id)
        nav.setDestination({ ...site, name: jobs[id].contact });
    }
    function reset() {
      view.image = undefined;
      view.failed = pending = view.ready = false;
      view.cue = -1;
      view.focus = view.feedback = undefined;
      view.factor = 1;
      view.frameTime = view.timer = 0;
      finder.alert("");
    }
    function frame() {
      reset();
      view.phase = "frame";
      shot ??= createShoot(g,host,id,view.lead);
    }
    function alert(es: string, en: string) { finder.alert(g.lang === "es" ? es : en); }
    function primary() {
      if (view.loading || pending) return;
      switch (view.phase) {
        case "trip":
          if (!view.near) return host.actions.action();
          if (g.mode === "drive") {
            if (Math.abs(g.speed) > 1.25) return;
            host.actions.action();
          }
          if (g.mode !== "walk") return alert("Acércate a la banqueta para bajar.","Move to the curb to get off.");
          host.clear(); host.cancelGlide(); g.releasePointer?.();
          if (id === "studio") view.phase = "select";
          else frame();
          break;
        case "select": frame(); break;
        case "frame":
          if (!view.ready) return;
          if (id === "studio") {
            view.timer = view.timer > 0 ? 0 : 3;
            if (view.timer) sound.tick();
          }
          else if (id === "tere" && view.pick === 1 && (view.cue < 0 || view.cue >= 3.1)) {
            view.cue = calm ? 1.33 : 0;
          } else pending = true;
          break;
        case "review": {
          const result = submit(id,view.pick,view.quality >= .78,view.image,view.lead);
          if (id==="vera") refreshMarket(g);
          if (!result) return alert("Vuelve a abrir el encargo.","Reopen this assignment.");
          if (view.failed && book.pages[id]) {
            // A failed retake never replaces the accepted negative. Show
            // the corresponding pose and reply, including after a reload.
            view.pick = result.book.pages[id]?.pick ?? view.pick;
            view.image = readPrint(id,result.book);
          }
          view.added = result.added;
          view.phase = "sent";
          exhibit();
          sound.message();
          break;
        }
        case "sent": return end(true);
      }
    }
    function act(command: Command) {
      if (g.paused || pending) return;
      if (command === "leave") return end();
      if (command === "journal") return open();
      if (command === "primary") primary();
      if (!run) return;
      if (view.phase === "trip" && command === "near" && !view.loading) {
        host.clear();
        view.loading = true; travelling = 0;
        nav.clearRoute();
        g.emit("teleport",{...site,onFoot:true});
        distance();
      } else if (command === "back") {
        if (view.phase === "review" || view.timer) frame();
        else if (view.phase === "frame") {
          shot?.dispose(); shot = undefined;
          reset(); view.phase = id === "studio" ? "select" : "trip";
          distance();
        } else return end();
      } else if (view.phase === "select") {
        if (command === "left" || command === "right") {
          view.lead = prints[(prints.indexOf(view.lead)+(command === "right" ? 1 : 2))%3];
        }
        if (command === "vera" || command === "lola" || command === "tere") view.lead = command;
      } else if (view.phase === "frame" && !view.timer) {
        if (command === "left" || command === "right") {
          const next = command === "right" ? 1 : 0;
          if (next !== view.pick) {
            view.pick = next;
            shot?.centre();
            reset();
          }
        } else if (command === "centre") shot?.centre();
        else if (command === "in" || command === "out") shot?.zoom(command === "in" ? 2 : -2);
      }
      finder.render(view);
    }
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.code === "Escape" || e.code === "KeyM" ||
        e.code === "KeyQ" && /^[wasd]$/i.test(e.key) && view.phase === "trip") return;
      if (e.code === "Tab") {
        if (!g.paused) e.stopImmediatePropagation();
        return;
      }
      const trip = view.phase === "trip";
      if (e.code === "Space" && e.target instanceof HTMLButtonElement) {
        if (!trip && !g.paused) e.stopImmediatePropagation();
        return; // Let the focused control receive its native click.
      }
      if (!["KeyB","KeyE","KeyQ","KeyP","KeyN","KeyG","KeyC","KeyT","KeyL"].includes(e.code) &&
          (trip || !["KeyV","KeyW","KeyS","KeyA","KeyD","ArrowLeft","ArrowRight","ArrowUp","ArrowDown",
            "Space","Minus","Equal","Digit0","NumpadAdd","NumpadSubtract"].includes(e.code))) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (g.paused || pending) return;
      if (view.phase === "frame" && !view.timer && e.code.startsWith("Arrow")) {
        shot?.move(e.code === "ArrowLeft" ? -.017 : e.code === "ArrowRight" ? .017 : 0,
          e.code === "ArrowDown" ? -.017 : e.code === "ArrowUp" ? .017 : 0);
        return;
      }
      if (e.repeat) return;
      if (e.code === "KeyE" || (e.code === "Space" && view.phase === "frame")) act("primary");
      if (e.code === "KeyB") act(trip && !view.near ? "near" : "journal");
      if (e.code === "KeyQ") act("back");
      if (e.code === "KeyA" || e.code === "ArrowLeft") act("left");
      if (e.code === "KeyD" || e.code === "ArrowRight") act("right");
      if (e.code === "Digit0") act("centre");
      if (e.code === "Minus" || e.code === "NumpadSubtract") act("out");
      if (e.code === "Equal" || e.code === "NumpadAdd") act("in");
    }
    distance(); finder.render(view);
    return {
      act, key, view,
      arrived(place: Place) {
        if (place?.id === site.id) { view.loading = false; distance(); }
      },
      update(dt: number) {
        sound.update(dt);
        if (view.phase === "trip") {
          if (view.loading && (travelling += dt) > 18) {
            view.loading = false;
            alert("Toca para reintentar el viaje.","Tap to retry travelling.");
          }
          distance();
        }
        if (shot) {
          const live = view.phase === "frame";
          if (live && view.cue >= 0 && !pending && !calm) view.cue += dt;
          if (live && view.timer > 0) {
            const last = Math.ceil(view.timer);
            view.timer = Math.max(0,view.timer-dt);
            if (!view.timer) pending = true;
            else if (Math.ceil(view.timer) < last) sound.tick();
          }
          // Keep the beat the player actually saw when pressing the shutter.
          const quality = shot.update(pending ? 0 : dt,view.pick,view.cue,view.timer);
          if (live) {
            view.ready = (view.frameTime += dt) > .34;
            view.quality = quality;
            view.focus = shot.focus();
            view.factor = shot.factor();
            const feedback = shot.feedback();
            if (id==="lola" && !heardBalloon && view.pick && feedback==="ready" && view.feedback==="wait") {
              heardBalloon = true;
              sound.prop("globo",1.08);
            }
            view.feedback = feedback;
          }
        }
        finder.render(view);
      },
      afterRender() {
        if (!pending) return;
        pending = false;
        view.image = capture(g,true);
        view.failed = !view.image;
        sound.click();
        view.phase = "review";
        finder.render(view);
      },
      dispose() {
        if (g.lock === lock) g.lock = before;
        for (const type of gestures) canvas.removeEventListener(type,drag,true);
        canvas.removeEventListener("wheel",wheel,true);
        if (pointer >= 0 && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
        host.clear(); shot?.dispose(); finder.dispose(); sound.dispose();
        if (savedRoute) nav.setDestination(savedRoute);
        else nav.clearRoute();
      },
    };
  }

  return {
    active: () => !!run || !!ride || !!sweep || monday.active(),
    title() {
      if (sweep) return g.lang==="es"?"El barrido":"The panning shot";
      const stage=monday.run()?.stage();
      const name=stage ? names[stage] : run ? jobs[run.view.id].title :
        ride ? errands[ride.options().ride==="atole"?"atole":"negative"].name : undefined;
      return name?.[g.lang];
    },
    riding: () => !!ride || !!sweep,
    framing,
    showBook(entry?:Entry) {
      if (sweep) sweepOptions();
      else if (entry==="barrido") void startSweep();
      else if (monday.active()) monday.draw();
      else if (entry==="fair") monday.bookFair();
      else if (entry==="cafe") monday.toVera();
      else if (entry==="sunday" || entry && isRibbon(entry)) monday.curb(entry);
      else if (entry==="nico") monday.draw("doble");
      else if (entry==="cine") monday.draw("cine");
      else journal.draw(entry==="door" && readBook().pages.studio ? "studio" : undefined,entry==="door");
    },
    closeBook() { ++request; monday.hidden(); journal.close(); },
    release() { sweep?.pause(); },
    key(event: KeyboardEvent) {
      if (sweep) sweep.key(event);
      else if (ride) ride.key(event);
      else if (run) run.key(event);
      else monday.run()?.key(event);
    },
    update(dt: number) {
      if (sweep) sweep.update(dt);
      else if (ride) ride.update(dt);
      else if (run) run.update(dt);
      else monday.run()?.update(dt);
    },
    afterRender() { run?.afterRender(); sweep?.afterRender(); monday.run()?.afterRender(); },
    dispose() { ++request; endSweep(); monday.dispose(); ride?.dispose(); ride = undefined; run?.dispose(); run = undefined; journal.close(); },
  };
}
