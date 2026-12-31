export type FilmStyle="paper"|"pencil"|"colour";
export const tau=Math.PI*2;
export const ease=(x:number)=>x<0?0:x>1?1:x*x*(3-2*x);

// Only the fixed cutouts are paths. Moving hinges, rope and hands are
// traced directly, so scrubbing a reel never accumulates cached frames.
const plates=new Map<string,Path2D>();
const grain=new Map<FilmStyle,Path2D>();
const palettes={
  paper: {ink:"#201823",shade:"#69362b",wall:"#de9254",light:"#ffce75",cream:"#fff1c8",skin:"#f4ad65",
    velvet:"#b33127",blue:"#146863",sky:"#85b5a0",gold:"#ffb22e",camera:"#267aae"},
  pencil:{ink:"#222633",shade:"#52505a",wall:"#c0b59d",light:"#f2dfb5",cream:"#fffae1",skin:"#eee0c0",
    velvet:"#75463e",blue:"#455462",sky:"#adafa8",gold:"#e6af4b",camera:"#497394"},
  colour:{ink:"#1d1837",shade:"#713b63",wall:"#f29b70",light:"#ffde78",cream:"#fff5cd",skin:"#f4af72",
    velvet:"#ef4337",blue:"#00878a",sky:"#63c7c9",gold:"#ffbb19",camera:"#1767c8"},
};

export class Ink {
  readonly p:typeof palettes.paper;
  constructor(readonly c:CanvasRenderingContext2D,readonly style:FilmStyle) {
    this.p=palettes[style];
  }
  at(x:number,y:number,scale=1,turn=0,flip=1) {
    this.c.save(); this.c.translate(x,y);
    if(turn) this.c.rotate(turn);
    this.c.scale(scale*flip,scale);
  }
  end() {this.c.restore();}
  box(x:number,y:number,w:number,h:number,colour:string) {
    this.c.fillStyle=colour; this.c.fillRect(x,y,w,h);
  }
  shape(d:string,fill:string,stroke="",width=3) {
    const {c}=this;
    let path=plates.get(d);
    if(!path) {path=new Path2D(d);plates.set(d,path);}
    if(fill) {c.fillStyle=fill;c.fill(path);}
    if(!stroke) return;
    c.strokeStyle=stroke;c.lineWidth=width;c.stroke(path);
    if(this.style==="pencil" && width>=3) {
      c.save();c.translate(-2.1,1.4);c.globalAlpha*=.53;c.lineWidth=1.1;c.stroke(path);c.restore();
    }
  }
  oval(x:number,y:number,w:number,h:number,colour:string,stroke="",thick=3,turn=0) {
    const {c}=this;
    c.beginPath();c.ellipse(x,y,w,h,turn,0,tau);
    c.fillStyle=colour;c.fill();
    if(stroke) {c.strokeStyle=stroke;c.lineWidth=thick;c.stroke();}
  }
  dot(x:number,y:number,r:number,colour:string) {this.oval(x,y,r,r,colour);}
  line(x:number,y:number,u:number,v:number,w:number,colour:string) {
    const {c}=this;
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
    c.lineWidth=w;c.strokeStyle=colour;c.stroke();
  }
  curve(x:number,y:number,a:number,b:number,u:number,v:number,w:number,colour:string) {
    const {c}=this;
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(a,b,u,v);
    c.lineWidth=w;c.strokeStyle=colour;c.stroke();
  }
  star(x:number,y:number,r:number,colour:string,turn=0) {
    this.at(x,y,r/10,turn);
    this.shape("M0 -13 Q1 -2 10 0 Q2 1 0 13 Q-1 2 -10 0 Q-2 -1 0 -13",colour);
    this.end();
  }
  sun(x:number,y:number,size:number) {
    const {ink,cream,gold}=this.p;
    this.dot(x,y,size,ink);
    this.dot(x,y,size*.85,gold);
    this.star(x,y,size*.69,ink);
    this.dot(x,y,size*.22,cream);
  }
  pin(x:number,y:number,r:number) {
    const {ink,cream,gold,shade}=this.p;
    if(this.style==="paper") {
      this.dot(x,y,r,ink); this.dot(x,y,r*.77,gold); this.dot(x-1,y-1,r*.34,cream);
    } else {
      for(let j=-1;j<2;j++) this.line(x-r*.6,y+r*.42*j,x+r*.4,y+r*(j*.41-.5),1.5,shade);
    }
  }
  // Use the same tooth on every exposure, including during slow motion.
  // A single stroke for each stock, without a second bitmap or readback.
  surface() {
    const {c,style,p}=this;
    const graphite=style==="pencil",paper=style==="paper";
    let plate=grain.get(style);
    if(!plate) {
      let state=131;
      const random=(n:number)=>{state=(1664525*state+1013904223)>>>0;return Math.floor(n*state/4294967296);};
      let strokes="";
      for(let i=0;i<(paper?960:graphite?510:385);i++) {
        const size=paper?2+random(5):11+random(38);
        strokes+="M"+random(800)+" "+random(470)+"l"+size+" "+(graphite?-size+random(9):random(9)-5);
      }
      grain.set(style,plate=new Path2D(strokes));
    }
    c.save();
    c.globalAlpha=paper?.15:graphite?.13:.16;
    c.strokeStyle=graphite?p.ink:p.cream;
    c.lineWidth=paper?1:graphite?1.25:2.8;
    c.stroke(plate);
    if(graphite) {
      c.globalAlpha=.21;
      for(let y=17;y<450;y+=23) this.line(34,y,766,y,1,p.blue);
      this.line(78,0,78,450,2,p.velvet);
    }
    c.restore();
  }
}
