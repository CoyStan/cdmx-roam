import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from "three";
import type { Game } from "../../core/types";
import { furnitureMaterial } from "../../world/furniture-material";
import { CAT, Kit } from "../../world/furniture-models";
import { jobs } from "./copy";
import { signedPrint } from "./signature";
import { makeProof } from "./signature-art";

// The signed original went to Luz. Her spare key hangs beside the artist's
// proof, in the strip of plaster between the salon frame and the clerestory.
function mount() {
  const k=new Kit(), teal=0x145551, trim=0xe8a144, gold=0xf5c461, jade=0x1db69a;
  k.box(0,0,0,.70,.542,.024,0x723822)
    .box(0,0,.013,.684,.522,.006,teal)
    .box(-.058,-.006,.018,.548,.482,.003,0x0a3338);
  for (const side of [-1,1]) {
    k.box(side*.345,0,.015,.015,.544,.021,trim)
      .box(0,side*.265,.015,.68,.015,.021,trim);
    k.disc(side*.344,side*.262,.026,.005,7,gold,CAT.GOLD);
    // Jaws of a miniature brass bulldog clip.
    k.box(-.06,side*.237,.027,.062,.013,.012,gold,CAT.GOLD)
      .pipe([[-.079,side*.239,.031],[-.074,side*.26,.037],[-.046,side*.26,.037],[-.041,side*.239,.031]],.002,.002,5,0x743c15,CAT.METAL);
  }
  const x=.272;
  k.box(.211,0,.018,.004,.495,.004,0x0e3332)
    .pipe([[x,.105,.016],[x,.105,.059],[x,.122,.064]],.006,.006,8,gold,CAT.GOLD)
    .disc(x,.105,.018,.021,12,trim,CAT.METAL);
  const loop:[number,number,number][]=[];
  for (let i=0;i<=16;++i) {
    const a=i*Math.PI/8;
    loop.push([x+.033*Math.sin(a),.066+.033*Math.cos(a),.044]);
  }
  k.pipe(loop,.003,.003,5,0xe4d7ba,CAT.METAL)
    .box(x,.006,.044,.081,.069,.015,0x0b3435)
    .box(x,.007,.052,.073,.061,.005,jade,CAT.TRIM)
    .disc(x,.006,.055,.021,12,teal,CAT.TRIM)
    .disc(x,.006,.056,.014,12,0xf5eee0,CAT.TRIM)
    .disc(x,.006,.057,.008,12,0xe04930,CAT.TRIM)
    .box(x,-.07,.044,.019,.09,.007,gold,CAT.GOLD)
    .box(x-.005,-.069,.048,.004,.077,.002,0xa1632a,CAT.METAL);
  for (let j=0;j<4;j++) k.box(x+.012,-.048-j*.018,.044,j===1?.018:.01,.009,.007,gold,CAT.GOLD);
  return new Mesh(k.geometry(),furnitureMaterial());
}

export function createProofWall(g:Game) {
  const proof=signedPrint();
  if (!proof) return;
  const root=new Group(), back=mount();
  root.name="Foto Roma · Para Luz";
  root.position.set(9.855,1.49,-4.096);
  const width=g.quality.mobile || g.quality.tier==="low"?450:630;
  const updated=()=>{map.needsUpdate=true;};
  let canvas=makeProof(proof,g.lang,width,updated);
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  const print=new Mesh(new PlaneGeometry(.54,.48),new MeshBasicMaterial({map,toneMapped:false}));
  print.position.set(-.06,0,.022);
  root.add(print,back);
  const target=new Vector3();
  return {
    root,
    title:()=>jobs[proof.id].choices[proof.pick][g.lang],
    translate() {
      canvas.width=canvas.height=0;
      map.image=canvas=makeProof(proof,g.lang,width,updated);
      map.needsUpdate=true;
    },
    focus() {
      const camera=g.camera;
      camera.position.set(9.70,1.54,-3.49).applyMatrix4(root.parent!.matrixWorld);
      target.set(9.832,1.49,-4.074).applyMatrix4(root.parent!.matrixWorld);
      camera.lookAt(target);
      const fov=360/Math.PI*Math.atan(Math.max(.48,.421/camera.aspect)/.6);
      if (camera.fov!==fov) { camera.fov=fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
    },
    dispose() {
      root.removeFromParent();
      back.geometry.dispose(); back.material.dispose();
      print.geometry.dispose(); print.material.dispose(); map.dispose();
      canvas.width=canvas.height=0;
    }
  };
}
