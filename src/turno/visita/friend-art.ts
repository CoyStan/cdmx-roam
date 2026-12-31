import type { PrintId } from "./save";

// Close-ups occupy a corner of the live shot. Only the active prop is
// mounted. Progress follows the hand, without an animation loop or timers.
function jar() {
  return `
    <defs>
      <path id="visit-belly" d="M89 53H197Q193 76 203 92Q225 126 186 159Q172 173 170 181H116Q114 172 100 159Q61 126 83 92Q93 76 89 53Z"/>
      <clipPath id="visit-atole"><use href="#visit-belly"/></clipPath>
    </defs>
    <ellipse cx="152" cy="182" rx="67" ry="7" fill="#081a30"/>
    <path d="M195 86C251 38 266 124 191 146" fill="none" stroke="#ffcd88" stroke-width="18"/>
    <path d="M195 86C251 38 266 124 191 146" fill="none" stroke="#bb512f" stroke-width="11"/>
    <use href="#visit-belly" fill="#923b2b" stroke="#ffcf91" stroke-width="6"/>
    <g clip-path="url(#visit-atole)">
      <g data-liquid>
        <path d="M52 0H240V170H52Z" fill="#ff836c"/>
        <ellipse cx="143" rx="75" ry="7" fill="#ffc5a4"/>
        <path d="M80 -1Q140 8 207 -1" stroke="#fff4cc" fill="none" stroke-width="4"/>
        <g data-foam fill="#fff5d3">
          <circle cx="112" r="6"/><circle cx="121" cy="-4" r="4"/>
          <circle cx="150" cy="-4" r="8"/><circle cx="161" cy="-9" r="6"/>
          <circle cx="177" cy="-3" r="8"/><circle cx="137" cy="-1" r="5"/>
          <path d="M101 -3l9 -3m15 4l4 2m45 -5l7 -2" stroke="#8a3d25" stroke-width="3"/>
        </g>
      </g>
      <path d="M91 83Q63 144 134 169H88L53 110Z" fill="#69232b" opacity=".33"/>
      <path d="M83 113Q128 128 204 114V165Q136 181 78 153Z" fill="#10756c" stroke="#ffdf99" stroke-width="5"/>
      <g fill="#fff5d8">
        <path d="M143 141Q99 137 126 124Q141 119 143 141Q138 101 155 121Q159 129 143 141Q170 107 169 134Q166 145 143 141Q166 149 151 158Q141 159 143 141Q134 169 121 148Q119 140 143 141"/>
        <circle cx="101" cy="134" r="4"/><circle cx="185" cy="134" r="4"/>
        <circle cx="143" cy="140" r="8" fill="#ffac20"/>
      </g>
    </g>
    <path d="M91 51Q143 43 195 51" fill="none" stroke="#702624" stroke-width="9"/>
    <g data-whisk>
      <path d="M145 7V77" stroke="#71331f" stroke-width="13"/>
      <path d="M145 7V74" stroke="#f9b86a" stroke-width="9"/>
      <path d="M135 10H155M137 21H153M132 64H158M133 73H157" stroke="#b86b37" stroke-width="7"/>
    </g>
    <path d="M89 52Q142 60 197 52" fill="none" stroke="#ffc779" stroke-width="10"/>
    <g data-mark fill="#ffbb2e">
      <path d="M51 66L73 77L51 88ZM234 66L212 77L234 88Z"/>
      <path d="M82 77H205" stroke="#192933" stroke-width="6"/>
      <path d="M82 77H205" stroke="currentColor" stroke-dasharray="9 7" stroke-width="3"/>
    </g>
    <path data-level d="M46 0H77" stroke="#ff8e76" stroke-width="7"/>
    <g fill="none" stroke="#ffead5" stroke-width="4" opacity=".82">
      <path d="M104 38C114 25 94 24 106 9M174 39C184 26 164 26 176 16"/>
    </g>`;
}

