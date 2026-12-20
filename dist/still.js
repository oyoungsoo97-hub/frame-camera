import {withDeadline} from './camera-session.js?v=26';
import {cropPhoto,decodePhoto,encodePNG} from './film-process.js?v=26';
import {cropRect} from './coach.js?v=26';

// Only explicit single shots can use a separate sensor exposure. Retain the tap
// frame until a larger, geometrically compatible still is ready on disk.
export function compatibleStill(w,h,sw,sh){
  return w>sw && h>sh && w*h<=16000000 && Math.abs(w*sh/(sw*h)-1)<.015;
}
export function takeStill(track,Capture=globalThis.ImageCapture){
  if(!Capture||!track||track.readyState!=='live')return null;
  try{return withDeadline(new Capture(track).takePhoto(),{timeoutMs:3500}).catch(()=>null);}
  catch{return null;}
}
export async function makeStill(photo,blob,geometry){
  if(!blob||!/^image\//.test(blob.type))return null;
  const image=await decodePhoto(blob);
  const {sw,sh,w,h,zoom,mirror}=geometry;
  if(!compatibleStill(image.naturalWidth,image.naturalHeight,sw,sh))return null;
  const crop={...cropRect(image.naturalWidth,image.naturalHeight,w,h,zoom),mirror};
  const canvas=cropPhoto(image,crop);
  try{
    return {...photo,originalBlob:blob,originalWidth:image.naturalWidth,originalHeight:image.naturalHeight,crop,blob:await encodePNG(canvas),width:canvas.width,height:canvas.height,
      quality:null,sourceKind:'still'};
  }finally{canvas.width=1;}
}
