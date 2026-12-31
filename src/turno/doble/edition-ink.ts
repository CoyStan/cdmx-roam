// Two generations on the same sheet. Nico's flat, bright gouache and the
// finer indigo line in which Tere adds the photographer to each picture.
export type Paper = CanvasRenderingContext2D;
export interface Subject { orange: boolean; ponytail: boolean }
export const ink="#1e2945", cream="#fff6d9", gold="#ffbd29", jade="#087065";
export const red="#b0372a", mango="#f46a25", rose="#f04778", blue="#214bb3", skin="#dd8a5b";

export function drawing(c: Paper) {
  c.lineJoin="round";
  c.lineCap="round";
  function shape(d: string, fill="", weight=4, stroke=ink) {
    const p=new Path2D(d);
    if (fill) {c.fillStyle=fill; c.fill(p);}
    if (weight) {c.strokeStyle=stroke; c.lineWidth=weight; c.stroke(p);}
  }
  function line(d: string, weight=4, stroke=ink) { shape(d,"",weight,stroke); }
  function oval(x: number,y: number,rx: number,ry: number,fill: string,weight=0,edge=ink) {
    c.beginPath(); c.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    c.fillStyle=fill; c.fill();
    if (weight) {c.strokeStyle=edge; c.lineWidth=weight; c.stroke();}
  }
  function star(x: number,y: number,r: number,color=cream) {
    c.save(); c.translate(x,y); c.scale(r/12,r/12);
    shape("M0 -14Q2 -2 12 0Q2 2 0 14Q-2 2 -12 0Q-2 -2 0 -14Z",color,0);
    c.restore();
  }
  return {shape,line,oval,star};
}

/** The little blue point-and-shoot from the stand, centered at the lens. */
export function camera(c: Paper,x: number,y: number,scale: number,angle=0) {
  const {shape,oval,line}=drawing(c);
  c.save(); c.translate(x,y); c.rotate(angle); c.scale(scale,scale);
  shape("M-22 -15L-22 -22H-13V-15",gold,2.6);
  shape("M-32 -16L30 -17L31 12L-31 13Z",blue,3.5);
  shape("M-27 -12H-13V-6H-27Z",cream,1.7);
  line("M25 -12V8",4,ink);
  oval(15,-10,3,3,mango);
  oval(0,0,11,11,cream,2.3); oval(0,0,7.5,7.5,ink); oval(-2,-2,2.5,2,cream);
  c.restore();
}

// Common bust for the window, driver's seat and full-length portraits.
// Face centred at the origin. A little more of one cheek faces the group.
export function sitter(c: Paper, look: Subject) {
  const {shape,line,oval}=drawing(c);
  const jacket=look.orange?mango:"#414858";
  if (look.ponytail) {
    shape("M16 -14C38 -33 29 11 44 13Q22 23 20 0Z","#3c2232",3);
    line("M22 -15L26 -8",4,rose);
  }
  shape("M-30 60L-27 31Q-24 23 -9 22L10 21Q24 22 27 32L30 60Z",jacket,3);
  shape("M-13 23Q0 35 12 21L8 60H-7Z",cream,2.5);
  line("M-10 22L-22 30L-14 34L-19 38L-9 53M9 23L22 30L16 34L21 38L10 53",1.8,look.orange?red:"#9ea3ad");
  shape("M-7 12L-8 23Q0 32 8 23V10",skin,2.6);
  shape("M-19 -9Q-22 16 -6 19Q10 23 15 8Q23 9 22 0Q22 -5 16 -4Q17 -19 -3 -18Z",skin,2.9);
  shape(look.ponytail?
    "M-19 0C-34 -20 4 -35 17 -17Q24 -8 16 0Q4 -6 1 -16Q-8 -5 -18 -8Z":
    "M-18 0Q-24 -7 -20 -13Q-30 -21 -16 -22Q-18 -30 -5 -24Q7 -34 10 -22Q23 -25 17 -12Q23 -8 15 -1L10 -12Q-4 -3 -13 -10Z",
    "#3d2531",3);
  line(look.ponytail?"M5 -18Q9 -10 16 -9M-15 -10Q-8 -12 -5 -17":"M-14 -18Q-10 -14 -5 -18Q-2 -14 4 -19",1.8,"#bd7058");
  line("M-16 -3L-11 -4M-1 -4L5 -3",1.8);
  oval(-13,1,1.65,2.3,ink); oval(2,1,1.65,2.3,ink);
  line("M-6 2L-8 6H-5M-9 11Q-3 16 3 9",1.9);
  oval(8,7,3.5,2,"#ca5241");
  if (look.ponytail) oval(18,8,2.3,2.7,gold,1.4);
}

