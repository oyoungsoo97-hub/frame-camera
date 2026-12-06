// Classic Worker: the bundled MediaPipe WASM loader uses importScripts.
let model;
self.onmessage=async({data})=>{
  if(data.type==='init'){
    try{
      const {FilesetResolver,PoseLandmarker}=await import('./vendor/vision_bundle.mjs');
      const vision=await FilesetResolver.forVisionTasks(new URL('./vendor/wasm',self.location.href).href);
      model=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:new URL('./vendor/pose_landmarker_lite.task',self.location.href).href,delegate:'CPU'},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.5});
      self.postMessage({type:'ready'});
    }catch(error){self.postMessage({type:'error',message:String(error.message)});}
  }else if(data.type==='frame'){
    const start=performance.now();
    try{const r=model.detectForVideo(data.bitmap,data.at);self.postMessage({type:'result',id:data.id,landmarks:r.landmarks[0]??null,elapsed:performance.now()-start});}
    catch(error){self.postMessage({type:'error',message:String(error.message)});}
    finally{data.bitmap.close();}
  }
};
