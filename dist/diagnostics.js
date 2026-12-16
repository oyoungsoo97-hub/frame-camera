// Explicit opt-in local diagnostics. No images, landmarks, identifiers or uploads.
const percentile=(values,p)=>{if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))];};
export class SessionDiagnostics {
  constructor(clock=()=>performance.now()){this.clock=clock;this.reset();}
  reset(at=this.clock()){this.started=at;this.granted=null;this.preview=null;this.firstPose=null;this.buckets=[];this.frames=0;this.lastCue=null;this.cueChanges=0;this.errors=0;}
  permissionGranted(at=this.clock()){this.granted=at;}
  previewReady(){this.preview=this.clock();}
  record({inferenceMs,renderMs,detected,cue}){
    const now=this.clock();if(detected&&this.firstPose===null)this.firstPose=now;
    const minute=Math.floor((now-this.started)/60000);
    let bucket=this.buckets.at(-1);
    if(!bucket||bucket.minute!==minute){bucket={minute,frames:0,detected:0,cueChanges:0,inference:[],render:[]};this.buckets.push(bucket);if(this.buckets.length>60)this.buckets.shift();}
    bucket.frames++;this.frames++;if(detected)bucket.detected++;
    if(cue!==this.lastCue){if(this.lastCue!==null){bucket.cueChanges++;this.cueChanges++;}this.lastCue=cue;}
    if(bucket.inference.length<600&&Number.isFinite(inferenceMs))bucket.inference.push(inferenceMs);
    if(bucket.render.length<600&&Number.isFinite(renderMs))bucket.render.push(renderMs);
  }
  snapshot(){
    return {schema:1,scope:'local browser diagnostics',durationMs:Math.round(this.clock()-this.started),permissionWaitMs:this.granted===null?null:Math.round(this.granted-this.started),permissionToPreviewMs:this.preview===null||this.granted===null?null:Math.round(this.preview-this.granted),previewToFirstPoseMs:this.firstPose===null||this.preview===null?null:Math.round(this.firstPose-this.preview),frames:this.frames,cueChanges:this.cueChanges,errors:this.errors,thermal:null,battery:null,minutes:this.buckets.map(b=>({minute:b.minute,frames:b.frames,detectedFrames:b.detected,cueChanges:b.cueChanges,inferenceP50Ms:percentile(b.inference,.5),inferenceP95Ms:percentile(b.inference,.95),renderP95Ms:percentile(b.render,.95)}))};
  }
}
