// Each detector owns its worker. Face warm-up must never queue behind (or stall)
// pose, the shutter or another camera session. Hold at most one bitmap per task.
export class VisionRunner {
  constructor(kind='pose'){
    this.kind=kind;this.worker=null;this.pending=null;this.sequence=0;this.closed=false;
  }
  async init(){
    if(typeof Worker==='undefined'||typeof createImageBitmap==='undefined'||typeof OffscreenCanvas==='undefined')throw Error('Worker vision unavailable');
    this.worker=new Worker(new URL('./pose-worker.js?v=25',location.href));
    await new Promise((resolve,reject)=>{
      const finish=error=>{
        clearTimeout(timer);
        this.cancelInit=null;
        if(error)reject(error);else resolve();
      };
      this.cancelInit=()=>finish(Error('Vision session ended'));
      const timer=setTimeout(()=>finish(Error('Worker initialization timed out')),12000);
      this.worker.onerror=()=>{finish(Error('Worker vision unavailable'));this.close();};
      this.worker.onmessage=({data})=>{
        if(data.type==='ready'){this.simd=data.simd;finish();}
        if(data.type==='error'){finish(Error(data.message));this.close();}
        if(data.type==='result'&&this.pending?.id===data.id&&this.pending.resolve){
          const p=this.pending;this.pending=null;clearTimeout(p.timer);p.resolve(data);
        }
      };
      this.worker.postMessage({type:'init',kind:this.kind});
    });
    if(this.closed)throw Error('Vision session ended');
    return this;
  }
  async detect(source,at){
    if(this.closed||this.pending||!this.worker)throw Error('Vision session unavailable');
    const id=++this.sequence;
    const promise=new Promise((resolve,reject)=>{
      this.pending={id,resolve,reject,timer:setTimeout(()=>this.close(),4000)};
    });
    // The watchdog covers bitmap creation too. A stalled video track must not
    // prevent cancellation. A bitmap delivered after close is released locally.
    const options=this.kind==='pose'?frameSize(source.videoWidth||source.width,source.videoHeight||source.height):undefined;
    Promise.resolve().then(()=>createImageBitmap(source,options)).then(bitmap=>{
      if(this.closed||this.pending?.id!==id){bitmap.close();return;}
      try{this.worker.postMessage({type:'frame',id,at,bitmap},[bitmap]);}
      catch(error){bitmap.close();throw error;}
    }).catch(()=>this.close());
    return promise;
  }
  fail(){if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(Error('Vision frame unavailable'));this.pending=null;}}
  close(){this.closed=true;this.cancelInit?.();this.fail();this.worker?.terminate();this.worker=null;}
}
export {VisionRunner as PoseRunner};

// This size applies only to ML input. Never lower the stream or photo resolution.
export function frameSize(w,h){
  const factor=Math.min(1,640/w,896/h);
  return {resizeWidth:Math.max(1,Math.round(w*factor)),resizeHeight:Math.max(1,Math.round(h*factor))};
}

// Retry missed detections with a shadow lift only on a small analysis buffer.
// No extra inference per tick. Bright scenes and sustained misses release it.
const shadows=Uint8ClampedArray.from({length:256},(_,i)=>255*Math.sqrt(i/255));
export function liftShadows(data){
  for(let i=0;i<data.length;i+=4)for(let k=i;k<i+3;k++)data[k]=shadows[data[k]];
}
export function retryInShadow(light,misses,boosted,history=0){
  return Number.isFinite(light)&&light>=24&&light<(boosted?96:78)&&
    ((boosted&&misses<2)||misses>=2&&misses%5===2||misses===1&&(history&5)===5);
}

// A covered lens or solid video feed cannot support a pose. Check the current
// RGB frame (including faces near the edges), not the previous tracking mask.
export function hasPoseDetail({width,height,data}){
  const dx=Math.max(1,width>>6),dy=Math.max(1,height>>6);
  const mid=((height>>1)*width+(width>>1))*4;
  for(let y=dy>>1;y<height;y+=dy)for(let x=dx>>1;x<width;x+=dx){
    const i=4*(y*width+x);
    if(Math.abs(data[i]-data[mid])>6||Math.abs(data[i+1]-data[mid+1])>6||
       Math.abs(data[i+2]-data[mid+2])>6)return true;
  }
  return false;
}
