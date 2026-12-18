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
  video.srcObject=stream;
  // A playing video can deliver its first frame before the play() promise
  // settles. Accept either signal. Never treat metadata alone as a usable frame.
  let onPlaying,callback;
  const frame=new Promise(resolve=>{
    onPlaying=()=>{
      if(video.srcObject===stream&&!video.paused&&video.readyState>=2&&video.videoWidth&&video.videoHeight)resolve();
    };
    video.addEventListener?.('playing',onPlaying);
    callback=video.requestVideoFrameCallback?.(onPlaying);
  });
  const clean=()=>{
    video.removeEventListener?.('playing',onPlaying);
    if(callback!=null)video.cancelVideoFrameCallback?.(callback);
  };
  try{
    return withDeadline(Promise.race([video.play(),frame]),{
      timeoutMs:12000,...options,timeoutName:'CameraPlaybackTimeout'
    }).finally(clean);
  }catch(error){clean();throw error;}
}
