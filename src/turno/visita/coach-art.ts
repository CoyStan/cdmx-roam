import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from "three";
import { dress } from "../../core/env";

export const print = {
  landscape: [8,8,1008,327], name: [8,347,1008,327],
  display: [8,688,588,88], destination: [610,688,400,88],
  shield: [8,790,282,218], brand: [305,790,474,106],
  tag: [305,909,474,95], fleet: [795,790,192,198],
} as const;
export type Mark = typeof print[keyof typeof print];

type Pen = CanvasRenderingContext2D;
const ivory="#fff4db",navy="#102f58",sierra="#116667",aqua="#2fa69a",pool="#88dbc0";
const red="#de4623",sun="#ffb226",orange="#f77c27",night="#091829";

function panel(c:Pen,tone:string,d:string) {
  c.fillStyle=tone; c.fill(new Path2D(d));
}
function spark(c:Pen,x:number,y:number,r:number,tone:string) {
  c.save(); c.translate(x,y); c.scale(r/56,r/56);
  panel(c,tone,"M0 -56L10 -17L41 -34L24 -5L56 0L22 9L40 32L9 18L0 56L-10 18L-40 32L-23 7L-56 0L-22 -10L-40 -36L-9 -18Z");
  c.restore();
}
function lucero(c:Pen,x:number,y:number,r:number) {
  c.save(); c.translate(x,y); c.scale(r/75,r/75);
  c.beginPath(); c.arc(0,0,75,0,2*Math.PI); c.clip();
  c.fillStyle=red; c.fillRect(-75,-75,150,150);
  spark(c,3,-21,52,ivory);
  panel(c,navy,"M-75 -38Q-26 -32 6 15Q29 -6 75 -18V80H-75Z");
  panel(c,aqua,"M-75 -19Q-11 -14 22 46Q48 15 75 8V78H-75Z");
  panel(c,sun,"M-75 12Q-29 12 -9 74L-75 80Z");
  c.restore();
}
function nameplate(c:Pen,x:number,y:number,w:number) {
  c.save(); c.translate(x,y); c.scale(w/472,w/472);
  lucero(c,50,53,48);
  c.fillStyle=red; c.font='700 28px "Barlow Condensed", sans-serif';
  c.fillText("C A M I O N E S",134,28,183);
  c.fillStyle=navy; c.font="italic 900 92px Turno, sans-serif";
  c.fillText("LUCERO",112,99,353);
  c.restore();
}

