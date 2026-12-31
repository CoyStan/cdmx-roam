// Node 22. Run serially. The dash, mission receipts, album, Monday chapter,
// keyboard bindings, shot list and negative compositor all run offline.
// test-doble-browser.cjs covers the real crowd, WebGL and exported artwork.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { PerspectiveCamera } from "three";
import { transformSync } from "rolldown/utils";

const src=new URL("../src/",import.meta.url);
const stubs={
  "core/config.ts":'export const avatar="estudiante",orangeJacket=true,OPENING={}',
  "core/camera/boom.ts":"export const reducedMotion=()=>true",
  "ui/panels.ts":"export const sheet=(name,a,root,label,show)=>{a.panel(name,v=>v&&show());return a.sheet}",
  "v2/missions/drive.ts":"export const createRide=()=>{}",
  "v2/missions/markers.ts":"export const createMarkers=()=>{}",
  "v2/missions/hud.ts":"export const createHud=()=>{}",
  "turno/contacts.ts":"export const callback=()=>{}",
  "turno/hud.ts":"export const metres=m=>String(Math.ceil(m))",
  "turno/camera.ts":"export const capture=()=>{}",
  "turno/portfolio/shoot.ts":"export const createShoot=()=>{}",
  "turno/portfolio/view.ts":"export const createFinder=()=>{}",
  "turno/portfolio/courier.ts":"export const createCourier=()=>{}",
  "turno/portfolio/door.ts":"export const studioDoor=()=>({update(){},dispose(){}})",
  "turno/aguas/lure.ts":"export const createInvitation=()=>({dismiss(){},update(){},dispose(){}})",
  "turno/mono/street.ts":"export const createRibbonStreet=()=>({offered:()=>false,dismiss(){},update(){},dispose(){}})",
  "turno/aguas/after.ts":"export const refreshMarket=()=>{}",
  "turno/sound.ts":"export const createShiftSound=g=>g.sound",
  "turno/monday/print.ts":"export const printCatalog=()=>{}",
  "turno/monday/catalog.ts":"export const createCatalog=()=>{}",
  "turno/monday/actors.ts":"export const createGuest=()=>{}",
  "turno/monday/fair.ts":"export const createFair=()=>{}",
  "turno/monday/roof.ts":"export const ensureRoof=()=>{}",
  "turno/doble/cast.ts":"export const prepareCast=async g=>()=>g.resource('cast')",
  "turno/doble/sweep.ts":"export const createSweep=g=>g.resource('sweep')",
  "turno/doble/edition.ts":`export function annotated(source,meta) {
    const copy=document.createElement("canvas");
    Object.assign(copy,{meta,width:source.width,height:source.height});
    return copy;
  }
  export function doubleEdition(source,meta,alreadyDrawn) {
    document.prints.push({meta,photo:source.photo,alreadyDrawn,width:source.width,height:source.height});
    return "data:image/jpeg;base64,/9j/2Q==";
  }`,
};
const hooks=registerHooks({
  resolve(id,ctx,next) {
    if (!ctx.parentURL?.startsWith(src.href)||!id.startsWith(".")) return next(id,ctx);
    const file=new URL(id.endsWith(".css")?id:id+".ts",ctx.parentURL);
    file.search=new URL(ctx.parentURL).search;
    return {url:file.href,shortCircuit:true};
  },
  load(url,ctx,next) {
    if (!url.startsWith(src.href)) return next(url,ctx);
    const file=new URL(url),id=file.pathname.slice(src.pathname.length);
    const source=id.endsWith(".css")?"":stubs[id]??transformSync(file.pathname,readFileSync(file,"utf8"),{
      define:{"import.meta.env.BASE_URL":'"/"',"import.meta.env.DEV":"false"}
    }).code;
    return {format:"module",source,shortCircuit:true};
  },
});
const load=(id,tab=0)=>import(new URL(id+".ts?tab="+tab,src));
const {Dash,cameraAt,finishAt,stride,sweepTime}=await load("turno/doble/dash");
const {spot,local,azimuth}=await load("turno/doble/marks");
const {plaza}=await load("turno/doble/info");
const near=(a,b,epsilon=1e-7)=>assert(Math.abs(a-b)<=epsilon,a+" ≠ "+b);
function advance(d,hz,stop,limit=10) {
  for(let n=0;n<hz*limit&&!stop();n++) d.step(1/hz);
  assert(stop(),"dash failed to reach the next mark at "+hz+" Hz");
}

