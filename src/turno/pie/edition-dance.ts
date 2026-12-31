type Brush = CanvasRenderingContext2D;

/** A cut-paper interpretation for issues kept without the local JPEG.
 * The arch of the dancers' hands echoes the archival photograph. */
export function dancePrint(c: Brush,x: number,y: number,w: number,h: number,old: boolean) {
  c.save();
  c.beginPath(); c.rect(x,y,w,h); c.clip();
  const scale = Math.max(w/900,h/600);
  c.translate(x+w*.5-450*scale,y+h*.5-300*scale);
  c.scale(scale,scale);
  const dark = old ? "#1e2124" : "#101d36", light = "#fff1ce";
  const day = old ? "#adb1b0" : "#77b8df", gold = old ? "#dad9cc" : "#ffca4d";
  const red = old ? "#64635f" : "#e64826", teal = old ? "#434744" : "#106b65";
  const skin = old ? "#bcb6a6" : "#be6644", shadow = old ? "#7e7e79" : "#863d35";
  function paper(d: string,color: string) {
    c.fillStyle = color; c.fill(new Path2D(d));
  }
  function dot(x: number,y: number,r: number,color: string) {
    c.fillStyle = color; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
  }
  function band(x: number,y: number,w: number,h: number,color: string) {
    c.fillStyle = color; c.fillRect(x,y,w,h);
  }
  band(-20,-60,940,680,day);
  for (let i=0; i<24; i++) {
    const px = i*42-20, py = 105+66*Math.sin(i*.63)+16*Math.cos(i*.34);
    dot(px,py,62,teal);
    dot(px,py+77,68,dark);
  }
  band(-20,189,940,240,dark);
  for (let i=-2; i<=2; i++) {
    c.save();
    c.translate(450+185*i,20+31*Math.abs(i));
    paper("M-70 366V31H-51V16H-36V3H36V16H51V31H70V366Z",light);
    band(-56,51,112,303,teal);
    for (let j=0; j<7; j++) {
      c.fillStyle = j%2 ? gold : red;
      c.beginPath(); c.moveTo(0,288); c.lineTo(j*14-49,74); c.lineTo(j*14-35,74); c.fill();
    }
    dot(0,288,27,gold);
    for (const dx of [-18,0,18]) band(dx-4,17,8,51,dark);
    c.restore();
  }
  band(-20,354,940,266,gold);
  for (let i=0; i<4; i++) {
    band(-20,360+i*18,940,12,light);
    band(-20,372+i*18,940,6,shadow);
  }
  paper("M34 538L364 487L814 516L595 526L727 564L370 537L151 554L282 531Z",old ? shadow : "#ce742b");

  // Mirror the figures around the sun. Different footwork and sleeves
  // keep the mother and her adult child distinct even at thumbnail size.
  function dancer(mom: boolean) {
    c.save();
    if (mom) { c.translate(900,0); c.scale(-1,1); }
    const shirt = mom ? (old ? light : red) : (old ? dark : "#234fc0");
    const pants = mom ? teal : dark;
    paper("M271 275L306 285L282 382L207 478L173 466L235 366Z",pants);
    paper("M207 478L180 510L165 501L158 463L175 453Z",dark);
    paper("M301 277L354 278L344 379L386 493L344 504L292 391L276 344Z",pants);
    paper("M344 498L384 491L402 508L421 515L418 525L343 522Z",dark);
    if (!mom && old) {
      paper("M265 275Q244 330 134 363Q211 431 362 391L398 372L343 273Z",dark);
      for (let i=0; i<5; i++) for (let j=0; j<5+i*2; j++) dot(266-19*i+15*j,300+18*i,3,light);
    }
    paper("M282 170L216 236L125 205L112 217Q173 276 224 271L289 225Z",skin);
    paper("M131 211L111 193L97 204L113 219Z",skin);
    paper("M243 197L286 161L334 176L365 221L347 275L362 302L249 289L268 232L225 222Z",shirt);
    paper("M281 115L321 117L323 170L301 188L277 165Z",shadow);
    paper("M275 116Q284 74 323 93L338 125L349 135L340 140L336 157Q309 167 282 142Z",skin);
    paper("M289 150Q253 147 257 111Q259 71 300 74Q331 73 337 101Q309 109 292 103L298 131L283 121Z",dark);
    dot(284,132,5,gold);
    dot(323,122,3,dark);
    paper("M314 141L336 139Q326 155 314 141Z",light);
    if (mom && !old) {
      dot(262,89,21,dark);
      paper("M264 107Q282 68 328 95Q301 90 264 107Z",light);
      c.strokeStyle = dark; c.lineWidth = 5;
      c.beginPath(); c.arc(323,122,11,0,Math.PI*2); c.stroke();
      band(285,116,28,4,dark);
      paper("M264 164L286 159L289 290L267 333L251 326Z",light);
      for (let i=0; i<4; i++) band(255+i*1.8,301-i*7,26,3,teal);
    }
    paper("M331 178L375 159L440 99L448 111L398 184L353 222Z",skin);
    paper("M307 177L367 155L393 190L354 231L320 210Z",shirt);
    paper("M439 107L431 86L438 89L445 65Q451 59 450 76L450 109L443 115Z",skin);
    if (!mom) paper("M287 161L301 188L282 204L272 166ZM302 188L324 163L334 171L315 203Z",light);
    c.restore();
  }
  dancer(false);
  dancer(true);
  c.restore();
}
