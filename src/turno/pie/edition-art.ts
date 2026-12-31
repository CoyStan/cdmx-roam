type Brush = CanvasRenderingContext2D;
const ink = "#151c2f", white = "#fff6df", gold = "#ffdc55", blue = "#153ab1";
const tau = Math.PI*2;

function disk(c: Brush,x: number,y: number,r: number,color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x,y,r,0,tau);
  c.fill();
}

/** Cut-paper grotesk, including the little kick on the Q. */
const letters = [
  [0,"M0 0H39Q69 0 69 26Q69 42 57 48Q72 53 72 72Q72 100 41 100H0ZM26 20V39H34Q43 39 43 29Q43 20 34 20ZM26 59V80H35Q45 80 45 69Q45 59 35 59Z"],
  [72,"M21 0H58L79 100H51L48 83H29L26 100H0ZM38 21L31 63H45Z"],
  [154,"M0 0H26L50 51L47 0H73V100H48L23 47L26 100H0Z"],
  [232,"M0 35Q0 -2 39 -2Q78 -2 78 35V64Q78 80 70 89L86 108H55L48 101Q0 106 0 65ZM28 32V68Q28 80 39 80Q50 80 50 68V32Q50 20 39 20Q28 20 28 32Z"],
  [315,"M0 0H28V67Q28 80 38 80Q48 80 48 67V0H76V67Q76 102 38 102Q0 102 0 67Z"],
  [397,"M0 0H61V23H27V38H56V60H27V77H62V100H0Z"],
  [463,"M0 0H71V24H49V100H22V24H0Z"],
] as const;

export function masthead(c: Brush,x: number,y: number,w: number,color: string,spot: string,reverse: string) {
  c.save();
  c.translate(x,y);
  c.scale(w/742,w/742);
  c.save();
  c.transform(1,0,-.09,1,9,0);
  c.fillStyle = color;
  for (const [left,path] of [...letters,[520,letters[1][1]] as const]) {
    c.save(); c.translate(left,0); c.fill(new Path2D(path),"evenodd"); c.restore();
  }
  c.restore();
  c.translate(679,50);
  c.rotate(-.14);
  c.beginPath();
  for (let i=0; i<32; i++) {
    const a = tau*i/32, radius = i%2 ? 50 : 63;
    c.lineTo(Math.cos(a)*radius,Math.sin(a)*radius);
  }
  c.fillStyle = spot;
  c.fill();
  c.fillStyle = reverse;
  c.textAlign = "center";
  c.font = "900 61px Arial,sans-serif";
  c.fillText("13",0,21,75);
  c.restore();
}

export function blueCamera(c: Brush,x: number,y: number,angle: number) {
  c.save();
  c.translate(x,y); c.rotate(angle); c.scale(.87,.87);
  function shape(d: string,color: string) { c.fillStyle = color; c.fill(new Path2D(d)); }
  shape("M-78 -37V-54H-49V-37H7V-56H54V-37Z",ink);
  shape("M-94 -27Q-94 -43 -77 -43H76Q93 -43 93 -26V45Q93 61 77 61H-77Q-94 61 -94 45Z",ink);
  shape("M-90 -31 Q-90 -43 -76 -43H75Q88 -43 88 -31V40Q88 51 75 51H-77Q-90 51 -90 40Z",blue);
  shape("M-90 -17V-30Q-90 -43 -76 -43H75Q88 -43 88 -31V-17Z","#549de3");
  shape("M-80 -36H-48V-22H-80Z M51 -36H77V-22H51Z",white);
  shape("M-75 -33H-53V-25H-75Z M-82 -5H-64V40H-82Z",ink);
  disk(c,-47,0,7,gold);
  for (const [radius,tint] of [[44,ink],[39,white],[33,ink],[25,blue],[17,ink]] as const) disk(c,8,9,radius,tint);
  disk(c,16,0,6,white);
  disk(c,65,30,9,"#fa563b");
  shape("M71 -78L76 -59L96 -55L76 -50L71 -31L66 -50L46 -55L66 -59Z","#ef4a2c");
  c.restore();
}

// A 12-exposure roll. Vary cloud height, poles and birds as if the child
// were walking around the park, with the last tower just entering frame.
function sky(c: Brush, i: number) {
  c.save();
  c.beginPath(); c.rect(0,0,150,94); c.clip();
  c.fillStyle = ["#235cbd","#367ccc","#2557ba","#508ed3"][i%4];
  c.fillRect(0,0,150,94);
  const base = 69+19*Math.sin(1.37*i);
  const x = (37+43*i)%166;
  for (let j=0; j<10; j++) {
    const t = j/9;
    disk(c,x+(t-.5)*163,base+8*Math.sin(i+j*1.87),9+(18+9*Math.cos(i))*Math.sin(t*Math.PI),white);
  }
  if (i===3 || i===4 || i===9) {
    c.lineWidth = 2.5;
    c.strokeStyle = ink;
    for (let j=0;j<3;j++) {
      const left = i===4 ? 86 : 17;
      c.beginPath();
      c.moveTo(-1,left+j*9);
      c.quadraticCurveTo(80,left+j*9+4,151,(i===4 ? 20 : 62)+j*9);
      c.stroke();
    }
  }
  if (i===1 || i===6 || i===7) {
    c.fillStyle = ink;
    for (let j=0; j<=i%3; j++) {
      c.save(); c.translate(25+13*i-19*j,22+17*j);
      c.rotate(.27-j*.32);
      c.fill(new Path2D("M-12 -4Q-4 -4 0 0Q5 -6 13 -6Q5 -3 0 5Q-6 -2 -12 -4"));
      c.restore();
    }
  }
  if (i===11) {
    c.save();
    c.translate(108,36); c.rotate(-.27);
    c.fillStyle = ink; c.fill(new Path2D("M-25 78V7H-18V0H-12V-6H12V0H18V7H25V78Z"));
    c.fillStyle = white;
    for (const x of [-8,0,8]) c.fillRect(x-2,9,4,37);
    c.restore();
  }
  c.fillStyle = ink; c.fillRect(0,0,33,23);
  c.font = "bold 17px monospace"; c.textAlign = "center";
  c.fillStyle = gold; c.fillText(String(i+1).padStart(2,"0"),16,17);
  c.restore();
}

export function frameStrip(c: Brush, then: boolean) {
  c.save();
  for (let i=0; i<12; i++) {
    c.save();
    c.translate(85+(i%6)*159+(i>=6 ? 1045 : 0),1298);
    sky(c,i);
    c.restore();
  }
  c.font = "900 33px Arial,sans-serif";
  c.textAlign = "center";
  c.fillStyle = then ? ink : white;
  c.fillText("26",42,1356,52);
  c.fillStyle = ink;
  c.fillText("27",2118,1356,52);
  c.restore();
}

export function wings(c: Brush, x: number, y: number, w: number, h: number, side: number) {
  for (const sign of [-1,1]) {
    c.save();
    c.translate(sign<0 ? x : x+w,y);
    c.scale(-sign,1);
    c.beginPath(); c.rect(0,0,side+1,h); c.clip();
    c.fillStyle = ink; c.fillRect(0,0,side+1,h);
    for (let i=0;i<9;i++) {
      c.fillStyle = i%2 ? "#2353c1" : blue;
      c.beginPath();
      c.moveTo(side*.5,h*.7);
      c.lineTo(side*(i-3.5),0); c.lineTo(side*(i-4.5),0); c.fill();
    }
    disk(c,side*.5,h*.7,Math.min(62,side*.34),gold);
    c.restore();
  }
}