await test("the camera faces two surveyed marks with a smooth, unit-speed route behind the cast",()=>{
  const start=stride(0),end=stride(finishAt),middle=stride(cameraAt);
  near(start.x,plaza.x);near(start.z,plaza.z);
  near(start.heading,azimuth);near(end.heading,azimuth-Math.PI);
  near(start.u,-7);near(end.u,7);near(start.v,0);near(end.v,0);
  near(middle.u,0);near(middle.v,2.65);
  assert.deepEqual(stride(-1),start);
  assert.deepEqual(stride(finishAt+1),end);
  for(let s=.001;s<finishAt-.001;s+=.019) {
    const p=stride(s),a=stride(s-.001),b=stride(s+.001),reverse=stride(finishAt-s);
    const uv=local(p);
    near(uv.u,p.u);near(uv.v,p.v);near(reverse.u,-p.u);near(reverse.v,p.v);
    near((b.x-a.x)/.002,Math.sin(p.heading),.0002);
    near((b.z-a.z)/.002,Math.cos(p.heading),.0002);
    if(Math.abs(p.u)<5.25) near(p.v,2.65);
  }
  near(spot(7).x,end.x);
});

const rates=[15,24,60,120];
await test("one tap per cue, early/double taps ignored, both marks reached at 15/24/60/120 Hz",()=>{
  const times=[];
  for(const hz of rates) {
    const d=new Dash(),gates=new Set();
    let grabs=0,poses=0;
    assert(!d.press());
    advance(d,hz,()=>{
      gates.add(d.gate);
      if(d.ready) {
        assert(!d.done);
        if(d.collected) poses++;else grabs++;
        assert(d.press());
        assert(!d.ready&&!d.press());
      }
      return d.done;
    });
    assert.deepEqual([...gates],[0,1,2,3]);
    assert.equal(grabs,1);assert.equal(poses,1);
    assert(d.posed&&!d.late&&d.elapsed<sweepTime);
    assert.equal(d.speed,0);assert.equal(d.metres,finishAt);
    times.push(d.elapsed);
    const saved={...d}; d.step(2);
    assert.deepEqual({...d},saved);
  }
  near(Math.min(...times),Math.max(...times),1/60);
});

await test("missing either tap gives Tere the pencil, even when the runner reached the far X",()=>{
  for(const hz of rates) for(const grab of [false,true]) {
    const d=new Dash();
    if(grab) {advance(d,hz,()=>d.ready);assert(d.press());}
    advance(d,hz,()=>d.done);
    assert(d.late&&!d.posed&&!d.press());
    near(d.elapsed,sweepTime,1/120);
    assert.equal(d.progress,1);assert.equal(d.speed,0);
    assert.equal(d.metres,grab?finishAt:cameraAt);
  }
});

await test("switching off the clock at either mark permits arbitrarily late taps",()=>{
  for(const hz of rates) for(const atEnd of [false,true]) {
    const d=new Dash();
    advance(d,hz,()=>d.waiting);
    if(atEnd) {assert(d.press());advance(d,hz,()=>d.collected&&d.waiting);}
    advance(d,hz,()=>d.elapsed>=sweepTime-.1);
    assert(!d.done);
    d.guided=true;
    const metres=d.metres;
    for(let i=0;i<12*hz;i++) d.step(1/hz);
    assert(d.ready&&!d.late&&d.metres===metres);
    near(d.progress,atEnd?1:.5);
    assert(d.press());
    if(!atEnd) {
      advance(d,hz,()=>d.collected&&d.waiting);
      assert(d.press());
    }
    advance(d,hz,()=>d.done);
    assert(d.posed&&!d.late);
  }
});

