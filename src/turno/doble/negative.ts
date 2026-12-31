import { PerspectiveCamera, SRGBColorSpace, WebGLRenderTarget } from "three";
import type { Game } from "../../core/types";
import { spot } from "./marks";

// One stationary lens with a moving slit. Each strip is a crop of the same
// off-axis projection. Rotating the camera for each frame would create a
// hard vertical seam behind Vera and Lola. Rendering one strip per shutter
// keeps the largest GPU target smaller than a single 720p screen.
const width=2400, height=720, strip=938, scale=125;
const edge=(width-strip)/2;
const origin=spot(0), eye=spot(0,-11.7);
export function newNegative(g:Game) {
  const camera=new PerspectiveCamera(2*Math.atan(2.88/11.7)*180/Math.PI,width/height,.18,g.camera.far);
  const target=new WebGLRenderTarget(strip,height,{generateMipmaps:false,samples:g.quality.mobile?0:2});
  target.texture.name="Nico · Doble turno";
  target.texture.colorSpace=SRGBColorSpace;
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  const draw=canvas.getContext("2d",{alpha:false});
  const buffer=new Uint8Array(strip*height*4);
  const pixels=draw?.createImageData(strip,height);
  const {renderer}=g;
  function expose(section:0|1|2) {
    if (!draw || !pixels) throw Error("No panoramic print surface");
    if (renderer.getContext().isContextLost()) return false;
    const start=section===2?width-strip:section*edge;
    const h=g.collider.floor(eye.x,eye.z,.15,true)+1.35;
    const line=g.collider.floor(origin.x,origin.z,.15,true)+2.02;
    camera.position.set(eye.x,h,eye.z);
    camera.lookAt(origin.x,h,origin.z);
    camera.setViewOffset(width,height,start,(h-line)*scale,strip,height);
    const saved=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const shadow=renderer.shadowMap,auto=shadow.autoUpdate,pending=shadow.needsUpdate;
    try {
      shadow.autoUpdate=shadow.needsUpdate=false;
      renderer.setRenderTarget(target);
      renderer.render(g.scene,camera);
      renderer.readRenderTargetPixels(target,0,0,strip,height,buffer);
      if (renderer.getContext().isContextLost()) return false;
      for (let i=0;i<height;i++) {
        const end=(height-i)*strip*4;
        pixels.data.set(buffer.subarray(end-strip*4,end),i*strip*4);
      }
      const left=section===2?strip-edge:0;
      draw.putImageData(pixels,start,0,left,0,section===1?strip:edge,height);
      return true;
    } finally {
      renderer.setRenderTarget(saved,face,level);
      shadow.autoUpdate=auto;shadow.needsUpdate=pending;
    }
  }
  return {canvas,expose,dispose(){target.dispose();canvas.width=canvas.height=0;}};
}

export function pocketPrint(photo:HTMLCanvasElement) {
  const canvas=document.createElement("canvas");
  try {
    canvas.width=1500;canvas.height=450;
    const c=canvas.getContext("2d",{alpha:false});
    if (!c) return;
    c.imageSmoothingQuality="high";
    c.drawImage(photo,0,0,1500,450);
    const image=canvas.toDataURL("image/jpeg",.82);
    return image.length<330_000?image:canvas.toDataURL("image/jpeg",.64);
  } finally {canvas.width=canvas.height=0;}
}