// A continuous painting split across the atlas at the middle luggage hatch.
// The volcanoes are negative space. The turquoise fields run into the folds
// of a maguey leaf and the orange colour continues round the front bumper.
function livery(c:Pen) {
  c.fillStyle=ivory; c.fillRect(-9,-9,2034,345);
  c.beginPath(); c.arc(543,150,126,0,Math.PI*2); c.fillStyle=sun; c.fill();
  for(let i=0;i<7;i++) {
    const y=75+i*18;
    c.fillStyle=ivory; c.fillRect(390,y,304,1+i*.75);
  }
  spark(c,540,78,39,ivory);
  panel(c,pool,"M-6 71L52 50L130 66L290 41L421 91L519 146L623 108L690 111L802 61L942 111L1001 113L1123 157L1522 246V336H-6Z");
  panel(c,aqua,"M-7 162L174 76L330 138L434 111L594 184L797 66L922 137L987 130L1113 192L1538 245L1645 339H-7Z");
  panel(c,ivory,"M688 129L802 60L887 115L827 93L808 110L782 91L740 122L754 101Z");
  panel(c,sierra,"M-6 159Q340 190 467 155L567 190L855 117L950 160L1069 146Q1234 161 1478 296H-6Z");
  panel(c,navy,"M-8 24Q117 12 372 134Q652 281 1122 169Q1433 111 1630 196L1919 264L2023 252V340H-8Z");
  panel(c,red,"M-8 54Q137 58 354 152Q702 294 1147 178Q1515 106 1765 215Q1907 266 2023 235V274Q1830 276 1663 214Q1390 135 1144 214Q713 346 303 180Q125 101 -8 100Z");
  panel(c,orange,"M-8 105Q140 115 338 207Q657 332 1031 248Q617 362 301 218Q93 136 -8 134Z");
  panel(c,aqua,"M-9 132C241 161 390 345 928 277S1506 159 1852 276L2023 285V340H-9Z");
  panel(c,navy,"M-9 180Q117 171 391 274Q658 358 1105 264Q1374 201 1566 249Q1242 207 936 319L2023 277V340H-9Z");
  for(let j=0;j<6;j++) {
    c.fillStyle=j%2===0?pool:ivory;
    c.fillRect(1043+j*32,298-j*4,19,4);
  }
  // The rosette is hand cut. Each second leaf carries an unprinted margin.
  c.save(); c.translate(754,306);
  for(let i=-5;i<=5;i++) {
    c.save(); c.rotate(i*.233);
    const len=103+(5-Math.abs(i))*10;
    panel(c,i%2?sierra:pool,"M-3 0Q-23 -46 -13 -"+len+" Q18 -70 1 0Z");
    panel(c,i%2?aqua:ivory,"M-1 0Q-11 -56 -13 -"+len+" Q2 -56 2 0Z");
    c.restore();
  }
  c.restore();
  nameplate(c,1221,17,540);
  c.fillStyle=navy; c.font='700 44px "Barlow Condensed",sans-serif';
  c.fillText("07",1930,71);
  c.fillStyle=red; c.fillRect(1928,81,55,7);
}

function atlas() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=1024;
  const c=canvas.getContext("2d",{alpha:false})!;
  c.fillStyle="#ffffff"; c.fillRect(0,0,1024,1024);
  function area(rect:Mark,draw:(w:number,h:number)=>void) {
    const [x,y,w,h]=rect;
    c.save(); c.translate(x,y);
    c.beginPath(); c.rect(-4,-4,w+8,h+8); c.clip(); draw(w,h); c.restore();
  }
  area(print.landscape,()=>livery(c));
  area(print.name,()=>{ c.translate(-1008,0); livery(c); });
  area(print.display,(w,h)=>{
    c.fillStyle=night; c.fillRect(-4,-4,w+8,h+8);
    c.textAlign="center";
    c.fillStyle="#ffb52d"; c.font='700 75px "Barlow Condensed",sans-serif';
    c.fillText("CDMX  ·  REFORMA",w/2,70,w-34);
    c.fillStyle="#050f2290";
    for (let i=2;i<h;i+=6) c.fillRect(0,i,w,1.3);
    for (let i=2;i<w;i+=6) c.fillRect(i,0,1.2,h);
  });
  area(print.destination,(w,h)=>{
    c.fillStyle=ivory; c.fillRect(-4,-4,w+8,h+8);
    c.fillStyle=navy; c.font="italic 900 49px Turno, sans-serif";
    c.textAlign="center"; c.fillText("Ciudad de México",w/2,57,w-24);
    c.fillStyle=red; c.fillRect(14,70,w-28,5);
  });
  area(print.shield,(w,h)=>{
    c.fillStyle=ivory; c.fillRect(-4,-4,w+8,h+8);
    lucero(c,w/2,75,69);
    c.fillStyle=navy; c.font="italic 900 60px Turno,sans-serif"; c.textAlign="center";
    c.fillText("LUCERO",w/2,203,w-20);
  });
  area(print.brand,(w,h)=>{
    c.fillStyle=ivory; c.fillRect(-4,-4,w+8,h+8); nameplate(c,0,0,w);
  });
  area(print.tag,(w,h)=>{
    c.fillStyle=navy; c.fillRect(-4,-4,w+8,h+8);
    c.fillStyle=ivory; c.font='700 62px "Barlow Condensed",sans-serif';
    c.fillText("GDL",23,68,123); c.fillText("MEX",260,68,130);
    panel(c,sun,"M138 46L168 22V40H216V22L246 46L216 70V52H168V70Z");
    spark(c,422,46,28,sun);
  });
  area(print.fleet,(w,h)=>{
    c.fillStyle=red; c.fillRect(-4,-4,w+8,h+8);
    c.textAlign="center"; c.fillStyle=ivory;
    c.font='700 35px "Barlow Condensed",sans-serif'; c.fillText("UNIDAD",w/2,44);
    c.font="italic 900 127px Turno,sans-serif"; c.fillText("07",w/2-5,156);
    c.fillRect(24,173,w-48,4);
  });
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace; map.anisotropy=2;
  return map;
}