const one="data:image/jpeg;base64,/9j/2Q==",two="data:image/jpeg;base64,/9j//gADQf/Z";
const sprint=(seconds,other={})=>({second:true,seconds,guided:false,ponytail:false,orange:false,...other});
const sketch=sprint(sweepTime,{second:false,orange:true});
const key="cdmx-doble-v1-sprint",image=key+"-negative",wallet="cdmx-fotoroma-wallet-v1-jade";
let sequence=0;
const tab=()=>load("turno/doble/save",++sequence);
function mock(t,name,value) {
  const old=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{configurable:true,value});
  t.after(()=>{if(old) Object.defineProperty(globalThis,name,old);else delete globalThis[name];});
}
function origin(t) {
  const disk=new Map([[wallet,"1"],["cdmx-turno-foto-v1",one]]);
  const store={
    disk,blocked:false,deny:new Set(),
    getItem(k) {
      if(this.blocked) throw new DOMException("Blocked","SecurityError");
      return disk.get(k)??null;
    },
    setItem(k,v) {
      if(this.blocked) throw new DOMException("Blocked","SecurityError");
      if(this.deny.has(k)) throw new DOMException("Full","QuotaExceededError");
      disk.set(k,String(v));
    },
  };
  mock(t,"localStorage",store);
  t.after(()=>{assert.equal(disk.get(wallet),"1");assert.equal(disk.get("cdmx-turno-foto-v1"),one);});
  return store;
}
function check(book,kind,meta,jpeg,printed=meta) {
  const item=book.keepsake(kind,true);
  assert.deepEqual(item?.meta,meta);
  assert.equal(item?.jpeg,jpeg);
  assert.deepEqual(item?.printed,jpeg?printed:undefined);
}

await test("a timed sprint beats assistance, a sketch is independent, stale tabs cannot lower a record",async t=>{
  const store=origin(t),a=await tab(),b=await tab();
  const assisted=sprint(5.5,{guided:true}),late=sprint(6.31),fast=sprint(5.67,{ponytail:true});
  assert(a.keep(assisted,two));
  assert(a.keep(sketch,one));
  assert(b.keep(late,one));
  assert(!a.keep(assisted,two));
  store.blocked=true;
  assert(a.keep(sprint(6),two));assert(a.flushAlbums());
  store.blocked=false;
  assert(b.keep(fast,one));
  check(a,"sprint",fast,one);
  assert(!a.flushAlbums());
  assert(!b.keep(late,two));
  const fresh=await tab();
  check(fresh,"sprint",fast,one);
  check(fresh,"sketch",sketch,one);
});

await test("blocked storage keeps both outcomes exportable until access returns",async t=>{
  const store=origin(t),a=await tab(),b=await tab();
  const fast=sprint(5.9);
  store.blocked=true;
  assert(a.keep(fast,one));assert(a.keep(sketch,two));assert(a.flushAlbums());
  check(a,"sketch",sketch,two);check(a,"sprint",fast,one);
  assert.equal(b.keepsake("sprint"),undefined);
  store.blocked=false;
  assert(!a.flushAlbums());
  check(b,"sketch",sketch,two);check(b,"sprint",fast,one);
});

await test("a full image slot preserves the old print with its own time while the faster receipt survives reload",async t=>{
  const store=origin(t),a=await tab(),b=await tab(),old=sprint(6.19),fast=sprint(5.72,{orange:true});
  assert(a.keep(old,one));
  store.deny.add(image);
  assert(a.keep(fast,two));assert(a.flushAlbums());
  check(a,"sprint",fast,two);
  check(b,"sprint",fast,one,old);
  store.deny.clear();
  assert(!a.flushAlbums());
  check(b,"sprint",fast,two);
});

await test("a slower take can supply a missing negative without claiming the record",async t=>{
  origin(t);
  const a=await tab(),b=await tab(),fast=sprint(5.7),slow=sprint(6.17,{ponytail:true});
  assert(a.keep(fast));assert(!b.keep(slow,two));
  check(await tab(),"sprint",fast,two,slow);
  assert(!a.keep(sprint(6.3),one));
  check(b,"sprint",fast,two,slow);
  assert(!a.keep(fast,one));
  check(b,"sprint",fast,one);
});

await test("junk metadata and foreign or malformed JPEGs cannot grant an ending or replace a good record",async t=>{
  const {disk}=origin(t),a=await tab();
  for(const bad of [null,{},sprint(0),sprint(601),sprint(NaN),sprint(-.1),sprint("5"),sprint(5,{guided:1})])
    assert(!a.keep(bad,one));
  for(const bad of ["{",JSON.stringify(sketch)," ".repeat(300)+JSON.stringify(sprint(5))]) {
    disk.set(key,bad);
    assert.equal(a.keepsake("sprint",true),undefined);
  }
  const best=sprint(6);
  disk.set(key,JSON.stringify(best));
  for(const corrupt of ["",one,JSON.stringify(sketch)+"|"+two,JSON.stringify(best)+"|https://example.invalid/no.jpg",
      JSON.stringify(best)+"|"+one+"A".repeat(900000)]) {
    disk.set(image,corrupt);
    check(a,"sprint",best);
  }
});

