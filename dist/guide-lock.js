// The subject can move while the photographer follows a composition. Keep
// the chosen third and zoom, but measure the offset from each new image.
import {planScene,trackPoint} from './scene-plan.js?v=22';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(x,y,k)=>x+(y-x)*k;
function trackAnchor(old,frame,proposal){
  const before=old?.anchor;
  if(!before||!frame||!old.frame)return proposal;
  const near=proposal&&before.type===proposal.type&&distance(before,proposal)<.12;
  if(near||proposal?.pinned)return proposal;
  // A brief new highlight or a late detector response should not steal focus.
  const tracked=trackPoint(old.frame,frame,before);
  return tracked||proposal;
}
export function lockScene(old,input,frame,now){
  const {scene,look,point}=input;
  if(input.still)return {plan:planScene(input)};
  if(!scene||old&&(now-old.at>1100||old.look!==look||old.frame?.w!==frame?.w||old.frame?.h!==frame?.h))old=null;
  const anchor=trackAnchor(old,frame,point);
  const same=old&&(!anchor&&!old.anchor||anchor&&old.anchor&&anchor.type===old.anchor.type&&distance(old.anchor,anchor)<.19);
  // Wait for a second observation of a competing subject. A stale target
  // cannot authorize a zoom, even while we are waiting.
  if(old&&!same&&now-old.at<700&&!point?.pinned){
    const type=anchor?.type??'none';
    if(old.pending!==type)return {...old,pending:type,since:null,
      plan:old.plan&&!old.plan.aligned?old.plan:null};
  }
  const lock=same?old:null;
  const previous=lock?.plan??lock?.saved;
  const line=scene?.horizon;
  const oldLine=lock?.line;
  const measured=line&&oldLine&&Math.abs(line.y-oldLine.y)<.045?
    {...line,y:mix(oldLine.y,line.y,.45),angle:mix(oldLine.angle,line.angle,.45)}:line;
  const horizon=measured??(lock&&now-lock.lineAt<550?oldLine:null);
  const subject=anchor&&lock?.anchor;
  const p=subject&&distance(anchor,subject)<.055?
    {...anchor,x:mix(subject.x,anchor.x,.55),y:mix(subject.y,anchor.y,.55)}:anchor;
  const candidate=planScene({...input,point:p,scene:{...scene,horizon},lock:previous});
  if(!candidate)return null;
  const angle=Math.abs(horizon?.angle??0);
  const leveling=angle>(previous?.leveling?1.05:2.2);
  const error=Math.max(Math.abs(candidate.dx),Math.abs(candidate.dy))/candidate.span;
  const entered=!leveling&&error<.036;
  const since=entered?(lock?.since??now):null;
  // Enter only after consistent measurements, leave through a wider band.
  // Never apply a suggested crop to an out-of-tolerance frame.
  const fresh=!anchor||!p||distance(anchor,p)<.025*candidate.span;
  const aligned=!!(fresh&&!leveling&&(lock?.plan?.aligned&&error<.055||entered&&now-since>=175));
  const plan={...candidate,aligned,leveling};
  return {at:now,anchor:p,look,frame,plan,saved:plan,line:horizon,lineAt:line?now:lock?.lineAt,since};
}

// Present one short action. Shutter eligibility always uses fresh tracking.
// During ambiguous transitions discard arrows and numbers before changing
// axes. No amount, pose, or ready state survives a lost detection.
const success=c=>c.ready||c.kind==='portrait'||c.kind==='framed';
const parked=c=>({...c,stage:null,kind:'settling',instruction:'Hold still for a moment.',arrow:'◎',
  detail:'Keep your framing steady.',ready:false,metric:null,adjustments:null,
  guideOffset:null,joint:null,metrics:[]});
function identity(c){
  if(c.stage)return c.stage;
  if(c.kind==='light')return c.kind+'|'+c.instruction;
  if(c.kind==='pose'||c.kind==='steady')return c.kind+'|'+c.instruction.replace(/[0-9.,]+/g,'#');
  return c.kind+'|'+c.arrow;
}
export function liveCue(memory,raw,now,personHeld=false){
  const priorCue=memory?.current;
  if(personHeld&&!raw.detected&&priorCue&&!priorCue.metric&&!priorCue.joint&&['pan','vertical'].includes(priorCue.kind)){
    const missingAt=memory.missingAt??now;
    if(now-missingAt<225)return {...memory,missingAt,pending:null,
      current:{...priorCue,detected:false,ready:false,guideOffset:null,adjustments:null,metrics:[]}};
  }
  const cue=personHeld&&!raw.detected?parked(raw):raw;
  const key=identity(cue),last=memory?.current;
  const accept=()=>({current:cue,key,shownAt:now,pending:null});
  if(success(cue)&&(!last||!last.detected)){
    const neutral=parked(cue);
    return {current:neutral,key:identity(neutral),shownAt:now,pending:{key,since:now}};
  }
  if(!last||cue.stage||last.stage||!cue.detected||!last.detected||cue.kind==='error'||cue.kind==='find')return accept();
  if(key===memory.key){
    // Update on-screen geometry immediately. Only rate-limit changes to
    // spoken/displayed numbers, and never retain a stale calibration.
    const retain=cue.metric&&last.metric&&now-memory.shownAt<320;
    return retain?{...memory,pending:null,current:{...cue,instruction:last.instruction,metric:last.metric}}:
      {...accept(),shownAt:cue.metric?now:memory.shownAt};
  }
  const pending=memory.pending?.key===key?memory.pending:{key,since:now};
  const delay=success(cue)?320:cue.kind==='pose'?540:cue.kind==='light'?450:330;
  if(now-pending.since>=delay)return accept();
  const prior=memory.current;
  // Invalidate a check mark instantly, and never keep sending a subject in
  // the wrong direction after crossing the target.
  if(success(prior)||prior.metric||prior.joint||success(cue)||prior.kind==='settling'||
     (prior.kind===cue.kind&&prior.arrow!==cue.arrow)){
    const neutral=parked(cue);
    return {current:neutral,key:identity(neutral),shownAt:now,pending};
  }
  return {...memory,pending,current:{...prior,guideOffset:null,adjustments:null,joint:null}};
}

// A warning starts with the first bad exposure. Require a short run of
// usable readings before going back to positioning or auto capture.
export function settleLight(last,scene,now){
  if(scene.lightIssue)return {...scene,unsafeAt:now};
  if(last?.lightIssue&&now-last.unsafeAt<600)
    return {...scene,unsafeAt:last.unsafeAt,lightIssue:true,lighting:last.lighting};
  return scene;
}
