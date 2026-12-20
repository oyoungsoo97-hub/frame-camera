// Optional local detector. Only normalized object boxes leave this worker.
let model;
self.onmessage=async({data})=>{
  try{
    if(data.type==='start'){
      // Some WebKit builds expose OffscreenCanvas without worker WebGL.
      // Avoid downloading another model when its texture upload cannot run.
      if(typeof OffscreenCanvas==='undefined'||typeof WebGL2RenderingContext==='undefined'){
        self.postMessage({type:'unavailable',reason:'worker-graphics'});return;
      }
      const [api,bytes]=await Promise.all([import('./vendor/vision_bundle.mjs'),
        fetch('./vendor/efficientdet_lite0.tflite').then(r=>{if(!r.ok)throw Error();return r.arrayBuffer();})]);
      const vision=await api.FilesetResolver.forVisionTasks(new URL('./vendor/wasm',self.location.href).href);
      model=await api.ObjectDetector.createFromOptions(vision,{baseOptions:{modelAssetBuffer:new Uint8Array(bytes),delegate:'CPU'},runningMode:'IMAGE',scoreThreshold:.48,maxResults:7});
      self.postMessage({type:'ready'});
    }else{
      const {bitmap,id}=data,sw=bitmap.width,sh=bitmap.height;
      const detections=model.detect(bitmap).detections.map(({boundingBox,categories})=>({sw,sh,boundingBox,categories}));
      self.postMessage({type:'objects',id,detections});
    }
  }catch(error){self.postMessage({type:'unavailable',reason:error.name});}
  finally{data.bitmap?.close();}
};