const {albumReady,postcards}=await load("v2/missions/album");
const {stories}=await load("v2/missions/stories");
const {mergeMissionSave}=await load("v2/missions/index");
globalThis.matchMedia=()=>({matches:true});
const {installPortfolio}=await load("turno/portfolio/bridge");
delete globalThis.matchMedia;
const {prefs,createActions,jumpInput}=await load("ui/state");
const {createControls}=await load("ui/controls");
const ids=stories.map(s=>s.id);

await test("only the five original mission IDs unlock Nico, regardless of other jobs or an in-progress ride",t=>{
  const {disk}=origin(t);
  assert.deepEqual(new Set(ids),new Set(Object.keys(postcards)));
  assert.equal(ids.length,5);
  for(const missing of ids) {
    const saved={seen:true,done:[...ids.filter(id=>id!==missing),"doble","studio"],id:"taxi",step:0,
      records:{bestTime:93,bestTip:72,tip:30}};
    disk.set("cdmx-stories-v1",JSON.stringify(saved));
    const done=new Set();
    const trip=mergeMissionSave(done,{});
    assert(!albumReady(done));
    assert.equal(trip.id,"taxi");assert.deepEqual(trip.records,saved.records);
    done.add(missing);
    assert(albumReady(done));
  }
});

// A minimal tree for the actual controller and panel. Inputs use the
// rendered buttons and real key bindings, never a reference to its Dash.
class Element {
  constructor(tag) {this.tag=tag;}
  className="";children=[];dataset={};style={};attrs={};isConnected=true;
  classList={toggle(){},add(){},remove(){}};
  focus(){} blur(){} closest(){return null;}
  get lastElementChild(){return this.children.at(-1);}
  setAttribute(k,v) {
    if(document.scene.fault==="panel"&&this.dataset.stage==="db-hello") throw Error("caption failed");
    this.attrs[k]=v;
  }
  async decode(){this.naturalWidth=1500;this.naturalHeight=450;}
  replaceWith(el){this.parent.append(el);this.remove();}
  click(){this.clicked=true;}
  append(...items) {
    for(const e of items) if(typeof e==="string") this.textContent=e;
    else {e.remove();this.children.push(e);e.parent=this;}
  }
  remove(){if(this.parent) this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=undefined;}
  replaceChildren(...items){this.children=[];this.append(...items);}
  after(...items){this.parent.append(...items);}
  find(test) {
    if(test(this)) return this;
    for(const child of this.children) {
      const result=child.find(test);
      if(result) return result;
    }
  }
  querySelector(s) {
    if(s==='button[data-mo="go"]') return this.find(e=>e.tag==="button"&&e.dataset.mo==="go");
    if(s.includes(" .")) {
      const split=s.indexOf(" .");
      return this.querySelector(s.slice(0,split))?.querySelector(s.slice(split+1));
    }
    return this.find(e=>s.startsWith(".")?s.split(/[ .]+/).filter(Boolean).every(k=>e.className.split(" ").includes(k)):e.tag===s);
  }
  querySelectorAll(s){return s.split(",").map(k=>this.querySelector(k.trim())).filter(Boolean);}
}
async function settle() {await new Promise(resolve=>setImmediate(resolve));}
function studio(t,lang="en") {
  let album;
  t.after(()=>{album?.dispose();prefs.modal="";});
  const store=origin(t),done=new Set(ids),ui=new Element("ui");
  const add=(root,name)=>{const item=new Element();item.className=name;root.append(item);return item;};
  const pause=add(ui,"panel pause"),hud=add(ui,"hud"),sheet=add(ui,"portfolio");
  add(hud,"dock");
  add(pause,"menu first");
  const photo={strips:[],lost:false,fault:"",frames:[],targets:new Set(),prints:[]};
  function canvas() {
    const node=new Element("canvas");
    photo.frames.push(node);
    node.getContext=()=>{
      if(photo.fault==="surface") return null;
      if(photo.fault==="setup") throw Error("canvas unavailable");
      return {
        createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
        putImageData(p,x,y,left,top,width,height){photo.strips.push([x+left,width,height,p.data[0]]);},
        drawImage(image){node.meta=image.meta;node.photo=image.src;},
      };
    };
    node.toDataURL=()=>node.meta.second?one:two;
    return node;
  }
  mock(t,"document",Object.assign(new EventTarget(),{
    prints:photo.prints,scene:photo,querySelector:()=>ui,createElement:tag=>tag==="canvas"?canvas():new Element(tag),
  }));
  mock(t,"window",new EventTarget());
  mock(t,"screen",{});
  mock(t,"innerHeight",720);
  mock(t,"innerWidth",1280);
  mock(t,"HTMLInputElement",class {});
  mock(t,"HTMLButtonElement",class {});
  const old={},initial=()=>false,previous={id:"my-route"},camera=new PerspectiveCamera(68,1.8,.1,1200);
  const renderer={
    shadowMap:{autoUpdate:true,needsUpdate:true},current:old,domElement:new EventTarget(),
    getContext:()=>({isContextLost:()=>photo.lost}),getRenderTarget(){return this.current;},
    getActiveCubeFace:()=>2,getActiveMipmapLevel:()=>1,
    setRenderTarget(target,face,level) {
      this.current=target;
      if(target===old) {photo.restored=[face,level];return;}
      if(photo.targets.has(target)) return;
      photo.targets.add(target);target.addEventListener("dispose",()=>photo.targets.delete(target));
    },
    render(){if(photo.fault==="render") throw Error("injected render failure");},
    readRenderTargetPixels(target,x,y,w,h,pixels){pixels[(h-1)*w*4]=84;},
  };
  const nav={snapshot:{destination:previous},clearRoute(){this.snapshot.destination=undefined;},
    setDestination(dest){this.snapshot.destination=dest;}};
  const handlers=new Map(),resources=new Set();
  const g={mode:"walk",lang,firstPerson:true,camera,renderer,quality:{mobile:true},input:{},focus:{...plaza},
    lock:initial,collider:{floor(){if(photo.fault==="camera") throw Error("camera failed");return 0;}},speed:0,
    on(id,fn){if(!handlers.has(id)) handlers.set(id,[]);handlers.get(id).push(fn);},
    emit(id,arg){if(!g.lock?.(id,arg)) for(const fn of handlers.get(id)??[]) fn(arg);},
    resource(id) {
      if(photo.fault===id) throw Error(id+" failed");
      resources.add(id);
      return {update(){},dispose(){resources.delete(id);}};
    },
    sound:{update(){},dispose(){},click(){},message(){},prop(){}}};
  prefs.modal="";
  const actions=Object.assign(createActions(g,()=>{}),{sheet});
  const controls=createControls(g,actions,{style:{setProperty(){}},classList:ui.classList,firstElementChild:{style:{}}});
  const host={actions,completed:()=>done,busy:()=>false,onShift:()=>false,clear:controls.clear,cancelGlide(){}};
  album=installPortfolio(g,nav,host);
  const action=k=>ui.find(e=>e.dataset.mo===k||e.dataset.monday===k);
  const stage=()=>hud.querySelector(".mo-live")?.dataset.stage;
  function click(k) {
    const b=action(k);
    assert(b&&!b.disabled,"missing or disabled "+k+" on "+stage());
    b.onclick({detail:0});
  }
  function key(code,repeat=false) {
    let stopped=false;
    album.key({code,repeat,key:code,preventDefault(){},stopImmediatePropagation(){stopped=true;}});
    return stopped;
  }
  function advanceTo(check,frames=270) {
    for(let n=0;n<frames&&!check();n++) {album.update(1/30);album.afterRender();}
    assert(check(),"stalled on "+stage());
  }
  async function begin(gps=false,cancel=false) {
    assert(g.personalMoto());
    assert.equal(store.disk.get("cdmx-turno-v1"),undefined,"legacy player with no breakfast receipt");
    album.open("nico");
    await settle();
    assert.equal(prefs.modal,"portfolio");
    click(gps?"gps":"jump");
    await settle();
    if(gps) {
      assert.equal(stage(),"trip");assert(!g.lock("action"));
      assert(g.lock("vehicle","taxi_rosa"),"garage swap blocked at destination");
      click("go");
      if(cancel) key("KeyQ");
      await settle();
      if(cancel) return;
    }
    assert.equal(stage(),"db-hello");
    assert.equal(g.firstPerson,false);assert(g.lock("vehicle","moto"));assert(g.lock("action"));
    assert(g.lock("photo",true)&&g.lock("teleport",{id:"elsewhere"}));
    assert.equal(resources.size,2);
  }
  function doneClean() {
    assert(!album.active()&&!album.camera());
    assert.equal(stage(),undefined);assert.equal(g.firstPerson,true);assert.equal(g.lock,initial);
    assert(!g.markRun&&!g.selfPortrait&&!g.portraitSpace);
    assert.equal(nav.snapshot.destination,previous);assert.equal(g.camera.fov,68);
    assert.equal(resources.size,0);assert.equal(photo.targets.size,0);
    assert.equal(renderer.current,old);
    assert.deepEqual(renderer.shadowMap,{autoUpdate:true,needsUpdate:true});
    controls.apply();
    assert.deepEqual(g.input,{x:0,y:0,gas:0,brake:0,handbrake:false,run:false,jump:false,lookX:0,lookY:0,zoom:0});
    assert.equal(jumpInput(g.input).pressed,false);
    assert(g.personalMoto());
  }
  return {store,done,g,ui,album,actions,host,action,click,key,stage,photo,begin,advanceTo,doneClean,resources};
}

