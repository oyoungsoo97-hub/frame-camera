import {VisionRunner,liftShadows} from './pose-runner.js?v=32';
import {readEyes} from './shot-choice.js?v=32';
import {qualityStats} from './photo-analysis.js?v=32';
import {clamp} from './coach.js?v=32';

// Preserve the composition and take a private copy before any async step.
// A burst may release its full-size canvas well before the answer comes back.
function cropFace(canvas,points,burst){
  const nose=points?.[0],a=points?.[11],b=points?.[12];
  let rw=1,rh=1,x=0,y=0;
  if(!burst&&nose&&a&&b&&(nose.visibility??1)>.6){
    rw=clamp(Math.abs(a.x-b.x)*1.5,.14,.7);
    rh=clamp(Math.abs((a.y+b.y)/2-nose.y)*3.5,.18,.65);
    x=clamp(nose.x-rw/2,0,1-rw);y=clamp(nose.y-rh*.45,0,1-rh);
  }
  const w=rw*canvas.width,h=rh*canvas.height,k=burst?Math.min(1,640/w,768/h):Math.min(256/w,384/h);
  const input=document.createElement('canvas');
  input.width=Math.max(1,Math.round(w*k));input.height=Math.max(1,Math.round(h*k));
  input.getContext('2d').drawImage(canvas,x*canvas.width,y*canvas.height,w,h,0,0,input.width,input.height);
  return {input,w,h};
}
function measure(result,{input,w,h},burst){
  const faceLandmarks=[],faceBlendshapes=[],focus=[],details=[];
  const face=document.createElement('canvas');face.width=face.height=96;
  const ctx=face.getContext('2d',{willReadFrequently:true});
  for(const [i,points] of (result.faceLandmarks??[]).entries()){
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    const x=Math.max(0,Math.min(...xs)),y=Math.max(0,Math.min(...ys));
    const width=Math.min(1,Math.max(...xs))-x,height=Math.min(1,Math.max(...ys))-y;
    if(!(width>=.045&&height>=.045&&width*w>=24&&height*h>=24))continue;
    faceLandmarks.push(points);
    faceBlendshapes.push(result.faceBlendshapes?.[i]);
    ctx.drawImage(input,x*input.width,y*input.height,width*input.width,height*input.height,0,0,96,96);
    const q=qualityStats(ctx.getImageData(0,0,96,96),null,burst);
    focus.push(q.sharpness);
    if(Number.isFinite(q.detail))details.push(q.detail);
  }
  const reading=readEyes({faceLandmarks,faceBlendshapes});
  if(!burst)return reading.eyes==='unknown'?{eyes:'unknown'}:{eyes:reading.eyes,sharpness:Math.min(...focus)};
  if(details.length&&details.length===reading.faces)
    reading.faceDetail=Math.round((Math.min(...details)+details.reduce((a,b)=>a+b)/details.length)/2);
  return reading;
}
export class EyeCheck {
  constructor(){this.runner=new VisionRunner('face');this.closed=false;this.pending=false;}
  async init(){
    try{await this.runner.init();}
    catch(error){
      this.runner.close();
      if(this.closed)throw error;
      this.runner=null;
      // WebKit without worker WebGL support: avoid a synchronous GPU shader
      // compile on the first frame and yield to input before starting WASM.
      await new Promise(resolve=>setTimeout(resolve,0));
      if(this.closed)return;
      const {FilesetResolver,FaceLandmarker}=await import('./vendor/vision_bundle.mjs');
      const vision=await FilesetResolver.forVisionTasks(new URL('./vendor/wasm',location.href).href);
      if(this.closed)return;
      this.model=await FaceLandmarker.createFromOptions(vision,{
        baseOptions:{modelAssetPath:new URL('./vendor/face_landmarker.task',location.href).href,delegate:'CPU'},
        runningMode:'IMAGE',numFaces:4,outputFaceBlendshapes:true
      });
      if(this.closed)this.close();
    }
  }
  async check(canvas,points,locateInShade=false,burst=false){
    if(this.closed||this.pending)return null;
    this.pending=true;
    let crop;
    try{
      crop=cropFace(canvas,locateInShade?null:points,burst);
      if(locateInShade){
        // The small private copy is never used for exposure, eye quality,
        // capture or exports. Do not trust a shoulder crop in deep shadow.
        const ctx=crop.input.getContext('2d',{willReadFrequently:true});
        const image=ctx.getImageData(0,0,crop.input.width,crop.input.height);
        liftShadows(image.data);
        ctx.putImageData(image,0,0);
      }
      if(!this.runner){
        // Let the shutter start encoding before a compatibility-mode check.
        await new Promise(resolve=>setTimeout(resolve,0));
        if(this.closed)return null;
      }
      const result=this.runner?await this.runner.detect(crop.input,performance.now()):this.model.detect(crop.input);
      if(locateInShade)return this.closed?null:result.faceLandmarks?.[0]??null;
      return this.closed?null:measure(result,crop,burst);
    }finally{
      if(crop)crop.input.width=1;
      this.pending=false;
    }
  }
  close(){
    this.closed=true;
    this.runner?.close();
    this.model?.close();this.model=null;
  }
}
