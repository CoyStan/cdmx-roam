import { CAT } from "../../world/furniture-models";
import { print } from "./coach-art";
import { Coach, type Point, aqua, bright, chrome, green, ink, ivory, navy, orange, rubber, sides, sun } from "./coach-model";

function bumper(k:Coach,front:boolean) {
  const dir=front ? 1 : -1;
  const outline=front ? [[1.215,5.007],[1.207,5.128],[1.153,5.236],[1.061,5.307],[.933,5.35],[0,5.35]] :
    [[1.215,5.08],[1.208,5.187],[1.155,5.267],[1.061,5.32],[.941,5.35],[0,5.35]];
  const levels=front ? [[.308,.973,-.045],[.367,1,-.008],[.448,1,0],[.486,1,0],
    [.596,1,0],[1.004,1,0],[1.09,.998,-.003],[1.276,.993,-.012]] :
    [[.303,.977,-.03],[.38,1,0],[.53,1,0],[.59,1,0],[.679,1,0],[1.195,1,0],
      [1.738,1,0],[2.813,1,0],[3.042,.996,-.013]];
  const dye=front ? [rubber,navy,chrome,orange,ivory,orange,ivory] :
    [rubber,navy,orange,aqua,navy,ivory,ink,navy];
  for (const s of sides) {
    const p=(i:number,j:number):Point=>[s*outline[i][0]*levels[j][1],levels[j][0],dir*(outline[i][1]+levels[j][2])];
    for(let i=0;i+1<outline.length;i++) for(let j=0;j+1<levels.length;j++)
      k.surface([p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1)],i<2?s:dir*3,dye[j],dye[j]===chrome?CAT.METAL:CAT.PLAIN);
  }
}

function rear(k:Coach) {
  bumper(k,false);
  k.box(0,1.809,-5.107,2.356,2.369,.087,0x6a7978,CAT.TRIM);
  k.box(0,.923,-5.354,1.496,.413,.018,ink,CAT.TRIM);
  for(let i=0;i<9;i++) k.box(0,.765+.041*i,-5.372,1.432,.013,.021,0x59636e,CAT.METAL);
  k.end(-1,5.356,0,1.473,1.595,.364,print.brand);
  k.end(-1,5.354,0,2.293,1.687,.267,print.display,CAT.LED);
  for(const s of sides) {
    k.box(s*.84,1.175,-5.355,.158,.906,.023,rubber,CAT.TRIM);
    for(let j=0;j<4;++j) {
      const y=.858+j*.206;
      k.disc(s*.84,y,-5.371,.069,12,chrome,CAT.METAL,-1);
      k.disc(s*.84,y,-5.379,.058,12,[orange,bright,sun,0xe73127][j],CAT.WARM,-1);
    }
    k.box(s*.82,2.939,-5.347,.217,.044,.012,0xff2d17,CAT.WARM);
  }
}