await test("the return button honors the complete album, garage ownership, and competing activity locks",t=>{
  const s=studio(t);
  s.done.delete("roma");s.album.open("nico");assert.equal(prefs.modal,"");
  s.actions.open("pause");
  assert(!s.ui.querySelector(".pf-return"));
  s.actions.open("pause");s.done.add("roma");
  s.host.busy=()=>true;s.album.open("nico");assert.equal(prefs.modal,"");
  s.host.busy=()=>false;s.actions.open("pause");
  assert.equal(s.ui.querySelector(".pf-return").dataset.album,"true");
  assert(s.g.personalMoto());
  s.host.onShift=()=>true;assert(!s.g.personalMoto());
});

await test("album reprints carry the actual saved exposure and never redraw Tere’s already inked portrait",async t=>{
  const s=studio(t,"es"),a=await tab(),slow=sprint(6.12,{orange:true}),best=sprint(5.87);
  a.keep(sketch,two);a.keep(slow,one);a.keep(best);
  s.album.open("nico");
  await settle();
  for(const [kind,exposure,jpeg,title] of [["sprint",slow,one,"Doble-turno"],["sketch",sketch,two,"Dibujo-de-Tere"]]) {
    s.click(kind);
    await settle();
    assert.deepEqual(s.photo.prints.at(-1),{meta:{...exposure,lang:"es"},photo:jpeg,alreadyDrawn:true,width:2400,height:720});
    const link=s.ui.find(e=>e.download==="Foto-Roma-"+title+".jpg");
    assert(link?.clicked&&link.dataset.monday==="save");
    assert(s.photo.frames.every(frame=>frame.width===0&&frame.height===0));
  }
  assert.equal(s.photo.prints.length,2);
  check(a,"sprint",best,one,slow);
});

