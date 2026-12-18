// A session change can cancel future exposures, never the exposure just taken.
export async function captureFrames({count,active,freeze,checkpoint,pause}){
  const frames=[];
  let error;
  for(let i=0;i<count && active();i++){
    try{
      const photo=await freeze(i);
      frames.push(photo);
      await checkpoint(photo);
      if(photo.persisted===false || !active())break;
      if(i+1<count)await pause();
    }catch(cause){error=cause;break;}
  }
  return {frames,error,interrupted:!active()||frames.length!==count};
}

// Advance the hold only on fresh detections, never from CSS animation time.
// A long inference gap or a single invalid frame restarts the full hold.
export function advanceHold(previous,now,valid,delayMs=2000){
  if(!valid)return {since:null,at:now,progress:0,fire:false};
  const since=previous?.since!=null&&now>=previous.at&&now-previous.at<=600?previous.since:now;
  const duration=delayMs===800?800:2000;
  const progress=Math.min(1,(now-since)/duration);
  return {since,at:now,progress,fire:progress>=1};
}