function windscreen(k:Coach,glass:Coach) {
  bumper(k,true);
  const pane=(x:number,y:number,gap=0):Point=>[x,y,5.338-.101*(y-1.276)+gap];
  // The dark border sits outside the curved glass. All three front panes
  // meet at the same rake, including the destination box and wiper roots.
  for(const s of sides) {
    const quarter=(x:number,y:number,z:number):Point=>[x*s,y,z];
    glass.surface([pane(0,1.284),pane(.935*s,1.284),pane(.935*s,2.674),pane(0,2.674)],3,0xffffff);
    glass.surface([pane(.935*s,1.284),quarter(1.154,1.284,5.22),
      quarter(1.151,2.675,5.041),pane(.935*s,2.674)],3,0xffffff);
    k.surface([pane(.93*s,2.669),quarter(1.158,2.669,5.037),
      quarter(1.156,3.03,5.005),pane(.93*s,3.03)],3,ink);
    k.surface([quarter(1.149,1.245,5.237),quarter(1.211,1.245,5.016),
      quarter(1.211,3.032,4.899),quarter(1.148,3.032,5.04)],s,ink);
    const back=s<0?4.439:3.249;
    glass.surface([[s*1.194,1.281,back],[s*1.194,1.281,5.04],[s*1.194,2.994,4.923],[s*1.194,2.994,back]],s,0xffffff);
    k.box(s*1.19,1.265,(back+5.036)*.5,.052,.086,5.036-back,navy)
     .box(s*1.187,3.008,(back+4.935)*.5,.055,.057,4.935-back,ink);
    // Fairing below the driver's glass and a forward-projecting mirror
    // within the side envelope, so a pedestrian cannot strike the housing.
    k.box(s*1.181,.79,(back+5.014)*.5,.066,.95,5.014-back,ivory)
     .box(s*1.18,.507,(back+5.014)*.5,.078,.125,5.014-back,orange)
     .box(s*1.18,.377,(back+5.014)*.5,.077,.138,5.014-back,navy)
     .pipe([[s*1.118,2.949,5.05],[s*1.159,2.908,5.209],[s*1.159,2.775,5.28]],.047,.033,7,ink)
     .box(s*1.155,2.609,5.28,.166,.356,.105,navy)
     .box(s*1.155,2.617,5.334,.164,.033,.011,orange)
     .box(s*1.155,2.615,5.221,.137,.287,.013,0x638495,CAT.GLASS);
    k.pipe([pane(s*.606,1.291,.016),pane(s*.247,1.547,.015)],.017,.011,5,ink)
     .pipe([pane(s*.067,1.488,.014),pane(s*.859,1.669,.014)],.013,.011,5,ink);
    // Nested bezels keep every light in front of the actual paint, with
    // no lens crossing the rounded corner or extending past the bumper.
    const x=s*.663;
    k.box(x,.791,5.354,.508,.244,.023,ink,CAT.TRIM)
     .box(x,.874,5.371,.448,.026,.014,bright,CAT.WARM)
     .box(s*.872,.788,5.372,.035,.141,.013,sun,CAT.YELLOW);
    for (const a of [.521,.65,.77]) {
      k.disc(s*a,.768,5.37,.06,12,chrome,CAT.METAL)
       .disc(s*a,.768,5.375,.05,12,0x617784,CAT.GLASS)
       .disc(s*a,.768,5.383,.036,12,bright,CAT.WARM);
    }
    k.box(s*1.219,.686,4.9,.022,.059,.148,sun,CAT.YELLOW);
  }
  k.pipe([pane(0,1.279),pane(0,2.69)],.025,.026,6,ink);
  k.surface([pane(-.945,2.665),pane(.945,2.665),pane(.945,3.04),pane(-.945,3.04)],3,ink);
  k.sign([pane(-.9,2.996,.005),pane(.9,2.996,.005),
    pane(.9,2.715,.005),pane(-.9,2.715,.005)],3,print.display,CAT.LED);
  k.box(0,.767,5.357,.721,.21,.022,ink,CAT.TRIM);
  for(let j=0;j<4;j++) k.box(0,.704+.041*j,5.373,.694,.013,.013,chrome,CAT.METAL);
  k.end(1,5.353,0,1.181,.721,.152,print.brand);
  k.end(1,5.368,0,.407,.437,.084,print.tag);
  k.side(-1,1.218,4.721,.945,.433,.422,print.fleet);
  k.side(1,1.218,4.105,.918,1.443,.308,print.destination);
}

function driver(k:Coach) {
  k.box(.665,.771,4.183,1.022,.845,1.943,navy)
   .box(.664,1.2,4.181,1.046,.037,1.906,0x544d47,CAT.TRIM)
   .box(.654,1.34,4.073,.162,.361,.183,ink,CAT.TRIM)
   .box(.659,1.537,4.093,.578,.125,.474,green,CAT.TRIM)
   .box(.659,1.859,3.866,.573,.733,.146,green,CAT.TRIM,0,-.141)
   .box(.659,2.246,3.817,.499,.17,.147,ivory,CAT.TRIM)
   .box(.661,1.906,3.765,.45,.323,.017,navy,CAT.TRIM,0,-.141)
   .box(.607,1.342,4.982,1.168,.311,.482,ink,CAT.TRIM)
   .box(.635,1.521,4.943,.871,.119,.339,navy);
  k.pipe([[.672,1.414,4.903],[.672,1.755,4.603]],.041,.029,7,ink);
  const ring:Point[]=[];
  for (let i=0;i<=16;i++) {
    const a=i*Math.PI/8;
    ring.push([.672+.196*Math.sin(a),1.755+.106*Math.cos(a),4.603+.168*Math.cos(a)]);
  }
  k.pipe(ring,.017,.017,6,rubber,CAT.TRIM);
  for(const i of [2,8,14]) k.pipe([[.672,1.755,4.603],ring[i]],.024,.013,5,ink);
  k.ball(.672,1.756,4.603,.043,8,4,chrome,CAT.METAL,.65);
}

