// Camera permission and video startup must remain independent of ML initialization.
export function withDeadline(promise, { timeoutMs=25000, signal, timeoutName='CameraTimeoutError', onLateResolve=()=>{} }={}) {
  return new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(fn,value)=>{if(settled)return false;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);fn(value);return true;};
    const abort=()=>finish(reject,new DOMException('Camera start cancelled','AbortError'));
    const timer=setTimeout(()=>finish(reject,new DOMException('Camera start timed out',timeoutName)),timeoutMs);
    Promise.resolve(promise).then(value=>{if(!finish(resolve,value))onLateResolve(value);},error=>finish(reject,error));
    if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  });
}

export function requestCamera(mediaDevices, facing, options={}) {
  // Call getUserMedia immediately in the button's user-activation task.
  const {deviceId,highResolution,...deadline}=options;
  const video=deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:facing}};
  if(highResolution){
    // Soft preferences only. Avoid increasing the live pixel budget on small devices.
    const {deviceMemory,hardwareConcurrency}=globalThis.navigator??{};
    const large=hardwareConcurrency>=6&&!(deviceMemory<4);
    Object.assign(video,{width:{ideal:large?2560:1920},height:{ideal:large?1920:1440}});
  }
  const request=mediaDevices.getUserMedia({audio:false,video});
  return withDeadline(request,{...deadline,timeoutName:'CameraPermissionTimeout',onLateResolve:stream=>stream.getTracks().forEach(track=>track.stop())});
}

export function playCamera(video,stream,options={}) {
  // Make the element visible BEFORE attaching/playing a stream on WebKit.
  video.hidden=false;
  video.muted=true;
  video.defaultMuted=true;
  video.autoplay=true;
  video.playsInline=true;
  video.setAttribute('playsinline','');
  video.setAttribute('webkit-playsinline','');
  video.setAttribute('muted','');
  // The preview and the permission request have different lifetimes. After a
  // pause or lens change WebKit may leave play() pending and emit no event.
  // Reattach the same granted stream once. Never reopen the device.
  const {retryMs=1200,signal}=options;
  let attempt=0,callback,retry,onFrame,blocked;
  const events=['loadeddata','canplay','playing'];
  const unwatch=()=>{
    if(callback!=null)video.cancelVideoFrameCallback?.(callback);
    callback=null;
  };
  const clean=()=>{
    clearTimeout(retry);unwatch();attempt++;
    for(const name of events)video.removeEventListener?.(name,onFrame);
  };
  const playback=new Promise((resolve,reject)=>{
    const current=()=>video.srcObject===stream&&!signal?.aborted;
    const visible=()=>current()&&!video.hidden&&!globalThis.document?.hidden&&stream.active!==false;
    onFrame=()=>{
      if(!current()||video.readyState<2||!video.videoWidth||!video.videoHeight)return false;
      if(video.paused){
        if(blocked){
          const error=blocked;
          blocked=null;
          clearTimeout(retry);
          // Give WebKit time to paint the inline preview after loadeddata.
          // Only replay this granted, silent stream, at most once.
          retry=setTimeout(()=>{
            if(!visible()||!video.muted){reject(error);return;}
            if(onFrame())return;
            try{play(attempt,false);}catch(e){reject(e);}
          },64);
        }
        return false;
      }
      resolve();return true;
    };
    const play=(generation,canRetry)=>{
      Promise.resolve(video.play()).then(()=>{
        if(generation!==attempt||!current())return;
        if(video.readyState===undefined)resolve();
        else onFrame();
      },error=>{
        if(generation!==attempt)return;
        // A fast grant may beat video metadata. Do not retry a permission
        // denial, a stream with audio, or an already playable blocked video.
        if(!canRetry||error?.name!=='NotAllowedError'||!visible()||!video.muted||
            stream.getAudioTracks?.().length!==0||!(video.readyState<2)){
          reject(error);return;
        }
        clearTimeout(retry);
        blocked=error;
        retry=setTimeout(()=>reject(error),850);
      });
    };
    const start=()=>{
      const generation=++attempt;
      video.srcObject=stream;
      callback=video.requestVideoFrameCallback?.(onFrame);
      play(generation,generation===1);
    };
    if(signal?.aborted){reject(new DOMException('Camera start cancelled','AbortError'));return;}
    for(const name of events)video.addEventListener?.(name,onFrame);
    start();
    retry=setTimeout(()=>{
      if(!visible()||onFrame())return;
      // The first play promise can reject with AbortError on detachment.
      attempt++;
      try{
        unwatch();video.pause?.();video.srcObject=null;video.load?.();start();
      }catch(error){reject(error);}
    },retryMs);
  });
  return withDeadline(playback,{timeoutMs:12000,...options,timeoutName:'CameraPlaybackTimeout'}).finally(clean);
}
