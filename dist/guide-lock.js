// The subject can move while the photographer follows a composition. Keep
// the chosen third and zoom, but measure the offset from each new image.
import {planScene,trackPoint} from './scene-plan.js?v=23';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(x,y,k)=>x+(y-x)*k;
function trackAnchor(old,frame,proposal){
  const before=old?.anchor;
  if(!before||!frame||!old.frame)return proposal;
  const near=proposal&&before.type===proposal.type&&distance(before,proposal)<.05;
  if(near||proposal?.pinned)return proposal;
  // A brief new highlight or a late detector response should not steal focus.
  const tracked=trackPoint(old.frame,frame,before);
  return tracked&&distance(before,tracked)<.09?tracked:proposal;
}
// A class label is not an identity. Two unrelated highlights anywhere in
// the view used to count as repeat sightings of the same "Detail".
function pendingTarget(old,anchor,line,now){
  const point=anchor??{type:'Horizon',x:.5,y:line.y};
  const prev=old?.pending;
  const same=prev&&prev.point.type===point.type&&distance(prev.point,point)<.048;
  const pending=same?{...prev,count:prev.count+1}:{point,count:1,start:now};
  const detail=point.type==='Detail';
  return pending.count>=(detail?3:2)&&now-pending.start>=(detail?480:220)?null:pending;
}
export function lockScene(old,input,frame,now){
  const {scene,look,point}=input;
  if(input.still)return {plan:planScene(input)};
  if(!scene||old&&(now-old.at>1100||old.look!==look||old.frame?.w!==frame?.w||old.frame?.h!==frame?.h))old=null;
  const line=scene?.horizon;
  const expired=old?.anchor&&!point?.pinned&&now-old.seen>800;
  const anchor=expired?point:trackAnchor(old,frame,point);
  const idle={at:now,frame,look,plan:null};
  if(!scene||(!anchor&&!line)||scene.lightIssue&&input.profile!=='Night lights')return idle;
  const same=!expired&&old?.plan&&(anchor?
    old.anchor?.type===anchor.type&&distance(old.anchor,anchor)<.09:
    !old.anchor&&old.line&&Math.abs(line.y-old.line.y)<.085);
  // An isolated salient patch is only a hypothesis. Confirm it in place.
  // Explicit taps, a clean skyline and the first recognized object can
  // still guide immediately. Replacements must win on repeated frames.
  if(!same&&!anchor?.pinned&&(anchor?.type==='Detail'||old)){
    const pending=pendingTarget(old,anchor,line,now);
    if(pending)return {...idle,pending};
  }
  const lock=same?old:null;
  const previous=lock?.plan;
  const oldLine=lock?.line;
  // Don't pull a subject onto a new horizontal edge halfway through a pan.
  const useLine=!lock||!anchor||oldLine&&line&&Math.abs(line.y-oldLine.y)<.085;
  const measured=!useLine?null:line&&oldLine&&Math.abs(line.y-oldLine.y)<.045?
    {...line,y:mix(oldLine.y,line.y,.45),angle:mix(oldLine.angle,line.angle,.45)}:line;
  const horizon=measured??(lock&&now-lock.lineAt<650?oldLine:null);
  const subject=anchor&&lock?.anchor;
  const weight=subject&&distance(anchor,subject)<.04 ? .55 : .88;
  const p=subject?{...anchor,x:mix(subject.x,anchor.x,weight),y:mix(subject.y,anchor.y,weight)}:anchor;
  const candidate=planScene({...input,point:p,scene:{...scene,horizon},lock:previous});
  if(!candidate)return null;
  // Even an unchanged object can yield a radically different aim point
  // after losing a skyline or changing bounds. Reacquire before drawing.
  if(previous&&!anchor?.pinned&&Math.hypot(candidate.dx-previous.dx,candidate.dy-previous.dy)>.095)
    return {...idle,pending:pendingTarget(null,anchor,line,now)};
  const angle=Math.abs(horizon?.angle??0);
  const leveling=angle>(previous?.leveling?1.05:2.2);
  const error=Math.max(Math.abs(candidate.dx),Math.abs(candidate.dy))/candidate.span;
  const entered=!leveling&&error<.036;
  const since=entered?(lock?.since??now):null;
  // Enter only after consistent measurements, leave through a wider band.
  // Never apply a suggested crop to an out-of-tolerance frame.
  const seen=point&&anchor&&point.type===anchor.type&&distance(anchor,point)<.05?now:lock?.seen;
  const fresh=(!horizon||!!measured)&&(!anchor||seen===now&&distance(anchor,p)<.025*candidate.span);
  const aligned=!!(fresh&&!leveling&&(lock?.plan?.aligned&&error<.055||entered&&now-since>=175));
  // Deadband affects only the drawn dot. Zoom and shutter decisions must
  // never use the last painted coordinates in place of a new measurement.
  const aim={x:candidate.cx,y:candidate.cy};
  const dot=previous?.dot&&distance(previous.dot,aim)<.012?previous.dot:aim;
  const plan={...candidate,aligned,leveling,dot};
  return {at:now,anchor:p,seen,look,frame,plan,line:horizon,lineAt:measured?now:lock?.lineAt,since:fresh?since:null};
}

// Small, sideways shoulder estimates on text can last two inferences.
// Give a clear head-and-shoulders pose priority on its very first frame.
export function pendingPortrait(since,points,at){
  const [nose,left,right]=[points?.[0],points?.[11],points?.[12]];
  if(!nose||!left||!right||!Number.isFinite(at))return null;
  const span=Math.abs(left.x-right.x),rise=(left.y+right.y)/2-nose.y;
  if(span>=.065&&rise>.015)return null;
  if(since==null||at<since||at-since>550)return at;
  return at-since<240?since:null;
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
