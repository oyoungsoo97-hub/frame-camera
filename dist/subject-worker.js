// Optional local detector. Only normalized object boxes leave this worker.
let model,lastCenter=-Infinity;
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
      // Lower-scoring neighbours may corroborate a tabletop, but cannot
      // start a portrait, choose a single subject or authorize a zoom.
      model=await api.ObjectDetector.createFromOptions(vision,{baseOptions:{modelAssetBuffer:new Uint8Array(bytes),delegate:'CPU'},runningMode:'IMAGE',scoreThreshold:.25,maxResults:12});
      self.postMessage({type:'ready'});
    }else{
      const {bitmap,id}=data,sw=bitmap.width,sh=bitmap.height;
      const detections=model.detect(bitmap).detections.map(({boundingBox,categories})=>({sw,sh,boundingBox,categories}));
      // Distant people can occupy fewer than 30 detector pixels. One
      // bounded second look in the centre helps on an empty full-frame
      // result. Preserve the original axes, resolution and preview zoom.
      if(data.checkCenter&&!detections.some(d=>d.categories[0]?.score>=.48)&&performance.now()-lastCenter>1100&&
         typeof createImageBitmap==='function'){
        lastCenter=performance.now();
        const x=Math.floor(sw*.23),y=Math.floor(sh*.23);
        let tile;
        try{
          tile=await createImageBitmap(bitmap,x,y,sw-2*x,sh-2*y);
          const people=model.detect(tile).detections.filter(d=>d.categories?.[0]?.categoryName==='person'&&d.categories[0].score>=.48);
          if(people.length===1){
            const {boundingBox:b,categories}=people[0];
            if(b&&b.originX>1&&b.originY>1&&b.originX+b.width<tile.width-1&&b.originY+b.height<tile.height-1)
              detections.push({sw,sh,categories,boundingBox:{...b,originX:x+b.originX,originY:y+b.originY}});
          }
        }catch{/* Optional crop unsupported. Keep the full-frame result. */}
        finally{tile?.close();}
      }
      self.postMessage({type:'objects',id,detections});
    }
  }catch(error){self.postMessage({type:'unavailable',reason:error.name});}
  finally{data.bitmap?.close();}
};
