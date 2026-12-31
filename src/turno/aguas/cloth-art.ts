import { CanvasTexture, DoubleSide, MeshStandardMaterial, SRGBColorSpace } from "three";
import { dress } from "../../core/env";
import { wetness } from "../../sky/wet";

/** Cut along the stripes. Warp and weft, old seam shadows and the two
 * reinforced patches are printed once for the three rolls. */
function weave(small:boolean) {
  const canvas=document.createElement("canvas");
  const ratio=small ? .5:.75;
  canvas.width=512*ratio;
  canvas.height=1024*ratio;
  const c=canvas.getContext("2d",{alpha:false})!;
  c.scale(ratio,ratio);
  const rect=(x:number,y:number,w:number,h:number,color:string)=>{
    c.fillStyle=color; c.fillRect(x,y,w,h);
  };
  const red="#dd3e24", milk="#fff0ce", blood="#9c281f", blue="#15334c", sun="#ffc043";
  rect(0,0,512,1024,red);
  for(let j=0;j<9;j++) {
    const x=22+j*52;
    const tint=j%2 ? milk:red;
    rect(x,0,52,1024,tint);
    rect(x+1,0,2,1024,"#5d18142d");
    rect(x+3,0,2,1024,"#fff7df2b");
    if (j%2) for(const dx of [7,43]) rect(x+dx,0,2,1024,"#e7994e");
    const fade=c.createLinearGradient(x,0,x+52,0);
    fade.addColorStop(0,"#22314524"); fade.addColorStop(.24,"#75201100");
    fade.addColorStop(.74,"#fff4c40c"); fade.addColorStop(1,"#521c1e1b");
    c.fillStyle=fade; c.fillRect(x,0,52,1024);
  }
  // Sew the turned edges in a dark binding with a narrow bead of ochre.
  for (let k=0;k<2;k++) {
    c.save();
    if (k) { c.translate(512,0); c.scale(-1,1); }
    rect(0,0,27,1024,blood); rect(1,0,13,1024,blue);
    rect(15,0,5,1024,sun); rect(27,0,3,1024,"#4a100d99");
    for(let y=1;y<1024;y+=8) {
      rect(6,y,2,5,"#f9e6ab"); rect(34,y,1.5,4,"#fff4c8bb");
    }
    c.restore();
  }
  rect(0,985,512,39,blood);
  rect(0,991,512,30,red);
  rect(0,1004,512,4,sun);
  rect(0,1010,512,14,blue);
  for (let x=2;x<512;x+=8) {
    rect(x,992,4,2,"#ffe9ba"); rect(x,1015,5,2,"#fff0ce");
  }
  for(const side of [-1,1]) {
    c.save();
    if(side>0) {c.translate(512,0); c.scale(-1,1);}
    c.beginPath();
    c.moveTo(1,943); c.lineTo(19,943); c.lineTo(91,1006); c.lineTo(91,1024); c.lineTo(1,1024);
    c.fillStyle=blue; c.fill();
    c.beginPath();
    c.moveTo(7,949); c.lineTo(17,949); c.lineTo(85,1009); c.lineTo(85,1018); c.lineTo(7,1018); c.closePath();
    c.lineWidth=1.8; c.setLineDash([5,3]); c.strokeStyle=milk; c.stroke();
    c.restore();
  }
  for(let y=0;y<1024;y+=4) {
    rect(0,y,512,1,"#62291e19"); rect(0,y+1,512,1,"#ffeeb716");
  }
  for(let x=1;x<512;x+=4) rect(x,0,1,1024,"#52161112");
  let seed=2516;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<770;i++)
    rect(rnd()*512,rnd()*1024,1+rnd()*3,1+rnd()*9,i%2?"#fff9dc1f":"#47150a1b");
  return canvas;
}

export function fabric(small:boolean,calm:boolean) {
  const canvas=weave(small),map=new CanvasTexture(canvas);
  map.name="Álvaro Obregón · Lona de Memo";
  map.colorSpace=SRGBColorSpace;
  map.flipY=false;
  map.anisotropy=small ? 2:4;
  const clock={value:0};
  const material=dress(new MeshStandardMaterial({
    map,side:DoubleSide,roughness:.75,
  }),"lona",shader=>{
    // One shared weather value. Drops appear with the street rain and dry
    // at its rate. No second rain emitter or per-particle meshes.
    shader.uniforms.uLonaWet=wetness;
    shader.uniforms.uLonaTime=clock;
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <common>",`
        #include <common>
        uniform float uLonaWet, uLonaTime;
      `)
      .replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        float glintLona=0.;
        if (uLonaWet>0.) {
          vec2 grid=vMapUv*vec2(44.,94.);
          float fade=1.-smoothstep(.16,.58,length(fwidth(grid)));
          vec2 id=floor(grid);
          vec3 p=fract(id.xyx*vec3(.1031,.103,.0973));
          p+=dot(p,p.yzx+33.33);
          vec3 r=fract((p.xxy+p.yxx)*p.zyx);
          float life=fract(r.y+uLonaTime*(.24+.3*r.z));
          vec2 q=fract(grid)-.5-(r.xy-.5)*.52;
          q.y-=.13*life*life;
          float bead=(1.-smoothstep(.036,.112,length(q))) *
            smoothstep(0.,.23,life)*(1.-smoothstep(.62,1.,life))*fade;
          float wet=uLonaWet*(.8+.2*r.z*bead);
          diffuseColor.rgb*=1.-wet*(.16+.33*bead);
          roughnessFactor=mix(roughnessFactor,.24,wet);
          float rim=1.-smoothstep(.012,.061,length(q+vec2(.028,.035)));
          glintLona=wet*(bead*(.13+rim*1.43)+.045);
        }
      `)
      .replace("#include <emissivemap_fragment>",`
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=vec3(.76,.88,1.)*glintLona;
      `);
  });
  return {
    material,
    tick(time:number) { if (!calm) clock.value=time; },
    dispose() {material.dispose();map.dispose();canvas.width=canvas.height=0;},
  };
}