export function coachMaterials() {
  const map=atlas();
  // One material for the painted chassis, cabin, local lights and trim.
  // Reuse the street kit's gamma-two colour and category attributes.
  const body=dress(new MeshStandardMaterial({map,roughness:.42}),"lucero-paint",s=>{
    s.vertexShader=s.vertexShader.replace("#include <common>",`
      #include <common>
      attribute vec4 tone;
      varying vec3 vPaint;
      flat varying float vFinish;`).replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vPaint=tone.rgb*tone.rgb;
      vFinish=floor(tone.a*255.+.5);`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`
      #include <common>
      varying vec3 vPaint;
      flat varying float vFinish;`).replace("#include <color_fragment>",`
      #include <color_fragment>
      diffuseColor.rgb*=vPaint;`).replace("#include <roughnessmap_fragment>",`
      float roughnessFactor=vFinish==1. ? .17 : vFinish==2. ? .29 : vFinish>3.5 ? .82 : .42;`)
    .replace("#include <metalnessmap_fragment>",`
      float metalnessFactor=vFinish==2. ? .53 : vFinish==1. ? .17 : .02;`)
    .replace("#include <lights_fragment_begin>",`
      if(vFinish==3.)totalEmissiveRadiance+=diffuseColor.rgb*(.28+uNight*1.55);
      if(vFinish==11.)totalEmissiveRadiance+=diffuseColor.rgb*(.78+uNight*.84);
      if(vFinish==9.)totalEmissiveRadiance+=diffuseColor.rgb*(.29+uNight*1.22);
      #include <lights_fragment_begin>`);
  });
  // On a stationary coach the strongest reflection moves as the player
  // walks along the windows. Keep a clear view of the curtains behind it.
  const glass=dress(new MeshStandardMaterial({color:0x214767,transparent:true,depthWrite:false,
    roughness:.18,metalness:.21,opacity:.47}),"lucero-window",s=>{
    s.fragmentShader=s.fragmentShader.replace("#include <opaque_fragment>",`
      vec3 nWorld=normalize(transpose(mat3(viewMatrix))*normal);
      vec3 reflected=reflect(normalize(vRay),nWorld);
      float fresnel=pow(1.-clamp(abs(dot(normalize(vRay),nWorld)),0.,1.),3.);
      float bay=floor(6.5*reflected.x+5.1*reflected.z);
      float cornice=.04+.16*fract(sin(bay*42.)*1837.);
      float sky=smoothstep(cornice-.01,cornice+.012,reflected.y);
      vec3 valley=mix(uHazeFar*vec3(.18,.24,.32),uHazeFar*vec3(.65,.71,.78),sky);
      float shine=pow(max(0.,dot(reflected,uSunDir)),96.);
      outgoingLight+=valley*(.54+.6*fresnel)+uSunColor*shine*.48;
      diffuseColor.a=.41+.37*fresnel;
      #include <opaque_fragment>`);
  });
  return {body,glass,dispose(){
    body.dispose(); glass.dispose(); map.dispose(); canvasRelease(map.image);
  }};
}

function canvasRelease(c:HTMLCanvasElement) { c.width=c.height=0; }
