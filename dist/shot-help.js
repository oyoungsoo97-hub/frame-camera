// All state here is local to the current view. Do not retain coordinates or
// record an event when a user opens a photo or asks for guidance.
import {compareBurst} from './shot-choice.js?v=34';

// Only an actual approach followed by a clear departure counts. Use the
// painted distance in CSS pixels, never the detector's future destination.
export function aimHelp(last,distance,now,subject='scene'){
  if(!Number.isFinite(distance)||distance<0||!Number.isFinite(now))return null;
  if(!last||now-last.at>520||now<last.at||last.subject!==subject)
    last={subject,exits:[],until:0,cooldown:0};
  if(now===last.at)return last;
  const next={...last,at:now,exits:last.exits.filter(t=>now-t<6500)};
  if(distance<=11){
    next.entered=last.entered??now;
    next.until=0;
    if(now-next.entered>=150)next.armed=true;
    if(now-next.entered>=1200)next.exits=[];
  }else if(distance>=18){
    if(last.armed&&now>=last.cooldown)next.exits.push(now);
    next.entered=null;next.armed=false;
    if(next.exits.length>=2){
      next.until=now+2600;next.cooldown=now+12000;next.exits=[];
    }
  }
  next.offer=now<next.until;
  return next;
}

// Two independent samples confirm the background. A single disagreement
// drops readiness immediately, without sending the phone the other way.
export function passProgress(last,match,now){
  const recent=last&&now>last.at&&now-last.at<750?last:null;
  if(!match)return {at:now,match:null,phase:'unknown'};
  if(match.aligned){
    const confirmed=recent?.match?.aligned===true;
    return {at:now,match,phase:confirmed?'placed':'settling'};
  }
  return {at:now,match,phase:recent?.phase==='placed'?'settling':'pan'};
}

// Show an alternative only inside this burst. Require explicit evidence for
// every face, and never replace the user's cover while previewing a sibling.
export function reviewAdvice(photo,group=[]){
  if(!photo||photo.print||photo.storyId)return null;
  const q=photo.quality;
  if(q?.eyes==='closed'){
    const candidates=photo.burstId?group.filter(other=>other.id!==photo.id&&other.burstId===photo.burstId&&other.blob):[];
    // On gallery reload only the sibling ID and aggregate eye status remain.
    // Never reconstruct a face count from old or incomplete records.
    if(!q.faces)return {note:'Someone may have blinked.',alternative:candidates.find(f=>
      f.id===photo.openAlternativeId&&f.quality?.eyes==='open'&&!f.retake&&!f.marginWarning&&!f.quality.framing?.warning)??null};
    const count=Math.max(1,q.faces||1,...candidates.map(f=>f.quality?.faces||0));
    const clear=candidates.filter(f=>{
      const eyes=f.quality;
      return eyes?.eyes==='open'&&eyes.faces===count&&eyes.open===count&&!eyes.closed&&
        !eyes.uncertain&&!f.retake&&!f.marginWarning&&!eyes.framing?.warning;
    });
    const alternative=clear.length?clear[compareBurst(clear).winner]:null;
    return {note:'Someone may have blinked.',alternative};
  }
  const note=photo.retake||photo.marginWarning||q?.framing?.warning;
  return note?{note,alternative:null}:null;
}
