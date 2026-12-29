import {trackShape} from './subject-regions.js?v=34';
// Operate in the displayed frame. A pixel offset in a room has no metric scale.
const area=o=>o.w*o.h;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const middle={x:.5,y:.5};
const screens=new Set(['tv','laptop']);
export const peripheral=o=>!!o&&o.type==='Food & drink'&&area(o)<.025&&
  o.score<.68&&Math.min(o.x,o.y,1-o.x,1-o.y)<.15;
const matches=(a,b)=>!!a&&(a.label===b.label||screens.has(a.label)&&screens.has(b.label))&&
  gap(a,b)<.155&&Math.min(area(a),area(b))>.44*Math.max(area(a),area(b));
const foreground=o=>!o.lost&&o.label!=='region'&&o.score>=.48&&area(o)>.012;

// Called only on detector results. Repainting a tracked patch cannot add votes.
// Prefer a large, consistently located subject, but protect real arrangements.
export function chooseSubject(previous,boxes,now,surface=false){
  const old=previous&&now-previous.seen<1550?previous:null;
  const candidates=[];
  for(const o of boxes){
    if(!['Object','Table item','Food & drink'].includes(o.type)||area(o)<.055||area(o)>.76)continue;
    const same=matches(old,o);
    if(o.score<.48&&!(screens.has(o.label)&&area(o)>.15&&o.score>=.32)&&!same)continue;
    if(o.score<.30||o.label==='chair'&&o.score<.65)continue;
    const weight=o.score*Math.sqrt(area(o))*(1-.5*gap(o,middle))*(same?1.38:1);
    const hits=same?old.hits+1:1;
    candidates.push({...o,weight,hits,seen:now});
  }
  const subject=candidates.sort((a,b)=>b.weight-a.weight)[0];
  if(!subject){
    // A missed inference can preserve identity, never authorize completion.
    return old&&now-old.seen<950?{...old,uncertain:true}:null;
  }
  const peers=boxes.filter(o=>foreground(o)&&!matches(o,subject)&&
    gap(o,subject)>.16&&o.type!=='Boat'&&o.label!=='chair');
  if(peers.some(o=>surface||area(o)>.24*area(subject)||o.score>=.66))return null;
  if(surface&&subject.type==='Food & drink')return null;
  const confirmed=subject.score>=.56||subject.hits>=2;
  return {...subject,confirmed,uncertain:subject.score<.48};
}

export function mainPoint(o,now){
  if(!o?.confirmed||o.lost||now-o.seen>1500)return null;
  const margin=Math.min(o.x-o.w/2,1-o.x-o.w/2,o.y-o.h/2,1-o.y-o.h/2);
  return {...o,type:'Main subject',primary:true,featured:true,region:true,noZoom:true,
    clipped:margin<.016||Math.max(o.w,o.h)>.89,uncertain:o.uncertain||now-o.seen>750};
}

// A bottle at the edge is not sufficient evidence for overhead food advice.
export function foodEvidence(items,surface){
  return items.some(o=>o.type==='Food & drink'&&!o.lost&&
    (surface&&o.score>=.30||o.score>=.48&&area(o)>=.012&&
      (!['bottle','wine glass'].includes(o.label)||area(o)>.045||items.some(p=>p!==o&&foreground(p)))));
}

// Keep a spread together when an individual label wins for a few frames.
// Ignore tiny peripheral detections and duplicated boxes on a single screen.
export function setEvidence(items,surface){
  const props=items.filter(o=>!o.lost&&o.score>=.32&&area(o)>.035&&!peripheral(o));
  const relevant=(a,b)=>a.type!=='Object'||a.score>=.56||area(a)>=.24*area(b);
  return surface&&props.length>0||props.some((o,i)=>props.slice(i+1).some(p=>
    gap(o,p)>.15&&!matches(o,p)&&(o.score>=.48||p.score>=.48)&&relevant(o,p)&&relevant(p,o)));
}

