import {requestCamera,playCamera} from './camera-session.js?v=17';
import {PoseRunner} from './pose-runner.js?v=17';

// One owner per permission request. Model preparation never receives pixels
// until the camera is granted, attached and playing in the visible viewfinder.
export function beginCamera(facing='environment',deviceId=null){
  const timing={requested:performance.now()};
  const controller=new AbortController();
  const runner=new PoseRunner();
  let unclaimed=null,playing=null;
  const cancel=()=>{
    controller.abort();
    unclaimed?.getTracks().forEach(track=>track.stop());
    unclaimed=null;
    runner.close();
  };
  const request=(async()=>{
    const stream=await requestCamera(navigator.mediaDevices,facing,{signal:controller.signal,deviceId,highResolution:true});
    if(controller.signal.aborted){
      stream.getTracks().forEach(track=>track.stop());
      throw new DOMException('Camera setup cancelled','AbortError');
    }
    timing.granted=performance.now();
    unclaimed=stream;
    return stream;
  })();
  // Denial may happen while the rest of the document is still in transit.
  request.catch(()=>runner.close());
  const ready=runner.init().then(()=>true,()=>{runner.close();return false;});
  return {cancel,controller,runner,ready,timing,
    preview(video){
      // A long download can outlast permission and the first video frame.
      // Both consumers use the same stream and playback operation.
      // A stream may already be granted during parsing. WebKit can pause
      // animation frames until load, so resolve layout synchronously here.
      request.then(stream=>{
        if(!unclaimed||controller.signal.aborted||document.hidden)return;
        video.hidden=false;
        if(!video.getClientRects().length)return;
        playing=playCamera(video,stream,{signal:controller.signal});
        playing.catch(()=>{});
      },()=>{});
    },
    play(video,stream){
      return playing??playCamera(video,stream,{signal:controller.signal});
    },
    async take(){
      const stream=await request;
      if(!unclaimed||controller.signal.aborted)throw new DOMException('Camera setup cancelled','AbortError');
      unclaimed=null;
      return stream;
    }
  };
}
