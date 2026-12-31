import type { Game } from "../../core/types";

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Two damped surface slopes in cup space. One unit reaches the lid.
// A splash against it is fine; sustained pressure or a hard hit breaks the seal.
export function createCup() {
  let speed = 0, heading = 0, lean = 0, sampled = false;
  let side = 0, forward = 0, sideRate = 0, forwardRate = 0;
  let volume = 100, pressure = 0, warning = 0, splash = 0;

  function spill(amount: number) {
    const before = volume;
    // The sleeve and bottom of the cup protect the last third.
    volume = Math.max(35, volume - amount - (before === 100 ? 4 : 0));
    if (before > volume && splash <= 0) splash = .48;
  }

  return {
    get percent() { return Math.round(volume); },
    get side() { return side; },
    get forward() { return forward; },
    get warning() { return warning > 0; },
    get splash() { return splash; },
    intact: () => volume === 100,

    // 'crash' supplies the normal component of impact speed divided by 15.
    bump(force: number) {
      const k = clamp(force, 0, 1);
      forwardRate += 17 * k;
      if (k >= .25) warning = .85;
      if (k >= .4) spill(26 * (k - .35));
    },

    step(dt: number, v: number, h: number, roll: number) {
      if (dt <= 0) return;
      // Don't treat a new ride, tab suspension or reposition as a sudden stop.
      if (!sampled || dt > .25) {
        sampled = true;
        speed = v; heading = h; lean = roll;
        return;
      }
      const delta = heading - h;
      const yaw = (delta - Math.round(delta / (2 * Math.PI)) * 2 * Math.PI) / dt;
      // The inside lean of the bike partly counters the outside rise of the liquid.
      // Full brake just after a burst of gas briefly sloshes harder than a
      // steady stop. Calibrate the fore/aft axis against that peak. The rider
      // still has to bank through turns and keep clear of traffic.
      const lateral = (speed + v) * .5 * yaw;
      // Average roll over the same interval as yaw to keep low-fps turns fair.
      const bank = (lean + roll) * .5;
      const x = clamp((lateral * Math.cos(bank) - 9.81 * Math.sin(bank)) / 8.4, -1.8, 1.8);
      const y = clamp((speed - v) / (dt * 20.5), -1.45, 1.45);
      speed = v; heading = h; lean = roll;
      const count = Math.ceil(dt * 120), step = dt / count;
      for (let i = 0; i < count; i++) {
        sideRate += (110 * (x - side) - 11 * sideRate) * step;
        forwardRate += (110 * (y - forward) - 11 * forwardRate) * step;
        side += sideRate * step;
        forward += forwardRate * step;
        warning -= step;
        splash -= step;

        const slope = Math.hypot(side, forward);
        const rim = 1 + (100 - volume) * .018;
        if (slope > rim * .95) warning = .75;
        // Build pressure only while pushing on the lid, with a brief grace period
        // for steering corrections. More headroom slows any further spills.
        pressure = clamp(pressure + (slope - rim) * step, 0, .055);
        if (pressure >= .055 && slope > rim) spill(65 * (slope - rim) * step);
      }
    },
  };
}

let cupId = 0;
const motion = typeof matchMedia === "undefined" ? null : matchMedia("(prefers-reduced-motion: reduce)");