for(const outcome of ["sprint","sketch","assisted"]) {
  await test("legacy photo chapter through the real controls, three exposures and cleanup · "+outcome,async t=>{
    const s=studio(t,outcome==="sketch"?"es":"en");
    await s.begin(outcome==="assisted");
    s.key("KeyE");assert.equal(s.stage(),"db-pose");
    s.key("KeyE");assert.equal(s.stage(),"db-pose","Run waits for both opening strips");
    s.photo.lost=true;
    for(let i=0;i<15;i++) {s.album.update(1/30);s.album.afterRender();}
    assert(s.action("go").disabled);
    s.photo.lost=false;
    s.advanceTo(()=>!s.action("go").disabled);
    s.click("go");assert.equal(s.stage(),"db-dash");
    assert(s.g.markRun&&!s.g.selfPortrait);
    if(outcome==="sprint") {
      assert(s.key("KeyC")&&s.key("Tab"));assert.equal(prefs.modal,"");
      s.key("KeyB");
      assert(s.g.paused&&prefs.modal==="portfolio");
      s.key("KeyQ");assert(s.album.active());
      s.actions.sheet.querySelector(".first").onclick({detail:0});
      assert(!s.g.paused&&s.g.markRun);
    }
    if(outcome!=="sketch") {
      s.advanceTo(()=>!s.action("go").disabled);
      s.key("KeyW",true);assert(!s.action("go").disabled,"repeat cannot auto-grab");
      s.key("Space");assert(s.action("go").disabled);
      if(outcome==="assisted") {
        s.key("KeyR");assert(!s.action("nudge"));
        for(let n=0;n<210;n++) s.album.update(1/30);
      }
      s.advanceTo(()=>!s.action("go").disabled);
      s.click("go");
    }
    s.advanceTo(()=>s.stage()==="db-finish");
    assert.equal(!!s.g.selfPortrait,outcome!=="sketch");assert(!s.g.markRun);
    s.advanceTo(()=>s.stage()==="db-print");
    const print=s.ui.querySelector("canvas");
    assert.deepEqual([print.width,print.height],[2400,720]);
    assert.equal(print.meta.second,outcome!=="sketch");assert.equal(print.meta.guided,outcome==="assisted");
    assert(print.meta.ponytail&&print.meta.orange);
    assert.deepEqual(s.photo.strips,[[0,731,720,84],[731,938,720,84],[1669,731,720,84]]);
    assert.deepEqual(s.photo.restored,[2,1]);
    assert.equal(s.photo.targets.size,0);
    const saved=await tab(),kind=outcome==="sketch"?"sketch":"sprint";
    const {lang,...exposure}=print.meta;
    check(saved,kind,exposure,kind==="sketch"?two:one);
    assert(!saved.keepsake(kind==="sprint"?"sketch":"sprint"));
    s.click("go");
    assert.deepEqual(s.photo.prints[0],{meta:print.meta,photo:undefined,alreadyDrawn:true,width:2400,height:720});
    s.key("KeyZ");assert.equal(s.ui.querySelector(".db-zoom").attrs["aria-pressed"],"true");
    s.key("KeyR");assert.equal(s.stage(),"db-pose");assert.equal(print.width,0);
    s.key("KeyQ");s.doneClean();
  });
}