function stairs(k:Coach) {
  const edge=[-1.226,-.908,-.642,-.376,-.11,.171];
  for (let i=0;i<5;i++) {
    const h=.32+i*.224, a=edge[i], w=edge[i+1]-a, x=a+w/2;
    // Recessed warm kick-light, stainless returns, dark non-slip tread.
    k.box(x,(h+.244)/2,3.85,w,h-.244,1.179,0x536577,CAT.METAL)
     .box(x,h-.01,3.85,w,.02,1.158,rubber,CAT.TRIM)
     .box(a+.018,h,3.85,.036,.014,1.128,sun,CAT.TRIM)
     .box(a-.004,h-.027,3.85,.012,.025,1.13,chrome,CAT.METAL);
    if(i) k.box(a-.004,h-.102,3.85,.014,.041,.644,ink,CAT.TRIM)
      .box(a-.012,h-.102,3.85,.01,.023,.571,bright,CAT.WARM);
    for(let rib=0;rib<5;rib++)
      k.box(a+.067+w*.145*rib,h+.002,3.85,.014,.005,1.076,0x5a6266,CAT.TRIM);
  }
  for(const s of sides) {
    const z=3.85+s*.611,rail=3.85+s*.483;
    k.box(-.506,.884,z,1.352,1.176,.061,navy,CAT.TRIM)
     .box(-.527,1.504,z,1.352,.127,.065,ivory)
     .box(-1.195,1.476,z,.086,2.372,.059,navy,CAT.TRIM)
     .box(-1.238,1.445,z,.011,2.234,.026,chrome,CAT.METAL);
    // Stay past the folding leaves and inside the portal lintel.
    k.pipe([[-.846,.544,rail],[-.846,1.423,rail],[-.816,1.51,rail],
      [-.725,1.599,rail],[-.041,2.112,rail],[.065,2.119,rail],[.106,2.054,rail],[.106,1.19,rail]],
      .023,.023,8,chrome,CAT.METAL);
    k.pipe([[-.846,.944,rail],[-.846,1.391,rail]],.03,.03,8,orange,CAT.TRIM)
     .pipe([[-.704,1.615,rail],[-.056,2.101,rail]],.028,.028,8,sun,CAT.TRIM);
    for (const h of [1.011,1.357]) k.pipe([[-.846,h,rail],[-.846,h,z]],.015,.015,6,ink);
  }
  k.box(-1.176,2.853,3.85,.091,.381,1.218,navy,CAT.TRIM)
   .box(-1.221,2.839,3.85,.026,.246,1.147,ink,CAT.TRIM)
   .box(-1.116,2.661,3.85,.117,.022,.837,bright,CAT.WARM)
   .box(-.516,2.972,3.85,1.232,.066,1.171,0xaba89b,CAT.TRIM);
  k.side(-1,1.237,3.85,2.84,1.099,.167,print.display,CAT.LED);
  // The small route plaque belongs to the actual cabin partition.
  k.box(.172,1.683,3.514,.055,1.001,.563,green,CAT.TRIM)
   .box(.141,1.843,3.514,.012,.494,.482,ivory)
   .box(.139,1.474,3.514,.025,.106,.497,navy);
  k.side(-1,-.132,3.514,1.85,.407,.322,print.shield);
  k.side(-1,-.122,3.514,1.474,.439,.089,print.tag);
  k.box(-.253,.838,4.856,1.67,1.047,.843,0x2f4652,CAT.TRIM)
   .box(-.411,1.376,4.857,1.458,.076,.843,0x4f5b60,CAT.TRIM)
   .box(-.618,1.543,4.487,1.005,.284,.042,ivory);
  k.end(-1,-4.462,-.618,1.539,.95,.215,print.destination);
}

export function cab(k:Coach,glass:Coach) {
  rear(k);
  windscreen(k,glass);
  driver(k);
  stairs(k);
}