// Explicit lengths keep each stripe of the ribbon aligned on SVG
// implementations that ignore pathLength on inherited dash patterns.
const lengths=[92,82,300];
function ribbon() {
  const strands = ["M153 104C131 115 80 116 68 94","M68 94C46 64 73 34 101 53",
    "M101 53C141 73 153 136 207 104C271 68 218 19 180 66L149 97"];
  return `
    <path d="M149 4L148 93C189 139 124 141 161 191" stroke="#ffe491" stroke-width="5" fill="none"/>
    <path d="M110 -2Q122 31 149 26Q181 28 191 -2M148 22L135 37H162Z" fill="#ff8cae" stroke="#ffb2bb" stroke-width="3"/>
    <path d="M137 94Q128 133 70 149L95 154L88 178Q137 150 149 114Q165 153 202 168L195 150L216 144Q172 128 161 95Z"
      fill="#da2a6a" stroke="#ff83a2" stroke-width="4"/>
    <g fill="none">
      ${strands.map(path=>`<path d="${path}" stroke-dasharray="3 8" stroke-width="3" stroke="#ffe5b7" opacity=".75"/>`).join("")}
      ${strands.map((path,i)=>`<g data-loop stroke-dasharray="${lengths[i]}" stroke-dashoffset="${lengths[i]}" stroke-linecap="butt">
        <path d="${path}" stroke-width="23" stroke="#b61053"/>
        <path d="${path}" stroke-width="16" stroke="#ff6b9e"/>
        <path d="${path}" stroke-width="4" stroke="#ffdab8"/>
      </g>`).join("")}
    </g>
    <g data-bow>
      <rect x="133" y="81" width="33" height="32" rx="12" fill="#ef3579" stroke="#ff93af" stroke-width="4"/>
      <circle cx="150" cy="96" r="9" fill="#ffcb48"/>
    </g>
    <g data-arrow fill="none" stroke="#ffdb64" stroke-width="7">
      <path d="M-16 0H16M5 -11L16 0L5 11"/>
    </g>`;
}

function negative() {
  // Keep the couple soft while the taxi, loose ticket and mirror resolve.
  // The lens samples the very same drawing at twice its printed scale.
  return `
    <defs>
      <clipPath id="visit-lens"><circle r="42"/></clipPath>
      <g id="visit-print">
        <rect x="8" y="13" width="284" height="173" fill="#fff1ca"/>
        <rect x="17" y="22" width="266" height="146" fill="#e6bc89"/>
        <path fill="#97765b" d="M26 124V75H123V59H145Q144 39 163 33L167 25L172 33Q193 39 192 59H210V74H275V124Z"/>
        <path stroke="#ffe6ad" stroke-dasharray="8 7" stroke-width="31" d="M30 97H277"/>
        <path d="M17 118H283V168H17Z" fill="#91634e"/>
        <path d="M17 162L31 106L70 99L137 58H240L269 84L283 107V162Z" fill="#44443e"/>
        <path d="M105 96L143 65H181V96ZM189 65H236L259 96H189Z" fill="#b59773"/>
        <path d="M27 137H283M124 105H271" stroke="#efc096" stroke-width="4"/>
        <path d="M131 144H283" stroke="#201f28" stroke-width="5"/>
        <circle cx="215" cy="147" r="21" fill="#242230"/><circle cx="215" cy="147" r="11" fill="#f4d594"/>
        <path d="M188 58V44H211V58" fill="#222027"/>
        <g id="visit-pair">
          <path d="M46 168L51 115Q54 92 81 94Q101 97 106 122L110 168Z" fill="#322531"/>
          <circle cx="78" cy="82" r="17" fill="#40302e"/>
          <path d="M78 98L90 105L80 130L68 101Z" fill="#f4d094"/>
          <path d="M94 168L113 123Q110 97 129 94Q154 88 157 110L180 168Z" fill="#ffe4b9"/>
          <circle cx="131" cy="80" r="17" fill="#654236"/>
          <path d="M136 110Q127 141 87 128" stroke="#db9874" stroke-width="10" fill="none"/>
        </g>
        <g data-blurs>
          <use href="#visit-pair" x="7" opacity=".4"/><use href="#visit-pair" x="-8" opacity=".2"/>
        </g>
        <g data-sharp opacity="0">
          <path d="M67 78Q76 82 89 76Q92 96 78 96Q65 95 67 78M118 76Q131 78 139 71Q143 93 128 94Q117 92 118 76" fill="#de996d"/>
          <path d="M75 83h1M84 82h1M121 81h1M130 80h1M76 89Q81 93 85 88M123 87Q127 91 130 86" fill="none" stroke="#4d2a2a" stroke-width="2"/>
          <path d="M107 69L116 68L119 60L122 68L130 69L122 72L121 79L116 73Z" fill="#fff4cb"/>
        </g>
        <path d="M79 102L84 109L78 137L72 109Z" fill="#8c4435"/>
        <g transform="translate(78 117) rotate(-15)">
          <path d="M-10 -6H10V5H-10Z" fill="#ffdf85"/>
          <path d="M-6 -3V2M5 -3V2" stroke="#b15632" stroke-width="2"/>
        </g>
        <path d="M237 92L222 68" stroke="#39312f" stroke-width="6"/>
        <rect x="199" y="43" width="48" height="31" rx="11" stroke="#332d30" stroke-width="5" fill="#ffdca6"/>
        <path d="M208 69Q208 59 215 58Q212 44 222 48Q232 47 231 58Q239 60 239 69Z" fill="#5f3933"/>
        <circle cx="223" cy="55" r="6" fill="#efbb7e"/>
        <path d="M219 53h.5M225 53h.5" stroke="#392834" stroke-width="1.5"/>
        <rect x="213" y="55" width="16" height="11" rx="2" fill="#302934"/>
        <circle cx="220" cy="61" r="3" stroke="#d4ae80" stroke-width="1.5" fill="#393035"/>
        <path d="M24 37L147 27M182 25L159 164M245 159L274 108" opacity=".35" stroke="#fffdd4" stroke-width=".9"/>
      </g>
    </defs>
    <use href="#visit-print"/>
    <g data-glass>
      <path d="M28 29L58 58" stroke="#172142" stroke-width="14"/>
      <g clip-path="url(#visit-lens)"><use data-view href="#visit-print"/></g>
      <circle r="43" fill="none" stroke="#192c43" stroke-width="9"/>
      <circle data-rim r="43" fill="none" stroke="#ffce6c" stroke-width="4"/>
      <path d="M-31 -15Q-22 -33 -5 -34" fill="none" stroke="#fffae2" stroke-width="4" opacity=".8"/>
    </g>`;
}

