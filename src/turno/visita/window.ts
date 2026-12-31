import { PerspectiveCamera, SRGBColorSpace, WebGLRenderTarget } from "three";
import type { Game } from "../../core/types";

// A single exposure through the passenger window. Do not switch the
// player's view, make another animation tick, or render a live preview.
export function passengerView(g:Game) {
  const width=640,height=400;
  const image = new WebGLRenderTarget(width,height,{generateMipmaps:false});
  image.texture.name="Mamá · Por la ventanilla";
  image.texture.colorSpace=SRGBColorSpace;
  const camera=new PerspectiveCamera(54,width/height,.18,1200);
  const pixels=new Uint8Array(width*height*4);
  const canvas=document.createElement("canvas");
  canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext("2d"), frame=ctx?.createImageData(width,height);
  const {renderer}=g;
  function expose() {
    if (!ctx || !frame || renderer.getContext().isContextLost()) return;
    const p=g.focus,s=Math.sin(g.heading),c=Math.cos(g.heading);
    const x=p.x-c*1.03+.2*s, z=p.z+s*1.03+.2*c;
    camera.position.set(x,p.y+1.28,z);
    camera.lookAt(x+5.6*s-7.7*c,p.y+3.28,z+5.6*c+7.7*s);
    const old=renderer.getRenderTarget(), shadow=renderer.shadowMap;
    const auto=shadow.autoUpdate, pending=shadow.needsUpdate;
    try {
      shadow.autoUpdate=shadow.needsUpdate=false;
      renderer.setRenderTarget(image);
      renderer.render(g.scene,camera);
      renderer.readRenderTargetPixels(image,0,0,width,height,pixels);
      if (renderer.getContext().isContextLost()) return;
      for (let y=0; y<height; ++y) {
        const k=(height-y-1)*width*4;
        frame.data.set(pixels.subarray(k,k+width*4),y*width*4);
      }
      ctx.putImageData(frame,0,0);
      return canvas.toDataURL("image/jpeg",.84);
    } finally {
      renderer.setRenderTarget(old);
      shadow.needsUpdate=pending;
      shadow.autoUpdate=auto;
    }
  }
  return {expose,dispose() { image.dispose(); canvas.width=canvas.height=0; }};
}