/** Feet on the origin. 216 drawing units from sole to curl. The white
 * crayon silhouette keeps the pencil readable on sunlit and shaded stone. */
export function photographer(c: Paper,look: Subject,photo=false) {
  const {shape,line,oval,star}=drawing(c);
  const jacket=look.orange?mango:"#414858";
  if (photo) {
    oval(3,1,54,6,"#24244570");
    line("M-23 -17L-20 -55L-13 -116M21 -17L15 -65L13 -118",34,cream);
    line("M-45 -5L-17 -5M14 -6L40 -6",16,cream);
    line("M-4 -116L-7 -188",61,cream);
    line("M-16 -144L-57 -161L-57 -201M19 -145L34 -118L15 -112",28,cream);
    if (look.ponytail) line("M6 -192L33 -171",20,cream);
    for (const [x,y,r] of [[-82,-203,13],[44,-208,16],[57,-183,7]]) star(x,y,r,cream);
  }
  shape("M-26 -110L28 -111L30 -55L35 -13L11 -12L3 -60L-3 -86L-10 -51L-12 -11L-35 -12L-33 -60Z","#365064",3.7);
  line("M-21 -105L-25 -54L-25 -22M9 -92L19 -50L23 -22",2.4,"#71969e");
  line("M-31 -24L-16 -21M11 -24L32 -25",2.8,ink);
  shape("M-34 -15L-13 -14L-13 -1H-48Q-51 -9 -38 -10ZM10 -13L32 -15Q48 -11 45 -2H9Z",cream,3.6);
  line("M-45 -5L-16 -5M13 -6L42 -6M-33 -13L-27 -9M27 -12L21 -9",2.3,jade);
  // A hand still up from the dash and a looped strap around the other.
  shape("M-50 -181Q-40 -191 -45 -193L-52 -189L-51 -202Q-53 -206 -56 -200L-58 -196L-60 -206Q-65 -209 -64 -198Q-72 -208 -70 -196L-64 -181Z",skin,2.7);
  shape("M-19 -158L-47 -151L-49 -183L-66 -180L-64 -141Q-63 -130 -52 -130L-18 -136Z",jacket,3.4);
  line("M-64 -174L-51 -175M-53 -141L-49 -150",2.3,cream);
  shape("M-28 -141L20 -150L31 -101L-31 -100Z",jacket,3);
  shape("M-19 -150L6 -152L7 -106L-10 -106Z",cream,2);
  c.save(); c.translate(-5,-187); c.rotate(-.11); sitter(c,look); c.restore();
  shape("M18 -156Q27 -153 31 -142L42 -114Q44 -106 35 -105L14 -107L12 -122L23 -124L15 -138",jacket,3.4);
  line("M-19 -160L-11 -126L12 -125L13 -156",2.5,red);
  camera(c,0,-120,.72,-.09);
  shape("M20 -122Q10 -133 6 -128L12 -122Q5 -115 14 -110L21 -111Z",skin,2.8);
  line("M22 -120L25 -110M-28 -107L-15 -108",2.3,cream);
  line("M-38 -199L-29 -208M-42 -208L-37 -219M-77 -177L-89 -183",3.6,photo?cream:ink);
}
