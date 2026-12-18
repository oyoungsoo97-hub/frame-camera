// At most one frame in flight, and no camera image leaves this origin/device.
export class PoseRunner {
  constructor(){this.worker=null;this.pending=null;this.sequence=0;this.closed=false;}
  async init(){
    if(typeof Worker==='undefined'||typeof createImageBitmap==='undefined'||typeof OffscreenCanvas==='undefined')throw Error('Worker vision unavailable');
    this.worker=new Worker(new URL('./pose-worker.js?v=16',location.href));
    await new Promise((resolve,reject)=>{
      const finish=error=>{
        clearTimeout(timer);
        this.cancelInit=null;
        if(error)reject(error);else resolve();
      };
      this.cancelInit=()=>finish(Error('Vision session ended'));
      const timer=setTimeout(()=>finish(Error('Worker initialization timed out')),12000);
      this.worker.onerror=()=>{finish(Error('Worker vision unavailable'));this.fail();};
      this.worker.onmessage=({data})=>{
        if(data.type==='ready'){finish();}
        if(data.type==='error'){finish(Error(data.message));this.fail();}
        if(data.type==='result'&&this.pending?.id===data.id){const p=this.pending;this.pending=null;clearTimeout(p.timer);p.resolve(data);}
      };
      this.worker.postMessage({type:'init'});
    });
    if(this.closed)throw Error('Vision session ended');
    return this;
  }
  async detect(video,at){
    if(this.closed||this.pending)throw Error('Vision session unavailable');
    const id=++this.sequence;
    // Reserve before bitmap creation too, so no frame queue can build up.
    this.pending={id,reject:()=>{}};
    let bitmap;
    try{
      const width=Math.min(640,video.videoWidth),height=Math.max(1,Math.round(video.videoHeight*width/video.videoWidth));
      bitmap=await createImageBitmap(video,{resizeWidth:width,resizeHeight:height});
      if(this.closed){bitmap.close();throw Error('Vision session ended');}
      return await new Promise((resolve,reject)=>{
        this.pending={id,resolve,reject,timer:setTimeout(()=>this.fail(),4000)};
        this.worker.postMessage({type:'frame',id,at,bitmap},[bitmap]);
      });
    }catch(error){bitmap?.close();this.pending=null;throw error;}
  }
  fail(){if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(Error('Vision frame unavailable'));this.pending=null;}}
  close(){this.closed=true;this.cancelInit?.();this.fail();this.worker?.terminate();this.worker=null;}
}
