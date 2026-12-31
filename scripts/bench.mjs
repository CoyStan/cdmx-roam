// The test bench that the browser bots install in the page before the game loads.
// This machine draws WebGL on the CPU, far below one frame a second when it is busy. The game is left as it is;
// the test page only skips the GL draw calls of the frames nobody looks at, and can hold the clock while a
// stretch is filmed frame by frame. A run sent to the score service always uses the real clock.
// It runs in the page: keep it self-contained.
export function bench() {
  const real = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
  const bench = window.__bench = { draw: true, virtual: false, step: 50, offset: 0, now: 0, pending: null, js: [], frames: 0 };
  const P = WebGL2RenderingContext.prototype;
  for (const k of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"]) { const f = P[k]; P[k] = function (...a) { if (bench.draw) return f.apply(this, a); }; }
  const ext = P.getExtension; P.getExtension = function (name) {
    const e = ext.call(this, name);
    if (e && name === "WEBGL_multi_draw" && !e.__gated) { e.__gated = true; for (const k of ["multiDrawArraysWEBGL", "multiDrawElementsWEBGL", "multiDrawArraysInstancedWEBGL", "multiDrawElementsInstancedWEBGL"]) { const f = e[k]; if (f) e[k] = function (...a) { if (bench.draw) return f.apply(e, a); }; } }
    return e;
  };
  performance.now = () => bench.virtual ? bench.now : real() - bench.offset;
  const timed = (cb, t) => { const t0 = real(); cb(t); bench.frames++; if (bench.js.length < 40000) bench.js.push(real() - t0); };
  window.requestAnimationFrame = (cb) => { if (bench.virtual) { (bench.pending ??= []).push(cb); return 0; } return raf(() => timed(cb, performance.now())); };
  bench.hold = (on, step = 50) => { // Lock-step: every frame is `step` ms of game time, however long it takes to draw.
    if (on === bench.virtual) return; bench.step = step;
    if (on) { bench.now = performance.now(); bench.virtual = true; } else { bench.virtual = false; bench.offset = real() - bench.now; const list = bench.pending ?? []; bench.pending = null; for (const cb of list) window.requestAnimationFrame(cb); }
  };
  bench.advance = () => { const list = bench.pending ?? []; bench.pending = null; bench.now += bench.step; for (const cb of list) timed(cb, bench.now); return list.length; };
}
