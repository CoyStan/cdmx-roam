// Fittings sit on the existing five-metre shop modules. Keep the service
// cable continuous across adjoining bays and reserve the recessed doorway.
import { Piece, iron, postcard, PRINT } from "./batch";
import { CAT } from "../../world/furniture-models";

export function fittings(models: Map<string, Piece>) {
  for (const side of [-1,1]) for (let kind = 0; kind < 4; kind++) {
    const p = new Piece(), x = -side * 2.39, tint = [0xa99980,0x696757,0x46716a,0x865b46][kind];
    const metal = CAT.METAL;
    for (let n = 0; n < 2; n++) {
      const y = 3.77 + n * .097, sag = .055 + kind * .031 + n * .039;
      p.pipe([[-2.5,y,0],[-2.48,y,.34],[-1.25,y-sag*.75,.39],[0,y-sag,.41],[1.25,y-sag*.75,.39],[2.48,y,.34],[2.5,y,0]], .014,.014,4,0x211d19);
    }
    p.pipe([[x,3.8,.34],[x,3.44,.345],[x,2.69,.32],[x,2.51,.212],[x,.08,.212]], .024,.021,5,0x62574d,metal)
      .box(x,1.54,.258,.24,.4,.14,0x87877c,metal)
      .disc(x,1.60,.331,.088,10,0x31332f,metal)
      .disc(x,1.60,.334,.062,10,0xccbe98,metal)
      .box(x,1.596,.339,.081,.024,.009,iron);
    if (kind === 0) {
      // Dusty condenser, protection grille, pipe chase and drip tray.
      const c = x*.82;
      p.box(c,4.14,.215,.95,.55,.405,0xbcb7a4,metal)
        .box(c,3.84,.25,1,.045,.51,0x605a50,metal)
        .disc(c-.12,4.14,.423,.225,14,0x363a37,metal)
        .disc(c-.12,4.14,.427,.074,8,0x6c6960,metal)
        .pipe([[c,4,.15],[x,4,.15],[x,3.76,.35]],.034,.034,5,0xb9ab95);
      for(let i=-4;i<=4;i++) p.box(c-.12,4.14+i*.046,.429,.49,.014,.014,0x99988d);
      for(let i=0;i<5;i++) p.box(c+.218+i*.039,4.15,.421,.018,.334,.013,0x544e43);
    }
    if (kind === 1 || kind === 3) {
      p.box(x,.37,.349,.46,.69,.36,0x3d4941)
        .box(x,.704,.357,.50,.09,.41,0x262d29)
        .box(x,.6,.535,.35,.105,.016,0x161b18)
        .panel(x,.39,.538,.23,.135,postcard(kind),PRINT,0xb9b7a1);
    }
    // Small notices on the fixed jamb, an enamel plate and faded trim.
    p.box(side*1.22,1.53,.205,.252,.697,.046,tint)
      .panel(side*1.22,1.65,.234,.234,.302,postcard(kind),PRINT,0xb9af8d)
      .panel(side*1.2,1.392,.24,.253,.169,postcard((kind+1)%4),PRINT,0xeed9a2)
      .box(0,2.784,.245,4.91,.043,.08,tint);
    models.set("service"+side+"."+kind,p);
  }
  const frame = new Piece();
  for(const x of [-.58,.28]) frame.box(x,1.4,.201,.036,2.35,.048,0x2e302b,CAT.METAL);
  frame.box(0,2.189,.204,3.5,.044,.041,iron)
    .box(0,.266,.196,3.5,.041,.05,0x785639);
  models.set("mullions",frame);
}
