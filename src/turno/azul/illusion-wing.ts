import { CAT } from "../../world/furniture-models";
import { Rig, type Point, blue, brass, cream, cyan, gold, ink, red } from "./theatre-rig";

// Paper patterns in millimetres. The folds meet exactly on their creases.
// The two wings are impressions of a single reversed plate.
export function wingPlate() {
  const k=new Rig();
  const pin:Point=[0,0,0], peak:Point=[32,73,-7], tip:Point=[165,143,3],
    seam:Point=[57,53,19], base:Point=[8,-23,-6];
  k.face(blue,pin,[0,31,-3],peak,seam);
  k.face(0x428bee,peak,[81,108,2],tip,seam);
  k.face(cyan,peak,[81,108,2],[92,105,6],seam);
  k.face(ink,seam,tip,[117,81,-4]);
  k.face(blue,seam,[117,81,-4],[147,96,1],[95,47,6]);
  k.face(ink,seam,[95,47,6],[125,52,-3],[77,14,0]);
  k.face(0x183c92,seam,[77,14,0],[98,11,4],[54,-9,-3]);
  k.face(blue,seam,[54,-9,-3],[64,-18,2],base);
  k.face(ink,seam,base,pin);
  k.face(cream,[18,15,7],[58,56,21],[155,137,6],[61,50,21]);
  k.face(cyan,[61,46,21],[139,91,5],[90,55,12]);
  k.face(cream,[59,40,21],[117,50,3],[79,36,13]);
  k.face(0x2986bf,[54,36,18],[88,13,6],[60,18,13]);
  k.face(cyan,[25,5,8],[47,23,17],[49,-6,3]);
  k.face(red,[19,-1,5],[47,-4,4],[56,-14,3]);
  k.spark(31,51,10,11,cream);
  k.disc(19,35,9,3,7,gold,0).disc(41,67,10,3,7,gold,0);
  return k;
}

export function birdPlate() {
  const k=new Rig();
  // The letter is the bird's breast. Keep this aperture empty, including
  // the upper and lower borders, even with a slight change of viewpoint.
  k.pipe([[-240,-350,0],[-11,-53,-9]],2.5,2.5,6,ink);
  for(const d of [-1,1]){
    k.cut(ink,-6,[[46.5*d,37],[65*d,23],[66*d,-18],[48*d,-40],[46.5*d,-39]]);
    k.cut(blue,-5,[[46.5*d,-4],[62*d,-4],[51*d,-29],[46.5*d,-34]]);
    k.cut(cream,2,[[46.5*d,32],[49*d,29],[49*d,-32],[46.5*d,-32]]);
    k.disc(55*d,0,8,8.4,14,ink,0).disc(55*d,0,9,6,14,brass,CAT.GOLD)
     .disc(55*d,0,10,3,8,gold,CAT.GOLD).disc(55*d-1,1,11,1.4,6,cream,0);
    k.cut(ink,-3,[[0,-54],[48*d,-42],[29*d,-70],[67*d,-156],[0,-82]]);
    k.face(blue,[0,-59,0],[26*d,-67,4],[61*d,-145,2],[0,-79,2]);
    k.face(cyan,[7*d,-73,6],[21*d,-71,7],[53*d,-131,6]);
    k.cut(gold,9,[[12*d,-76],[18*d,-75],[21*d,-88]]);
  }
  k.cut(ink,-2,[[-53,-33],[53,-33],[38,-57],[0,-74],[-39,-57]]);
  k.cut(cream,2,[[-47,-33],[48,-33],[36,-49],[0,-65],[-37,-49]]);
  k.cut(red,4,[[-31,-43],[0,-49],[31,-43],[0,-60]]);
  k.spark(0,-45,6,8,gold);
  k.cut(ink,-4,[[-56,33],[-34,62],[-20,78],[-1,86],[19,83],[33,74],[41,62],
    [32,51],[52,33]]);
  k.cut(blue,0,[[-48,36],[-17,75],[1,83],[18,80],[32,70],[39,58],[-7,46]]);
  k.cut(cyan,2,[[-45,40],[-19,72],[12,78],[-13,63]]);
  k.cut(cream,4,[[-46,33],[-26,46],[34,60],[32,51],[47,33]]);
  k.cut(red,6,[[-22,44],[33,60],[35,44],[19,34],[7,34]]);
  k.cut(ink,6,[[31,69],[62,58],[33,53]]);
  k.cut(gold,8,[[34,66],[61,58],[36,58]]);
  k.disc(15,63,8,12,17,ink,0).disc(15,63,9,10,17,cream,0)
   .disc(18,63,10,7,14,ink,0).disc(20,66,11,2.4,8,cream,0);
  return k;
}
