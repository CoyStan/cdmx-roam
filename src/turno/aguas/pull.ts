// The camera looks down the row in +Z, so screen left is positive X.
// Coordinates are also the two wrist targets and the physical eyelets.
const clip=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const ease=(v:number)=>{ const t=clip(v,0,1); return t*t*(3-2*t); };
export type Ask="left"|"right"|"up"|"down"|"hold"|"hook";
export const rollSeconds=[6.4,8.7,9.6] as const;

export function pull(table:number,guided=false) {
  let x=0,y=0,age=0,delay=0,still=0;
  const shelf=table===1, canopy=table===2;
  const state={
    run:0,sway:0,level:1.14,gust:0,guided,snag:false,clean:!guided,hooked:false,
    ask:"hold" as Ask, paused:false, obstacle:false, wind:0,
  };
  function shift(dx:number,dy:number) {
    if (state.hooked || state.guided || !Number.isFinite(dx+dy)) return;
    x=clip(x-dx,-.44,.44);
    y=clip(y+dy,-.46,.62);
  }
  function assist() {
    if (state.hooked) return;
    state.guided=!state.guided;
    if (state.guided) state.clean=false;
  }
  function tick(dt:number) {
    if (state.hooked || !(dt>0)) return;
    // Hold the current interaction point when the game has been suspended.
    dt=Math.min(.083,dt);
    age+=dt;
    const p=state.run;
    const start=ease(p/.23), home=ease((p-.62)/.22);
    const gust=(shelf ? .176 : canopy ? .18-.35*home : -.18)*start;
    const surge=(canopy?.31:shelf?-.065:0)*start*(1-home);
    const desired=shelf?.416*start*(1-home):0;
    state.wind=gust;
    state.gust=clip(gust*3.6+.21*Math.sin(age*4.65)+.14*Math.sin(age*2.3),-1,1);
    if (state.guided) {
      const rate=1-Math.exp(-dt*7);
      x+=(-gust-x)*rate; y+=(desired-surge-y)*rate;
    }
    const passage=canopy && p>=.293 && p<=.44;
    const stack=shelf && p>=.359 && p<=.58;
    const side=clip(x+gust,-.34,.34), high=clip(1.14+y+surge,.995,1.72);
    const follow=1-Math.exp(-dt*9);
    const toX=passage?clip(side,-.032,.032):Math.abs(side)<.049?0:side;
    const toY=passage?Math.min(high,1.124):stack?Math.max(high,1.454):high;
    state.sway+=(toX-state.sway)*follow;
    state.level+=(toY-state.level)*follow;
    const left=state.sway<-.052, right=state.sway>.052;
    // The whole pass band must be wider than one .145 m button tap.
    const target=shelf && p<.618?1.525:canopy && p<.53?1.068:1.14;
    const dx=left?"left":right?"right":undefined;
    const dy=state.level<target-.081?"up":state.level>target+.081?"down":undefined;
    const highBin=shelf && p<.58, hood=canopy && p<.44;
    state.obstacle=highBin || hood;
    // First ask for clearance, then centre on the hooks. A late move
    // costs a clean table, never the books or a new attempt.
    state.ask=highBin || hood ? dy??dx??"hold":dx??dy??(p>=.963?"hook":"hold");
    let barrier=1;
    if (highBin && !stack && (state.level<1.443 || Math.abs(state.sway)>.278)) {
      barrier=.358;
      if (state.level<1.443) state.ask="up";
      else if (dx) state.ask=dx;
    }
    if (hood && !passage && (state.level>1.154 || Math.abs(state.sway)>.039)) {
      barrier=.292;
      if (state.level>1.154 && !dx) state.ask="down";
    }
    if (p>=.93 && (dx || dy)) barrier=Math.max(p,.973);
    const step=dt/rollSeconds[table];
    state.paused=p>=barrier-.00001 && (barrier<1 || !!(dx || dy));
    if (state.paused) {
      still+=dt;
      if (still>.54) {state.clean=false;state.snag=true;}
      if (hood && !passage && Math.abs(state.sway)>.039 && !dy)
        state.ask=state.sway<0?"left":"right";
      if (hood && !passage && state.level>1.154 && !dx) state.ask="down";
    } else {
      still=0;
      if (p<1) state.run=Math.min(barrier,p+step);
    }
    if (state.run>=.973 && !dx && !dy) {
      delay+=dt;
      if (delay>.32) {
        state.run=1;state.sway=0;state.level=1.14;
        state.hooked=true;state.paused=false;
      }
    } else delay=0;
  }
  return {state,tick,shift,assist};
}