await test("leaving while the cast loads cannot install an orphaned scene",async t=>{
  const s=studio(t);
  await s.begin(true,true);
  s.doneClean();
});

await test("a failed sweep, camera or panel setup releases the cast and partially mounted UI before retry",async t=>{
  const s=studio(t);
  s.album.open("nico");await settle();
  s.photo.fault="sweep";
  s.click("jump");
  for(const [fault,next] of [["sweep","camera"],["camera","panel"],["panel",""]]) {
    await settle();
    assert.equal(s.stage(),"trip");
    assert.equal(s.resources.size,0,"leaked after "+fault+" failure: "+[...s.resources]);
    assert(!s.ui.querySelector(".db-clock")&&!s.ui.querySelector(".db-mount"));
    assert(s.g.firstPerson&&!s.g.selfPortrait&&!s.g.markRun&&!s.g.portraitSpace);
    s.photo.fault=next;
    s.click("go");
  }
  await settle();
  assert.equal(s.stage(),"db-hello");
  s.key("KeyQ");s.doneClean();
});

await test("a missing canvas, failed setup or interrupted exposure allows retake, then mid-run exit",async t=>{
  const s=studio(t);
  await s.begin();
  for(const fault of ["setup","surface","render"]) {
    s.photo.fault=fault;
    s.key(fault==="setup"?"KeyE":"KeyR");
    s.advanceTo(()=>s.stage()==="db-print");
    assert(!s.action("go"));assert(s.action("back"));
    assert.equal(s.photo.targets.size,0);
    assert(!s.store.disk.has(key));
  }
  s.photo.fault="";
  s.key("KeyR");s.advanceTo(()=>!s.action("go").disabled);s.key("KeyE");
  assert.equal(s.stage(),"db-dash");
  // Inject held movement at the controls layer and leave without sending
  // the pointer-up or key-up. No component of the next walk can carry it.
  const canvas=s.g.renderer.domElement;
  const finger=(type,x,y)=>canvas.dispatchEvent(Object.assign(new Event(type),
    {pointerType:"touch",pointerId:1,clientX:x,clientY:y}));
  finger("pointerdown",100,300);finger("pointermove",155,256);
  for(const code of ["ShiftLeft","Space"]) window.dispatchEvent(Object.assign(new Event("keydown"),{code}));
  Object.assign(s.g.input,{lookX:12,lookY:6,zoom:-1});
  assert(s.g.input.x>0&&s.g.input.y>0&&s.g.input.run&&s.g.input.jump&&jumpInput(s.g.input).pressed);
  s.key("KeyQ");s.doneClean();
});

hooks.deregister();
