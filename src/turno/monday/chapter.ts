import { Vector3 } from "three";
import type { Game, Place } from "../../core/types";
import type { Car } from "../../drive/fleet";
import type { Navigator } from "../../core/navigation";
import { metres } from "../hud";
import type { PortfolioHost } from "../portfolio/bridge";
import { locations } from "../portfolio/locations";
import { createShiftSound } from "../sound";
import { createMondayPanel, type Action } from "./panel";
import { takeKey } from "./save";
import { blueGoal, sites, type Visit } from "../azul/info";
import { isBlue } from "../azul/save";
import type { Scene } from "../azul/scene";
import { isFamily, chooseVisit, visit, type PrintId } from "../visita/save";
import { familyGoal, familySite } from "../visita/info";
import { isPie } from "../pie/save";
import { pieGoal, pieSite } from "../pie/info";
import { curb, finalWalk } from "../pie/walk";
import { isAguas } from "../aguas/save";
import { aguasGoal, aguasSite } from "../aguas/info";
import { meetNico, plaza } from "../doble/info";
import { cinema, cineGoal } from "../cine/info";
import { isRibbon } from "../mono/save";
import { monoSite } from "../mono/info";
import { cafe, CAFE_STOP } from "../cafe/site";
import { createCatalog } from "./catalog";
import { createFair } from "./fair";
import { createGuest } from "./actors";
import { names } from "./menu";
import { ensureRoof } from "./roof";
import { start } from "./path";
import type { createHome } from "./home";

const fountain:Place = {
  ...start,id:"story-foto-lunes-coyotes",heading:1.07,es:"Fuente de los Coyotes",en:"Coyote Fountain",sub:"Coyoacán",
};
const doors:Place = { ...locations.studio, id:"story-foto-lunes-roma", es:"Foto Roma", en:"Foto Roma",sub:"Orizaba" };
const arrows = ["↑","↗","→","↘","↓","↙","←","↖"];

