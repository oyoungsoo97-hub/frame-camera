// The subject can move while the photographer follows a composition. Keep
// the chosen third and zoom, but measure the offset from each new image.
import {planScene,trackPoint,trackScenery} from './scene-plan.js?v=34';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const mix=(x,y,k)=>x+(y-x)*k;
const backdrop=p=>p?.region&&!p.pinned&&!p.arranged&&!p.featured&&
  (p.type==='Scenery'||p.type==='Night lights');
function followBackground(old,frame){
  if(!old.frame||!frame||!old.reference)return null;
  const ref=old.reference;
  // Return to the same keyframe for small movements. Accumulating one
  // rounded pixel per observation makes a stationary target slowly drift.
  return trackScenery(ref.frame,frame,ref.point)??
    (ref.frame!==old.frame?trackScenery(old.frame,frame,old.measured):null)??
    // A fast turn can leave the regular search area between two reads.
    // Widen it only after losing an established check, before retargeting.
    (old.plan?.aligned?trackScenery(old.frame,frame,old.measured,true):null);
}
function boundBackground(p){
  // An unnamed wide view has no single object to keep at the edge. Rebase
  // a long sweep within the middle third before the old target leaves the
  // frame and a new highlight pulls the dot through the center from afar.
  const dx=p.x-.5,dy=p.y-.5,r=Math.hypot(dx,dy);
  if(r<=1/6)return p;
  return {...p,x:.5+dx/(6*r),y:.5+dy/(6*r)};
}
function trackAnchor(old,frame,proposal){
  const before=old?.anchor;
  if(proposal?.arranged||before?.arranged||proposal?.featured||before?.primary)return null;
  if(!before||!frame||!old.frame||proposal?.pinned)return null;
  if(proposal?.type==='Group'||before.type==='Group')return null;
  if(proposal?.type==='Distant person'&&before.type!==proposal.type)return null;
  // Match a neighbourhood, not a local maximum. Keep the original
  // reference for small oscillations to avoid rounded pixel drift.
  if(!before.pinned&&old.reference){
    const ref=old.reference;
    const match=trackPoint(ref.frame,frame,ref.point,true);
    if(match&&distance(before,match)<.085&&match.x>.02&&match.x<.98&&match.y>.02&&match.y<.98){
      // Respect larger measured bounds even when tracking the same subject.
      if(proposal?.type===before.type&&distance(proposal,match)<.05){
        match.w=Math.max(match.w,proposal.w);match.h=Math.max(match.h,proposal.h);
      }
      return match;
    }
  }
  if(before.type==='Vertical landmark'&&proposal?.type===before.type&&Math.abs(before.x-proposal.x)<.045){
    const top=before.y-before.h/2,next=proposal.y-proposal.h/2;
    if(Math.abs(top-next)<.04)return {...before,x:proposal.x,y:next+before.h/2};
  }
  const near=proposal&&before.type===proposal.type&&distance(before,proposal)<.05;
  if(near)return null;
  // A brief new highlight or a late detector response should not steal focus.
  const tracked=trackPoint(old.frame,frame,old.measured??before,true);
  return tracked&&distance(before,tracked)<.085?tracked:null;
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
// A set can be centred while a dish is still cut off. Track the location
// separately from permission to zoom or declare the whole photo ready.
function placement(lock,anchor,frame,candidate,now){
  const prior=lock?.placement;
  const raw={x:candidate.cx,y:candidate.cy};
  const recent=prior&&now-lock.at<460;
  let mark=raw,ref=null;
  if(anchor.arranged&&recent&&prior.ref&&frame){
    // Rims enter and leave the detector as we pan. Prefer the displacement
    // of the same pixels over the centre of a newly expanded set of boxes.
    const r=prior.ref,match=trackScenery(r.frame,frame,r.mark);
    if(match&&distance(match,raw)<.048&&distance(match,prior.mark)<.085){
      mark={x:mix(raw.x,match.x,.42),y:mix(raw.y,match.y,.42)};
      if(distance(match,r.mark)<.038&&distance(match,raw)<.02)ref=r;
    }
  }
  if(anchor.arranged&&!ref&&frame)ref={frame,mark};
  const range=recent&&prior.centered ? .058 : .04;
  const near=distance(mark,{x:.5,y:.5})<range;
  const since=near?(recent?prior.since:null)??now:null;
  const centered=since!=null&&now-since>=120;
  return {mark,ref,since,centered};
}

// Under repeated changes of direction, use the short-term composition
// instead of asking the photographer to chase every step. The unsmoothed
// observation is still required for permission to declare the frame ready.
function settleSweep(lock,anchor,now){
  const prior=lock&&now-lock.at<360?lock.sweep:null;
  const recent=(prior?.recent??[]).filter(o=>now-o.t<1150);
  recent.push({x:anchor.x,y:anchor.y,t:now});
  if(recent.length>=3&&recent.slice(-3).every(p=>distance(p,anchor)<.018))
    return {recent:recent.slice(-3)};
  let travel=0;
  for(let i=1;i<recent.length;i++)travel+=distance(recent[i],recent[i-1]);
  const spread=travel-distance(recent[0],anchor);
  const shaking=recent.length>=3&&spread>.067;
  const activeUntil=shaking?now+390:prior?.activeUntil??0;
  if(now>=activeUntil||recent.length<3)return {recent,activeUntil};
  // Estimate independent corrections. A footstep can reverse the vertical
  // component several times while the horizontal offset is quite real.
  // Use only the part of each correction supported above its recent jitter.
  const axis=key=>{
    const errors=recent.map(p=>p[key]-.5);
    const tail=errors.slice(-4),latest=tail[tail.length-1];
    const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
    const avg=mean(errors);
    const sigma=Math.sqrt(mean(errors.map(v=>(v-avg)**2)));
    if(tail.every(e=>Math.abs(e)>.054&&e*latest>0))return .5+mean(tail);
    // A confident pan has a consistent sign. Suppress steering against
    // the most recent motion if the smoothed estimate still trails it.
    const noise=Math.min(.06,sigma*1.18);
    const bias=Math.sign(avg)*Math.max(0,Math.abs(avg)-noise);
    return .5+(bias*latest<0?0:bias);
  };
  const mark={x:axis('x'),y:axis('y')};
  return {recent,activeUntil,mark,active:Math.hypot(mark.x-.5,mark.y-.5)<.023};
}
export function lockScene(old,input,frame,now){
  const {scene,look,point}=input;
  if(input.still)return {plan:planScene(input)};
  if(!scene||old&&(now-old.at>1100||old.look!==look||old.frame?.w!==frame?.w||old.frame?.h!==frame?.h))old=null;
  const moving=look==='auto'&&point?.featured&&!point.pinned&&
    (point.type==='Vehicle'||point.type==='Animal');
  // Car roofs, rails and fences often compete with a moving foreground
  // for the horizon. Keep guidance on the moving subject in auto mode.
  const line=point?.arranged||point?.primary||moving?null:scene?.horizon;
  const expired=old?.anchor&&!point?.pinned&&now-old.seen>1100;
  const following=!expired&&look==='auto'&&backdrop(old?.anchor)&&
    (!point||backdrop(point))&&old.plan?.factor===1;
  let motion=following?followBackground(old,frame):null;
  if(following&&!motion&&point&&distance(point,old.measured)>.045){
    // A bright object entering one edge can obscure the full-frame match.
    // Try the patch around the original subject before changing direction.
    const local=trackPoint(old.frame,frame,old.measured,true);
    if(local&&distance(local,old.measured)<.085)motion=local;
  }
  const match=expired?null:following?motion:trackAnchor(old,frame,point);
  const raw=match??point;
  const anchor=look==='auto'&&backdrop(raw)?boundBackground(raw):raw;
  const idle={at:now,frame,look,plan:null};
  // A brief dip below the night-region detector threshold is harmless if
  // the same real texture is still measurable. Never bridge a blank frame.
  const dimTrack=motion&&!point&&motion.type==='Night lights'&&scene.brightness<48;
  if(!scene||(!anchor&&!line)||scene.lightIssue&&input.profile!=='Night lights'&&!dimTrack)return idle;
  // Large supported regions are measured on the whole image. A handheld
  // sweep can move their centre quickly without introducing a new object.
  const sameSet=anchor?.arranged&&old?.anchor?.arranged;
  const broad=anchor?.region&&old?.anchor?.region&&(sameSet||anchor.type===old.anchor.type);
  const same=!expired&&old?.plan&&(anchor?
    (sameSet||old.anchor?.type===anchor.type)&&(broad||distance(old.anchor,anchor)<.09):
    !old.anchor&&old.line&&Math.abs(line.y-old.line.y)<.085);
  // An isolated salient patch is only a hypothesis. Confirm it in place.
  // Explicit taps, a clean skyline and the first recognized object can
  // still guide immediately. Replacements must win on repeated frames.
  const confirmed=anchor?.type==='Group'||anchor?.type==='Distant person'||anchor?.arranged||anchor?.featured;
  if(!same&&!anchor?.pinned&&!confirmed&&(anchor?.type==='Detail'||old)){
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
  // The reticle animates separately. Smoothing a verified pan a second
  // time makes the photographer overshoot the center before it catches up.
  const weight=motion?1:broad&&subject&&distance(anchor,subject)>.04 ? .38 : subject&&distance(anchor,subject)<.04 ? .55 : .88;
  const p=subject?{...anchor,x:mix(subject.x,anchor.x,weight),y:mix(subject.y,anchor.y,weight)}:anchor;
  if(subject&&anchor.arranged){
    p.w+=2*Math.abs(p.x-anchor.x);p.h+=2*Math.abs(p.y-anchor.y);
  }
  const candidate=planScene({...input,profile:dimTrack?'Night lights':input.profile,point:p,scene:{...scene,horizon},lock:previous});
  if(!candidate)return null;
  // Even an unchanged object can yield a radically different aim point
  // after losing a skyline or changing bounds. Reacquire before drawing.
  if(previous&&!broad&&!anchor?.pinned&&Math.hypot(candidate.dx-previous.dx,candidate.dy-previous.dy)>.095)
    return {...idle,pending:pendingTarget(null,anchor,line,now)};
  const angle=Math.abs(horizon?.angle??0);
  const tilted=angle>(previous?.leveling?1.05:2.2);
  const leveling=tilted&&(!anchor||look!=='auto'||anchor.pinned||
    Math.hypot(candidate.dx,candidate.dy)<(previous?.leveling?.069:.042)*candidate.span);
  const scenic=look==='auto'&&backdrop(p)&&candidate.factor===1&&candidate.style==='classic';
  const error=scenic?Math.hypot(anchor.x-.5,anchor.y-.5):
    Math.max(Math.abs(candidate.dx),Math.abs(candidate.dy))/candidate.span;
  const settled=!broad||distance(anchor,p)<.025;
  // Frames with partial coverage or weak shape support do not contribute
  // to a later success. Keep measuring even during this dwell interval.
  const clipped=moving&&Math.min(anchor.x-anchor.w/2,1-anchor.x-anchor.w/2,anchor.y-anchor.h/2,1-anchor.y-anchor.h/2)<.012;
  const edgeSince=clipped?(lock?.edgeSince??now):null;
  const edge=edgeSince!=null&&now-edgeSince>=350;
  const eligible=!clipped&&!anchor?.clipped&&!anchor?.uncertain&&!anchor?.members?.some(o=>o.lost);
  // Enter only after consistent measurements, leave through a wider band.
  // Never apply a suggested crop to an out-of-tolerance frame.
  const observed=point&&raw&&point.type===raw.type&&distance(raw,point)<.05;
  const context=match&&(match.region||match.type==='Vertical landmark'||match.type==='Wide landmark'||match.type==='Night lights');
  const seen=observed||context&&point?now:lock?.seen;
  const fresh=(!horizon||!!measured)&&(!anchor||(observed||context&&candidate.factor<=1.01)&&distance(anchor,p)<.025*candidate.span);
  // A wide, unzoomed view has a small capture zone around the ring. Confirm
  // against the moving image, never against a dot animating across center.
  const inRange=settled&&eligible&&!tilted&&fresh;
  const departed=scenic&&lock?.checkPoint&&distance(anchor,lock.checkPoint)>.08;
  const continuous=!scenic||!!(lock&&!departed&&now-lock.at<450&&
    (motion||observed&&distance(anchor,lock.measured)<.012));
  const wasNear=continuous&&lock?.since!=null;
  const enter=scenic?(wasNear ? .057 : .047):.036;
  const since=inRange&&error<enter?(wasNear?lock.since:now):null;
  const dwell=anchor?.type==='Animal'?1050:anchor?.arranged?900:anchor?.featured?560:scenic?125:175;
  const keep=continuous&&previous?.aligned&&error<(scenic ? .067 : .055);
  const place=look==='auto'&&candidate.factor===1&&!leveling&&
    (anchor?.arranged||anchor?.type==='Group'||anchor?.featured||anchor?.type==='Distant person')?
    placement(lock,anchor,frame,candidate,now):null;
  const aligned=!!(inRange&&(keep||since!=null&&now-since>=dwell)&&
    (!place||distance(place.mark,{x:.5,y:.5})<.055));
  // Deadband affects only the drawn dot. Zoom and shutter decisions must
  // never use the last painted coordinates in place of a new measurement.
  const movingAtOne=moving&&candidate.factor===1&&candidate.style==='minimal';
  const sweep=scenic||movingAtOne?settleSweep(lock,anchor,now):null;
  let aim=sweep?.mark??place?.mark??{x:candidate.cx,y:candidate.cy};
  // Bound the visual lag on erratic backgrounds without changing the
  // tracked point, crop, movement threshold or confirmation criteria.
  if(movingAtOne){
    const d=Math.hypot(aim.x-.5,aim.y-.5);
    if(d>.04){
      const gain=(.04+.08*(1-Math.exp(-5*(d-.04))))/d;
      aim={x:.5+(aim.x-.5)*gain,y:.5+(aim.y-.5)*gain};
    }
  }
  let dot=previous?.dot&&distance(previous.dot,aim)<.012?previous.dot:aim;
  if(anchor?.arranged&&previous?.dot&&dot===aim&&!aligned){
    const k=1-Math.exp(-Math.max(0,now-lock.at)/205);
    dot={x:mix(previous.dot.x,aim.x,k),y:mix(previous.dot.y,aim.y,k)};
  }
  const holding=!!(scenic&&since!=null&&!aligned);
  if(holding||scenic&&aligned||place?.centered)dot={x:.5,y:.5};
  const plan={...candidate,aligned,leveling,dot,scenic,holding,edge,shaking:!!sweep?.active,centered:!!place?.centered};
  const reference=match&&anchor===match&&lock?.reference&&distance(lock.reference.point,match)<.04?
    lock.reference:anchor&&!anchor.pinned?{point:anchor,frame}:null;
  const checkPoint=scenic&&aligned?lock?.checkPoint??{x:anchor.x,y:anchor.y}:null;
  return {at:now,anchor:p,measured:anchor,reference,seen,look,frame,plan,placement:place,sweep,edgeSince,checkPoint,line:horizon,lineAt:measured?now:lock?.lineAt,since};
}

// A model can settle faster than the blue dot on screen. Only postpone
// confirmation here. Never infer alignment from an animated marker.
export function visiblePlan(plan,painted,width,height,now,lastTableAt,awaitingSubject=false){
  if(plan.scenic&&now-lastTableAt<850)
    return {...plan,aligned:false,holding:false,shaking:false};
  // The initial background can settle just before the first object or
  // group arrives. Keep the point in view throughout that hand-off.
  if(plan.scenic&&plan.aligned&&awaitingSubject)
    return {...plan,aligned:false,holding:true,dot:{x:.5,y:.5}};
  if(!plan.aligned||!painted||now-(painted.activeAt??painted.at)>1600)return plan;
  const gap=Math.hypot((painted.x-.5)*width,(painted.y-.5)*height);
  return gap>11?{...plan,aligned:false,holding:true,dot:{x:.5,y:.5}}:plan;
}

// Keep the blue point responsive to the subject and damp changes to the
// requested target when a profile, sleeve or knee flickers at a threshold.
// This only affects drawing. Recognition and shutter eligibility stay live.
export function steadySight(last,aim,now){
  if(!aim)return null;
  if(!last||now-last.at>350)return {...aim,at:now};
  const t=Math.min(100,Math.max(0,now-last.at));
  const smooth=(a,b,tau)=>Math.abs(a-b)<.001?a:mix(a,b,1-Math.exp(-t/tau));
  const returning=aim.fixed&&Math.hypot(aim.x-.5,aim.y-.5)+.01<Math.hypot(last.x-.5,last.y-.5);
  const lag=returning?46:aim.backdrop||aim.fixed&&!aim.scenic?54:115;
  const ux=smooth(last.x,aim.x,lag)-last.x,uy=smooth(last.y,aim.y,lag)-last.y;
  const speed=Math.min(1,.00034*t/(Math.hypot(ux,uy)||1));
  // Brake a reversal in the displayed scenic marker. A one-frame outlier
  // should not send the user back the way they just came. Keep the last
  // confirmed heading only briefly and never alter the measured target.
  let heading=aim.scenic&&!aim.holding&&now-last.heading?.at<300?last.heading:null;
  let turn=null,step=speed,restart=last.restart;
  if(aim.scenic&&Math.hypot(ux,uy)>0){
    if(heading&&ux*heading.x+uy*heading.y<0){
      turn=last.turn??now;
      if(now-turn<(returning?65:190))step=0;
      else restart=now;
    }
    // Ease back into motion instead of restarting at maximum speed.
    if(restart!=null&&now-restart<90)step*=.3+.7*(now-restart)/90;
    else restart=null;
    if(step&&t>0){heading={x:ux,y:uy,at:now};turn=null;}
  }
  const x=last.x+ux*step,y=last.y+uy*step;
  const target=(old,current,v,neutral)=>{
    // Only the portrait guide follows the dot on an inactive axis. The
    // optical center must not follow it when the dot snaps into the ring.
    if(aim.fixed)return current;
    const goal=neutral?v:current;
    const d=smooth(old,goal,195);
    if(!neutral&&(d-v)*(current-v)<=0)return current;
    // At an axis change the ring can be a quarter of the finder away.
    // Limit only the visual travel, with the same speed at any frame rate.
    return d;
  };
  const dx=target(last.tx,aim.tx,x,aim.x===aim.tx)-last.tx;
  const dy=target(last.ty,aim.ty,y,aim.y===aim.ty)-last.ty;
  const fraction=Math.min(1,.00032*t/(Math.hypot(dx,dy)||1));
  return {x,y,tx:last.tx+dx*fraction,ty:last.ty+dy*fraction,at:now,
    ...(aim.scenic?{heading,turn,restart}:{})};
}

// Keep the last actually drawn pixels through a short gap (e.g. pan to
// tilt, an occlusion, or a distant person taking over from a landmark).
// No old measurement, instruction or authorization to shoot is retained.
export function resumeSight(last,aim,now){
  if(!aim)return null;
  if(!last||now-(last.activeAt??last.at)>1600)return {...aim,at:now};
  // An alignment check or a level line can replace the dot briefly.
  // Do not spend the whole time it was hidden as motion on its return.
  const restart=now-last.at>115?now:last.resumed;
  const easing=restart!=null&&now-restart<110;
  const dt=Math.min(40,now-last.at);
  const next=steadySight({...last,at:now-dt*(easing?.42:1)},aim,now);
  if(aim.fixed){
    // At irregular refresh rates a long frame followed by a few quick
    // frames can spend too much travel in one glance. Budget the path
    // actually drawn, including the first frame after a brief pause.
    const trail=(last.trail??[]).filter(s=>now-s.at<120);
    const remaining=Math.max(0,.048-trail.reduce((total,s)=>total+s.step,0));
    const step=Math.hypot(next.x-last.x,next.y-last.y);
    if(step>remaining){
      next.x=mix(last.x,next.x,remaining/step);
      next.y=mix(last.y,next.y,remaining/step);
    }
    if(step&&remaining)trail.push({at:now,step:Math.min(step,remaining)});
    next.trail=trail;
  }
  if(easing)next.resumed=restart;
  return next;
}

// The two SVG layers share one visual history. Drive it at display rate,
// independently of the 3–10 Hz scene/pose inference callbacks.
export function paintSight(state,aim,dot,ring,w,h,line){
  cancelAnimationFrame(state.sightFrame);
  const draw=()=>{
    if(!dot.isConnected||!ring.isConnected||document.hidden||state.mode!=='camera'||!state.autoCoach)return;
    const p=state.liveAim=resumeSight(state.liveAim,aim,performance.now());
    const x=p.x*w,y=p.y*h,tx=p.tx*w,ty=p.ty*h;
    dot.setAttribute('cx',x);dot.setAttribute('cy',y);
    ring.setAttribute('cx',tx);ring.setAttribute('cy',ty);
    if(line)line.setAttribute('d','M'+x+' '+y+' L'+tx+' '+ty);
    if(Math.max(Math.abs(p.x-aim.x),Math.abs(p.y-aim.y),Math.abs(p.tx-aim.tx),Math.abs(p.ty-aim.ty))>.003)
      state.sightFrame=requestAnimationFrame(draw);
  };
  draw();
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
  if(raw.kind==='light'&&!raw.detected&&personHeld)
    return {current:{...raw,ready:false,metric:null,adjustments:null},key:identity(raw),shownAt:now,pending:null};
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
  // During an axis change, keep showing the current, measured correction
  // if it still points in the same direction. Never reuse the old offset.
  if(!prior.metric&&!cue.metric&&!cue.joint&&cue.kind!=='light'&&
     ['pan','vertical'].includes(prior.kind)&&prior.guideOffset){
    const horizontal=prior.kind==='pan',axis=horizontal?'x':'y';
    const delta=cue.offsets?.[axis]??(horizontal?cue.adjustments?.lateral:cue.adjustments?.vertical)?.delta;
    if(Number.isFinite(delta)&&delta*prior.guideOffset[axis]>0&&Math.abs(delta)>.018)
      return {...memory,pending,current:{...prior,center:cue.center,bodyCenter:cue.bodyCenter,
        guideOffset:{x:0,y:0,[axis]:delta},adjustments:null,metrics:[],ready:false}};
  }
  // Once the first axis is satisfied, show the measured second axis
  // immediately with a neutral cue until its direction has settled.
  if(!prior.metric&&!cue.metric&&!cue.joint&&cue.guideOffset&&
     [cue.center,cue.bodyCenter,cue.guideOffset.x,cue.guideOffset.y].every(Number.isFinite)&&
     ['pan','vertical'].includes(prior.kind)&&['pan','vertical'].includes(cue.kind)&&
     (prior.kind!==cue.kind||prior.arrow==='◎')){
    return {...memory,pending,current:{...cue,ready:false,arrow:'◎',instruction:'Move the dot into the ring.'}};
  }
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