export function createHandwork(root:HTMLElement,id:PrintId) {
  const card=document.createElement("div");
  card.className="visit-hands";
  card.setAttribute("aria-hidden","true");
  card.innerHTML=`<svg viewBox="0 0 300 194" stroke-linecap="round" stroke-linejoin="round">${({vera:jar,lola:ribbon,tere:negative})[id]()}</svg>`;
  root.querySelector(".mo-bottom")!.prepend(card);
  const el=(name:string)=>card.querySelector<SVGElement>("[data-"+name+"]")!;
  const loops=card.querySelectorAll<SVGGElement>("[data-loop]");
  return {
    pour(level:number,aligned:boolean) {
      const height="translate(0 "+(155-level*100).toFixed(1)+")";
      el("liquid").setAttribute("transform",height);
      el("level").setAttribute("transform",height);
      el("level").style.display=aligned ? "none" : "";
      el("whisk").style.display=el("foam").style.display="none";
      el("mark").style.fill=el("mark").style.color=aligned ? "#8afad7" : "#ffd556";
    },
    whisk(step:number,stroke:number) {
      el("mark").style.display=el("level").style.display="none";
      el("liquid").setAttribute("transform","translate(0 77)");
      el("whisk").style.display=el("foam").style.display="";
      el("foam").style.opacity=String(.22+(step+stroke)*.26);
      const angle=step===3 ? 0 : (step===1 ? -1 : 1)*(22-44*stroke);
      el("whisk").setAttribute("transform","rotate("+angle+" 145 75)");
    },
    tie(step:number,stroke:number) {
      loops.forEach((loop,i)=>loop.setAttribute("stroke-dashoffset",String(lengths[i]*(i<step ? 0 : i>step ? 1 : 1-stroke))));
      el("bow").style.display=step===3 ? "" : "none";
      el("arrow").style.display=step===3 ? "none" : "";
      if (step<3) el("arrow").setAttribute("transform",[
        "translate(100 82) rotate(180)","translate(39 68) rotate(-90)","translate(200 34)",
      ][step]);
    },
    scan(x:number,step:number,enlarged:boolean) {
      // The successful film delivery developed the *adjacent* frame.
      // Pull it out for Mom, with the couple in focus this time.
      const sharp=enlarged && step===2;
      el("blurs").setAttribute("opacity",sharp ? "0" : "1");
      el("sharp").setAttribute("opacity",sharp ? "1" : "0");
      const y=117-(x-78)*59/144;
      el("glass").setAttribute("transform","translate("+x+" "+y+")");
      el("view").setAttribute("transform","scale(2) translate("+(-x)+" "+(-y)+")");
      el("rim").setAttribute("stroke",step>0 && (x===78 || x===222) ? "#8afad7" : "#ffce6c");
    },
    hidden(on:boolean) { card.hidden=on; },
    dispose() { card.remove(); },
  };
}