export function createMonday(g:Game,nav:Navigator,host:PortfolioHost,open:()=>void,end:()=>void,photographTere:()=>void) {
  const old = nav.snapshot.destination, previous = g.lock;
  const { camera } = g;
  const view = new Vector3();
  const originalFov = camera.fov;
  const sound = createShiftSound(g,true), ui = createMondayPanel(g,act);
  let chapter: Visit = "table", site: Place = doors, dismounting=false;
  let guest:PrintId = visit().current ?? "vera";
  let episode: Scene | undefined;
  let parked:Car|undefined;
  let catalog: ReturnType<typeof createCatalog> | undefined;
  let fair: ReturnType<typeof createFair> | undefined;
  let home: ReturnType<typeof createHome> | undefined;
  let friend: ReturnType<typeof createGuest> | undefined;
  let trip = true, loading = false, near = false, failed = false, staged = false, disposed = false;
  let locale = "", last = "", time = 0, generation = 0;
  const text = (es: string,en: string) => g.lang === "es" ? es : en;
  const gap = () => Math.hypot(site.x-g.focus.x,site.z-g.focus.z);
  const framing = () => !trip && !fair?.walking() && !episode?.driving?.();
  const lock: NonNullable<Game["lock"]> = (event,detail) => {
    if (previous?.(event,detail)) return true;
    if (event === "photo" && detail !== false) { g.photo = false; return true; }
    if (event === "teleport") {
      const dest = (detail as Place)?.id;
      return dest !== "city-limit" && (dest !== site.id || !loading);
    }
    if (event==="action" && dismounting) return false;
    return (event === "vehicle" || event === "action") && (!trip || loading || near && event === "vehicle");
  };
  g.lock = lock;
  function mask(x?:number,z?:number) {
    host.clear(); host.cancelGlide(); g.releasePointer?.();
    g.portraitSpace = x === undefined ? undefined : {x,z:z!,radiusSq:50};
  }
  function clear() {
    ++generation;
    catalog?.dispose(); catalog = undefined;
    fair?.dispose(); fair = undefined;
    friend?.dispose(); friend = undefined;
    home?.dispose(); home = undefined;
    episode?.dispose(); episode = undefined;
    parked=undefined;
    delete ui.root.dataset.azul;
    delete ui.root.dataset.visita;
    delete ui.root.dataset.pie;
    delete ui.root.dataset.aguas;
    delete ui.root.dataset.doble;
    delete ui.root.dataset.cine;
    delete ui.root.dataset.mono;
    delete ui.root.dataset.cafe;
    mask();
    camera.fov = originalFov;
    camera.updateProjectionMatrix();
    time = 0; last = "";
    staged = failed = loading = false;
  }
  function showTrip() {
    const braking = near && g.mode === "drive" && Math.abs(g.speed)>1.3;
    const vehicle = near || loading ? undefined : g.mode==="drive" ? "exit" : g.action?.kind;
    const crossing = chapter === "last" && g.mode==="walk" && gap()<60;
    const stop=chapter==="cafe" && g.mode==="drive"?CAFE_STOP:isPie(chapter)?curb(chapter):undefined;
    const foot=isPie(chapter) && g.mode==="walk"?finalWalk(chapter,g.focus,parked):undefined;
    const arrived=g.mode==="drive" && isPie(chapter) &&
      (stop?Math.hypot(g.focus.x-stop.x,g.focus.z-stop.z)<15:gap()<15);
    if (isPie(chapter) && g.mode==="drive" && parked?.state!=="player" && host.fleet) {
      for (const car of host.fleet.cars) if (car.state==="player") {parked=car;break;}
    }
    const key = [g.lang,near,loading,failed,braking,vehicle,crossing,!!foot,arrived].join();
    if (key !== last) {
      last = key;
      const goal = chapter==="cafe"?text("Ver a Vera","Meet Vera"):
        isRibbon(chapter) ? chapter==="mono-tie"?text("Ver a Tere","Meet Tere"):chapter==="mono-cab"?text("Manejar","Drive"):text("Ver a Lola","Meet Lola") :
        chapter==="cine" ? cineGoal[g.lang] : chapter==="doble" ? meetNico[g.lang] : isAguas(chapter) ? aguasGoal[chapter][g.lang] :
        isPie(chapter) ? pieGoal[chapter][g.lang] : isFamily(chapter) ? familyGoal[chapter][g.lang] :
        isBlue(chapter) ? blueGoal[chapter][g.lang] : chapter === "show" ? text("Hablar con Inés","Meet Inés") :
        chapter === "table" ? text("Entrar al estudio","Enter studio") :
        chapter === "keys" ? text("Saludar a Luz","Meet Luz") : text("Subir","Go upstairs");
      const name=names[chapter][g.lang];
      ui.draw({stage:loading?"loading":"trip",tag:name,caption:site[g.lang]===name?site.sub:site[g.lang]+" · "+site.sub,walking:true,
        text:loading ? text("En camino…","On the way…") :
          failed ? text("No se pudo cargar. Vuelve a intentar.","Couldn’t load. Try again.") :
          near ? text("Ya llegaste.","You’re here.") :
          arrived ? text("Frena y baja. El último tramo es a pie.","Brake and get out. Walk the last stretch.") :
          foot ? text("Sigue la flecha a pie.","Follow the arrow on foot.") :
          crossing ? text("Camina hasta el otro lado de la fuente.","Walk around the fountain to the far side.") :
          text("Sigue la flecha o viaja al lugar.","Follow the arrow or go straight there."),
        buttons: loading ? [{action:"close",key:"Q",label:text("Cancelar","Cancel")}] : [
          {action:near?"go":"next",key:near?"E":"B",strong:true,label:near?goal:text("Ir al lugar","Go to location")},
          ...vehicle?[{action:"extra" as const,key:"E" as const,
            label:vehicle==="exit"?text("Bajar","Get off"):text("Subir","Get in")}]:[],
          {action:"close",key:"Q",label:text("Paseo libre","Free roam")}]});
      if (braking) ui.primary(text("Frena para bajar","Brake to get off"),false);
    }
    if (!near && !loading) {
      const gps = nav.snapshot;
      if (arrived || foot) {
        if (gps.destination?.id===site.id) nav.clearRoute();
        if (foot) ui.follow(foot.x,g.collider.floor(foot.x,foot.z,.22,true)+1.2,foot.z,metres(gap()));
        return;
      }
      if (!crossing && gps.destination?.id !== site.id) nav.setDestination({...site,...stop,name:site[g.lang]});
      if (crossing) {
        // Stay north of the water as long as the fountain lies in the way.
        const z = site.z + (g.focus.z > site.z + 4 ? 9.6 : -9.6);
        const across = g.focus.x > 3551.7;
        const x = across ? site.x : g.focus.x < 3537.5 && Math.abs(g.focus.z-z)>3 ? 3536 : 3553;
        const targetZ = across ? site.z : z;
        ui.follow(x,g.collider.floor(x,targetZ,.22,true)+1.2,targetZ,metres(gap()));
        return;
      }
      const word = gps.nextTurn?.direction, pin=stop??site;
      camera.getWorldDirection(view);
      const bearing=Math.atan2(view.x,view.z)-Math.atan2(pin.x-g.focus.x,pin.z-g.focus.z);
      const direct=arrows[(Math.round(bearing*4/Math.PI)+8)%8];
      if (g.mode==="walk" || !word) ui.hint(direct+"  "+metres(Math.hypot(pin.x-g.focus.x,pin.z-g.focus.z)));
      else {
        const turn = word==="left" ? "↰" : word==="right" ? "↱" : word==="u-turn" ? "↶" : "↑";
        const dist = gps.nextTurn!.distanceM;
        ui.hint(turn+"  "+(dist<=8 ? text("Ahora","Now"):metres(dist))+"  ·  "+metres(gps.remainingM));
      }
    }
  }
  function begin(target:Visit, direct:boolean) {
    clear();
    trip = true; chapter = target;
    site = target==="cafe"?cafe:isRibbon(target) ? target==="mono-tie" ? locations.tere : monoSite :
      target==="cine" ? cinema : target==="doble" ? plaza : isAguas(target) ? aguasSite(target) : isPie(target) ? pieSite[target] : isFamily(target) ? familySite(target,guest) :
      isBlue(target) ? sites[target] : target === "show" ? fountain : doors;
    near = isPie(chapter) || chapter==="cafe" ? g.mode==="walk" && gap()<=4.5 : gap() <= (chapter==="last" ? 4.4 : 16);
    nav.clearRoute();
    if (direct && (!near || (isFamily(target) || isPie(target) || isAguas(target) || isRibbon(target) || target==="doble" || target==="cine" || target==="cafe") && g.mode==="drive")) jump();
    else if (direct && (g.mode === "walk" || Math.abs(g.speed)<1.3)) enter();
    else showTrip();
  }
  function choose(id:PrintId,stage:"cab"|"friend"|"family"="cab") {
    if (disposed || !chooseVisit(id)) return;
    guest=id;
    begin(stage,true);
  }
  function jump() {
    if (!trip || loading || disposed) return;
    parked=undefined;
    host.clear(); nav.clearRoute();
    loading = true; time = 0; failed = false;
    showTrip();
    g.emit("teleport",{...site,onFoot:true});
  }
  function arrived(place:Place) {
    if (!trip || place?.id!==site.id || !loading) return;
    loading = false; near = gap() <= 22;
    if (near) enter(); else showTrip();
  }
  function enter() {
    if (loading || disposed) return;
    if (g.mode === "drive") {
      if (Math.abs(g.speed) > 1.3) return;
      host.actions.action();
    }
    if (g.mode !== "walk") {
      showTrip();
      ui.status(text("Acércate a la banqueta para bajar.","Pull up by the curb to get out."));
      return;
    }
    if (chapter==="cafe" && gap()>5.1) {
      nav.clearRoute();near=false;showTrip();return;
    }
    trip = false; time = 0; last = "";
    nav.clearRoute();
    mask(site.x,site.z);
    if (chapter === "table") {
      catalog = createCatalog(g,host,ui,sound,()=>begin("show",true),end);
    } else if (chapter === "show") {
      fair = createFair(g,host,ui,sound,mask,()=>begin("keys",true),end);
    } else if (chapter === "keys") {
      friend = createGuest(g,"luz",host.prepareProp);
      keyCard();
      // Warm the tile-sized part of the street while Luz has the floor.
      void ensureRoof(g).catch(()=>{});
    } else if (isBlue(chapter) || isFamily(chapter) || isPie(chapter) || isAguas(chapter) || isRibbon(chapter) || chapter==="doble" || chapter==="cine" || chapter==="cafe") {
      const ticket = generation, id = chapter;
      if (isRibbon(id)) ui.root.dataset.mono=id;
      else if (id==="cafe") ui.root.dataset.cafe=id;
      else if (id==="cine") ui.root.dataset.cine=id;
      else if (id==="doble") ui.root.dataset.doble=id;
      else if (isAguas(id)) ui.root.dataset.aguas=id;
      else if (isPie(id)) ui.root.dataset.pie=id;
      else if (isFamily(id)) ui.root.dataset.visita=id;
      else ui.root.dataset.azul=id;
      ui.draw({tag:names[id][g.lang],stage:"loading",text:text("Preparando…","Getting ready…"),
        buttons:[{action:"close",key:"Q",label:text("Cancelar","Cancel")}]});
      function stepOff() {
        if (ticket!==generation || disposed || g.mode!=="drive" || Math.abs(g.speed)>1.4) return;
        dismounting=true;
        try {host.actions.action();} finally {dismounting=false;}
      }
      const ctx={g,host,ui,sound,begin,end,text,stepOff};
      const pending=id==="cafe" ? import("../cafe/scene").then(m=>m.prepareCafe(ctx,open)) :
        isRibbon(id) ? import("../mono/scene").then(m=>m.prepareRibbon(ctx,id,nav,open,photographTere)) :
        id==="cine" ? import("../cine/scene").then(m=>m.prepareScreening(ctx)) :
        id==="doble" ? import("../doble/scene").then(m=>m.preparePhoto(ctx)) :
        isAguas(id) ? import("../aguas/scene").then(m=>m.prepareAguas(ctx,id)) :
        isPie(id) ? import("../pie/scene").then(m=>m.preparePie(ctx,id)) :
        isFamily(id) ? import("../visita/scene").then(m=>m.prepareVisit(ctx,id,guest,nav,choose,open)) :
        import("../azul/scene").then(m=>m.prepare(ctx,id));
      void pending.then(create=>{
        if (disposed || ticket !== generation) return;
        episode = create();
      }).catch(error=>{
        if (ticket !== generation || disposed) return;
        clear(); trip = true; failed = true; near = true; showTrip();
        if (import.meta.env.DEV) console.error(error);
      });
    } else {
      const ticket = generation;
      ui.draw({tag:names.home[g.lang],stage:"loading",text:text("Subiendo…","Going upstairs…"),
        buttons:[{action:"close",key:"Q",label:text("Cancelar","Cancel")}]});
      void Promise.all([ensureRoof(g),import("./home")]).then(([shell,mod])=>{
        if (disposed || ticket !== generation) return;
        home = mod.createHome(g,host,ui,sound,shell.root,end,()=>begin("parcel",true),()=>begin("bus",true),()=>begin("fridge",true));
      }).catch(error=>{
        if (ticket !== generation || disposed) return;
        clear(); trip = true; failed = true; near = true; showTrip();
        if (import.meta.env.DEV) console.error(error);
      });
    }
  }
  function keyCard() {
    locale = g.lang;
    ui.draw({stage:staged?"lease":"key",tag:names.keys[g.lang],caption:"Luz Tapia · Orizaba",
      text:staged ? text("Si te preguntan, tú vives aquí.","If anyone asks, you live here.") :
        text("Un detalle. Cuando prenden la ampliadora, parpadea el foco de arriba.",
          "One thing. When they switch on the enlarger downstairs, your light flickers."),
      buttons:[
        {action:"go",key:"E",strong:true,label:staged?text("Subir a mi cuarto","Go upstairs"):text("Tomar la llave","Take the key")},
        {action:"close",key:"Q",label:text("Después","Later")}]});
  }
  function act(key:Action,value?:string) {
    if (disposed || g.paused) return;
    if (key === "close") { home?.leave(); return end(); }
    if (trip) {
      if (key === "next") jump();
      if (key === "extra" && !near && !loading) host.actions.action();
      if (key === "go" && near) enter();
    } else if (catalog) catalog.act(key,value);
    else if (episode) episode.act(key,value);
    else if (fair) fair.act(key,value);
    else if (friend && key === "go") {
      if (staged) begin("home",true);
      else if (time>.45 && takeKey()) {
        staged = true; sound.prop("llave"); keyCard();
      }
    } else home?.act(key,value);
  }
  function update(dt:number) {
    sound.update(dt); time += dt;
    if (trip) {
      if (loading && time>20) { loading = false; failed = true; }
      near = !loading && (chapter==="cafe" && g.mode==="walk" ? gap() <= (near?5.1:4.5) :
        isPie(chapter) ? g.mode==="walk" && gap() <= (near?6:4.5) :
        gap() <= (chapter==="last" && g.mode==="walk" ? near?6:4.4 : near?22:16));
      showTrip();
    } else if (episode) episode.update(dt);
    else if (catalog) catalog.update(dt);
    else if (fair) fair.update(dt);
    else if (home) home.update(dt);
    else if (friend) {
      if (locale!==g.lang) keyCard();
      const x = 890.78, z = 1217.35, y = g.collider.floor(x,z,.22,true);
      const h = .228, s = Math.sin(h), c = Math.cos(h);
      friend.update(dt,x,y,z,h,staged?"idle":"key");
      camera.position.set(x+.24*c+1.58*s,y+1.36,z-.24*s+1.58*c);
      camera.lookAt(x+.07*c+.27*s,y+(camera.aspect<1?1.28:1.24),z-.07*s+.27*c);
      const fov = Math.max(innerHeight<540?54:50,Math.min(78,2*Math.atan(.264/camera.aspect)*180/Math.PI));
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
    }
    if (framing() && !home) g.input.lookX = g.input.lookY = g.input.zoom = 0;
  }
  function key(e:KeyboardEvent) {
    if (e.target instanceof HTMLInputElement && (e.target.type!=="range" || (e.code!=="KeyQ" && e.code!=="KeyB"))) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.code==="Escape" || e.code==="KeyM") return;
    if (e.code === "Tab") { if (!g.paused) e.stopImmediatePropagation(); return; }
    if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
    const moving = !framing() || home?.moving();
    if (moving && e.code==="KeyQ" && /^[wasd]$/i.test(e.key)) return;
    const control = ["KeyB","KeyQ","KeyC","KeyP","KeyT","KeyN","KeyG","KeyE","KeyL","KeyZ","KeyR"].includes(e.code);
    if (!control && (moving || !["KeyW","KeyS","KeyA","KeyD","KeyV","ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Space"].includes(e.code))) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (g.paused || e.repeat && (chapter==="doble" || chapter==="baile" || chapter==="mono-tie" ||
        chapter==="cafe" && !["KeyA","KeyD","ArrowLeft","ArrowRight"].includes(e.code) ||
        !(episode && /^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)))) return;
    const physical = e.code==="ArrowLeft" ? "KeyA" : e.code==="ArrowRight" ? "KeyD" :
      e.code==="ArrowUp" ? "KeyW" : e.code==="ArrowDown" ? "KeyS" : e.code;
    if (episode?.hotkey?.(physical) || ui.key(physical)) return;
    if (e.code==="KeyB") open();
    else if (e.code==="KeyQ") end();
    else if (e.code==="KeyE" && trip && !near && !loading) host.actions.action();
  }
  return {
    begin,jump,arrived,framing,update,key,
    stage:()=>chapter,travelling:()=>trip && !near && !loading,
    skipRide:()=>episode?.skipRide,
    guest:()=>guest,
    afterRender() { catalog?.afterRender(); episode?.afterRender?.(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (g.lock === lock) g.lock = previous;
      clear(); ui.dispose(); sound.dispose();
      if (old) nav.setDestination(old); else nav.clearRoute();
    },
  };
}