export function createAtole(g: Game) {
  const cup = createCup(), clip = "atole-" + ++cupId;
  const element = document.createElement("div");
  element.className = "pf-atole";
  element.style.cssText = `box-sizing:border-box;display:flex;align-items:center;width:174px;height:64px;
    gap:3px;padding:0 10px 0 1px;border-radius:16px;color:#fff1cf;background:rgba(13,38,57,.96);
    border:1px solid #fff1cf52;box-shadow:0 3px 12px #112b4138;pointer-events:none;
    text-align:left;white-space:nowrap;letter-spacing:0;font:600 15px/1 "Barlow Condensed","Arial Narrow",sans-serif`;
  // A clear cup with a guava half stamped on its sleeve. The liquid, foam and
  // fill mark share the same clipped space, while drops can arc past the rim.
  element.innerHTML = `
    <svg viewBox="0 0 56 64" width="54" height="62" aria-hidden="true" style="flex:none">
      <defs><clipPath id="${clip}"><path d="M11 16H45L40 56Q28 60 16 56Z"/></clipPath></defs>
      <g data-steam stroke="#fff1cf" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".7">
        <path d="M21 9Q23 7 20 4M28 9C32 5 24 5 28 1M35 9Q33 7 36 4"/>
      </g>
      <g data-cup>
        <path d="M10 15H46L41 57Q28 61 15 57Z" fill="#a5cdde" fill-opacity=".26" stroke="#fff1cf" stroke-width="1.8"/>
        <g clip-path="url(#${clip})">
          <g data-liquid>
            <path d="M-4 22H60V79H-4Z" fill="#ff7399"/>
            <ellipse cx="28" cy="22" rx="24" ry="3" fill="#ffc1cd"/>
            <path d="M-1 21Q13 24 27 21T57 21" stroke="#fff1cf" stroke-width="1.5" fill="none"/>
          </g>
          <path d="M16 18L20 57" stroke="white" stroke-width="2.5" opacity=".48"/>
          <path d="M39 19L34 59" stroke="#54273d" stroke-width="5" opacity=".15"/>
          <path d="M38 22H47" stroke="#112b41" stroke-width="2"/>
          <path d="M40 28h4M39 34h4M38 40h4M37 46h4" stroke="#fff1cf" stroke-width="1.5"/>
          <path d="M5 35Q21 38 37 36L35 53Q19 54 7 51Z" fill="#07525c" stroke="#ffb829" stroke-width="1.4"/>
        </g>
        <path d="M13 10H43L46 14H10Z" fill="#fff1cf"/>
        <rect x="7" y="13" width="42" height="4.5" rx="2" fill="#ffb829"/>
        <path d="M26 39Q15 38 17 31Q25 30 26 39M26 39Q26 30 34 31Q34 38 26 39" fill="#73f3c7"/>
        <circle cx="26" cy="44" r="8" fill="#ff607e" stroke="#fff1cf" stroke-width="2"/>
        <path d="M23 44h.1M28 42h.1M27 47h.1" stroke="#112b41" stroke-width="2" stroke-linecap="round"/>
      </g>
      <g data-drop fill="#ff93af" opacity="0"><circle r="2.6"/><circle cx="-3" cy="6" r="1.4"/></g>
    </svg>
    <div style="flex:1;min-width:0;display:grid;gap:5px">
      <div style="display:flex;align-items:center;justify-content:space-between;font-size:17px">
        <span style="font:italic 900 16px/1 Turno,sans-serif">ATOLE</span>
        <span data-value style="font-variant-numeric:tabular-nums"></span>
      </div>
      <div role="meter" aria-valuemin="0" aria-valuemax="100"
        style="height:6px;border-radius:6px;overflow:hidden;background:#ffffff30">
        <div data-bar style="height:100%;transform-origin:left;background:#ff93af;border-radius:inherit"></div>
      </div>
      <div data-note role="status" style="font-size:15px;line-height:16px"></div>
    </div>`;

  const select = <T extends Element = HTMLElement>(name: string) => element.querySelector<T>(`[data-${name}]`)!;
  const drink = select<SVGGElement>("cup"), liquid = select<SVGGElement>("liquid");
  const steam = select<SVGGElement>("steam"), drop = select<SVGGElement>("drop");
  const note = select("note"), bar = select("bar"), value = select("value"), meter = bar.parentElement!;
  let last = -1, status = -1, angle = 0, slope = 0, wave = 0, time = 0, steamY = 0;
  let dropSide = 0;

  function render(dt: number, roll: number) {
    const reduced = !!motion?.matches, es = g.lang === "es";
    const fill = cup.percent, state = cup.intact() ? cup.warning ? 1 : 0 : 2;
    const key = state + (es ? 3 : 0);
    if (status !== key) {
      status = key;
      meter.setAttribute("aria-label", es ? "Atole de guayaba" : "Guava atole");
      note.textContent = es ? ["Intacto · +$25", "¡Más suave!", "Sin extra · Sigue"][state]
        : ["Intact · +$25", "Ease off!", "No tip · Ride on"][state];
      note.style.color = ["#73f3c7", "#ffb829", "#ff93af"][state];
    }
    const tilt = reduced ? 0 : Math.round(roll * 16);
    if (tilt !== angle) {
      angle = tilt;
      drink.setAttribute("transform", `rotate(${tilt} 28 36)`);
    }
    const surface = reduced ? 0 : Math.round(cup.side * 15);
    const lift = reduced ? 0 : Math.round(3 * cup.forward);
    if (last !== fill || slope !== surface || wave !== lift) {
      slope = surface; wave = lift;
      liquid.setAttribute("transform", `translate(0 ${(100-fill)*.35-lift}) rotate(${surface} 28 22)`);
    }
    if (last !== fill) {
      last = fill;
      value.textContent = fill + "%";
      meter.setAttribute("aria-valuenow", String(fill));
      bar.style.transform = `scaleX(${fill / 100})`;
    }
    time += dt;
    const y = reduced ? 0 : Math.round(1.4 * Math.sin(time * 3));
    if (steamY !== y) {
      steamY = y;
      steam.setAttribute("transform", `translate(0 ${y})`);
    }
    if (!reduced && cup.splash > 0) {
      const t = 1 - cup.splash / .48;
      // A droplet keeps its initial trajectory as the drink settles.
      if (!dropSide) dropSide = cup.side > 0 ? -1 : 1;
      const x = 28 + dropSide * (20 + 5*t);
      drop.setAttribute("transform", `translate(${x} ${15 - 34*t + 74*t*t})`);
      drop.setAttribute("opacity", String(Math.min(1, 4 * (1 - t))));
    } else if (dropSide) {
      drop.setAttribute("opacity", "0");
      dropSide = 0;
    }
  }

  render(0, 0);
  return {
    element,
    bump: cup.bump,
    intact: cup.intact,
    update(dt: number) {
      const roll = g.deliveryBike?.()?.roll ?? 0;
      cup.step(dt, g.speed, g.heading, roll);
      render(dt, roll);
    },
    dispose() { element.remove(); },
  };
}
