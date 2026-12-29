// Classic Worker: the bundled MediaPipe WASM loader uses importScripts.
// Use separate workers so a cold face detector cannot stall live pose inference.
let model,face=false;
self.onmessage=async({data})=>{
  if(data.type==='init'){
    try{
      face=data.kind==='face';
      const asset=face?'face_landmarker.task':'pose_landmarker_lite.task';
      const [api,modelAssetBuffer]=await Promise.all([
        import('./vendor/vision_bundle.mjs'),
        fetch('./vendor/'+asset).then(response=>{
          if(!response.ok)throw Error('Vision asset unavailable');
          return response.arrayBuffer();
        }).then(bytes=>new Uint8Array(bytes))
      ]);
      const vision=await api.FilesetResolver.forVisionTasks(new URL('./vendor/wasm',self.location.href).href);
      const baseOptions={modelAssetBuffer,delegate:'CPU'};
      model=face
        ?await api.FaceLandmarker.createFromOptions(vision,{baseOptions,runningMode:'IMAGE',numFaces:4,outputFaceBlendshapes:true})
        :await api.PoseLandmarker.createFromOptions(vision,{baseOptions,runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.5});
      self.postMessage({type:'ready',simd:await api.FilesetResolver.isSimdSupported()});
    }catch(error){self.postMessage({type:'error',message:String(error.message)});}
  }else if(data.type==='frame'){
    const start=performance.now();
    try{
      if(face){
        const {faceLandmarks,faceBlendshapes}=model.detect(data.bitmap);
        // Keep correspondence by detection index, without transferring a face mesh.
        const boxes=(faceLandmarks??[]).map(points=>{
          const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
          return [{x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)}];
        });
        const signals=(faceBlendshapes??[]).map(({categories})=>({
          categories:categories.filter(c=>/^(eyeBlink|mouthSmile)(Left|Right)$/.test(c.categoryName))
        }));
        self.postMessage({type:'result',id:data.id,faceLandmarks:boxes,faceBlendshapes:signals});
      }else{
        const r=model.detectForVideo(data.bitmap,data.at);
        self.postMessage({type:'result',id:data.id,landmarks:r.landmarks[0]??null,elapsed:performance.now()-start});
      }
    }catch(error){self.postMessage({type:'error',message:String(error.message)});}
    finally{data.bitmap.close();}
  }
};
