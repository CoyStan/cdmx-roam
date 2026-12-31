import { Ink } from "./film-ink";

// A small set of printer's blocks drawn for the two film titles. Deep
// counters stay open when the whole poster is seen from across the street.
const blocks:Record<string,string>={
  D:"M0 0H34Q68 0 68 32V68Q68 100 34 100H0ZM24 20V80H31Q44 80 44 65V35Q44 20 31 20Z",
  O:"M0 28Q0 0 34 0Q68 0 68 28V72Q68 100 34 100Q0 100 0 72ZM24 29V71Q24 81 34 81Q44 81 44 71V29Q44 19 34 19Q24 19 24 29Z",
  S:"M44 33V27Q44 18 34 18Q23 18 23 26Q23 32 34 37L50 45Q68 54 68 71Q68 100 34 100Q0 100 0 73V65H24V73Q24 82 34 82Q44 82 44 73Q44 68 34 63L17 54Q0 46 0 28Q0 0 34 0Q68 0 68 27V33Z",
  C:"M68 41H44V29Q44 19 34 19Q24 19 24 29V71Q24 81 34 81Q44 81 44 71V58H68V72Q68 100 34 100Q0 100 0 72V28Q0 0 34 0Q68 0 68 28Z",
  N:"M0 0H24L47 56L46 0H68V100H45L21 44L22 100H0Z",
  U:"M0 0H24V71Q24 81 34 81Q44 81 44 71V0H68V72Q68 100 34 100Q0 100 0 72Z",
  T:"M0 0H68V24H46V100H22V24H0Z",
  W:"M0 0H24L30 64L39 0H59L68 64L74 0H98L83 100H56L49 52L42 100H15Z",
  E:"M0 0H61V21H24V39H55V59H24V79H61V100H0Z",
  I:"M0 0H24V100H0Z",
  K:"M0 0H24V39L43 0H69L44 46L70 100H43L27 65L24 72V100H0Z",
};
const advance=(letter:string)=>letter===" "?46:letter==="I"?31:letter==="E"?68:letter==="W"?105:75;

export function title(d:Ink,text:string,x:number,y:number,width:number,height:number,face:string,shadow:string) {
  let length=-7;
  for(const letter of text) length+=advance(letter);
  d.at(x,y);
  d.c.scale(width/length,height/100);
  // Hold the inks a few millimetres out of register for a solid drop.
  for(let layer=2;layer>=0;layer--) {
    d.at(layer*2,layer*3);
    for(const letter of text) {
      if(letter!==" ") d.shape(blocks[letter],layer?shadow:face);
      d.c.translate(advance(letter),0);
    }
    d.end();
  }
  d.end();
}

export function label(d:Ink,text:string,x:number,y:number,width:number,size:number,fill:string,
  weight=810,align:CanvasTextAlign="center") {
  const c=d.c;
  c.font=weight+" "+size+"px Archivo,Arial,sans-serif";
  c.fillStyle=fill;c.textAlign=align;c.textBaseline="alphabetic";
  c.fillText(text,x,y,width);
}

// Fountain pen, repeated on the two seats. No dependency on handwriting
// fonts or on the player's device for either signature.
export function signature(d:Ink,maru:boolean,x:number,y:number,scale:number,pen:string) {
  d.at(x,y,scale,-.094);
  if(maru) {
    d.shape("M-4 4Q16 11 28 -14C52 -65 48 -91 40 -70L15 4Q43 -41 72 -61L56 -1Q84 -39 110 -58C81 4 92 15 114 -10M141 -25C126 -40 102 -8 113 1Q128 9 141 -25Q130 16 156 -5L171 -27L160 2Q193 -43 199 -20Q201 -16 195 -16M199 -15Q204 -24 211 -28Q181 24 219 -2L238 -28Q211 22 250 -3","",pen,5.5);
    d.shape("M1 22Q128 1 265 14Q157 13 102 28","",pen,3);
  } else {
    d.shape("M-3 -39Q8 -69 94 -54Q121 -51 125 -64M68 -66Q50 -24 41 3Q33 20 31 11Q29 0 79 -14C119 -22 103 -45 83 -22C53 12 101 12 123 -19L130 -29L117 0Q147 -40 156 -22C162 -15 142 -11 168 -14C203 -17 199 -43 176 -26C141 4 177 18 232 -18","",pen,5.5);
    d.shape("M8 31Q102 7 240 8L179 21","",pen,3);
  }
  d.end();
}