const words={
  left:['←','Pan left.'],right:['→','Pan right.'],up:['↑','Aim higher.'],down:['↓','Aim lower.']
};
// A step is advisory only. Never feed this back into shutter or zoom decisions.
export function guideStep(last,plan,painted,w,h,now,mirror=false){
  if(!plan||plan.aligned||plan.leveling||plan.point?.pinned||!w||!h)return null;
  const item=plan.point,kind=item?.primary?'main':item?.arranged?'set':item?.type||'sky';
  if(last&&(now-last.at>450||last.kind!==kind||now<last.at))last=null;
  const state={kind,at:now};
  const screen=painted??plan.dot;
  const x=(screen.x-.5)*w,y=(screen.y-.5)*h;
  const near=!!(plan.centered||Math.hypot(plan.dx,plan.dy)<.036*plan.span);
  if(near){
    state.since=last?.since??now;
    const waiting=item?.uncertain||item?.members?.some(o=>o.lost);
    if(Math.hypot(x,y)<=10.5&&(waiting?now-state.since>=320:plan.centered||now-state.since>=160)){
      state.positioned=true;
      state.instruction=item?.clipped&&(!item.uncertain||item.primary&&item.score>=.48)?
        'Position set. Step back for room.':item?.uncertain||item?.clipped||item?.members?.some(o=>o.lost)?
          'Position set. Check the edges.':'Position set. Hold steady.';
      state.arrow='◎';
    }
    return state;
  }
  // Avoid voice/text reversals when a moving dot crosses centre or when the
  // preferred axis changes by just a few pixels. Never repeat a wrong arrow.
  if(plan.shaking||plan.holding||item?.arranged&&item.uncertain||Math.hypot(x,y)<=12)return state;
  const dx=plan.dx*w,dy=plan.dy*h;
  const horizontal=Math.abs(dx)>Math.abs(dy)*(last?.axis==='x'?.72:last?.axis==='y'?1.38:1);
  if(horizontal?dx*x<=0:dy*y<=0)return state;
  const direction=horizontal?((dx<0)!==mirror?'left':'right'):dy<0?'up':'down';
  state.axis=horizontal?'x':'y';
  state.direction=direction;
  state.started=direction===last?.direction?last.started:now;
  if(now-state.started>=(item?.primary?200:420))[state.arrow,state.instruction]=words[direction];
  return state;
}

export function steadyLabel(last,value,now){
  if(!last||last.value===value||now-last.at>900)return {value,at:now};
  const since=last.next===value?last.since:now;
  return now-since>=550?{value,at:now}:{value:last.value,next:value,since,at:now};
}

// Keep an absolute reference, not a trailing average. Re-detection can move
// the centre of a clipped box even when the camera hasn't moved at all.
// Only the visual guide is latched. The current bounds, zoom and shutter
// continue to use fresh measurements in lockScene.
export function settleDot(last,plan,frame,now){
  if(!plan||plan.leveling||plan.point?.pinned||!frame)return null;
  const item=plan.point;
  const kind=item?.primary?'main':item?.arranged?'set':item?.type??'sky';
  const fixed=kind==='main'||kind==='set';
  const raw={x:plan.dot.x,y:plan.dot.y};
  const range=gap(raw,middle);
  const centered=plan.centered||plan.aligned||range<.001||
    fixed&&last?.kind===kind&&last.centered&&now-last.at<=550&&Math.hypot(plan.dx,plan.dy)<.04;
  // Long travel increases overshoot. Preserve direction and the last part
  // of the approach one-to-one, compress only the far end of the guide.
  const gain=fixed&&range>.065?(.065+.069*(1-Math.exp(-9*(range-.065))))/range:1;
  const aim=centered?{...middle}:{x:.5+(raw.x-.5)*gain,y:.5+(raw.y-.5)*gain};
  const reset={frame,kind,raw,aim,at:now,centered,fixed};
  if(!last||now-last.at>550||plan.aligned||
      last.frame.w!==frame.w||last.frame.h!==frame.h)return reset;
  const retain={...last,at:now};
  // An isolated missed box, temporary label or new peak must not drag a
  // settled point away. Only retain pixels, never the old success state.
  const switching=last.kind!==kind&&(last.fixed||fixed)&&
    !['Group','Distant person','Animal','Vehicle'].includes(kind);
  const leaving=last.centered&&!centered&&fixed;
  if(switching||leaving){
    const since=last.change?.kind===kind?last.change.since:now;
    const matched=last.frame===frame?middle:trackShape(last.frame,frame,{...middle,w:.77,h:.77});
    const stable=matched&&gap(matched,middle)<.025;
    // Match the existing 850 ms grace period for a provisional background.
    // Its high-contrast patch is not a new aim while the set is reacquired.
    const hold=last.fixed&&kind==='Scenery'?850:
      stable&&item?.uncertain?550:leaving&&stable?380:item?.primary&&!item.uncertain?100:230;
    if(now-since<hold)return {...retain,change:{kind,since},pending:null};
    return reset;
  }
  if(last.kind!==kind||centered||last.centered)return reset;
  retain.change=null;
  const delta=gap(aim,last.aim);
  // Compare to the last committed point so a slow, deliberate pan can
  // cross the threshold even if each individual sample barely moves.
  const close=range<.077;
  if(delta<(close?.009:fixed?.022:.014))return {...retain,pending:null};
  if(!fixed)return reset;
  const moved=last.frame===frame?middle:trackShape(last.frame,frame,{...middle,w:.77,h:.77});
  const still=moved&&gap(middle,moved)<.025;
  const returning=range+.015<gap(last.raw,middle);
  if(still&&!close&&delta<.044&&!returning)return {...retain,pending:null};
  // A change of measurement alone must persist. Release promptly when
  // a pan is corroborated by the image or when the ring is approached.
  if(close||moved&&!still||returning&&delta>.035)return reset;
  if(last.pending&&gap(last.pending.aim,aim)<.035&&now-last.pending.at>=160)return reset;
  const pending=last.pending&&gap(last.pending.aim,aim)<.035?last.pending:{aim,at:now};
  return {...retain,pending};
}
