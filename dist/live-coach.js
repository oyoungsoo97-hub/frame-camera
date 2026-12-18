import {clamp,waveTarget} from './coach.js?v=16';
import {formatDistance} from './metric-guide.js?v=16';

export function personVisible(points){
  return [0,11,12].every(i=>{const p=points?.[i];return p&&(p.visibility??1)>.65&&p.x>.01&&p.x<.99&&p.y>.01&&p.y<.99;});
}

// Set one composition per scene. A moving subject must not move their own target.
export function settleComposition(previous, scene, person, now) {
  if (!scene) return previous;
  const mode = person ? 'person' : 'scenery';
  if (previous?.locked && previous.mode === mode) return previous;
  const targetX = scene.meaningful ? scene.targetX : .5;
  const style = person ? scene.style : 'travel';
  const key = `${mode}:${style}:${targetX.toFixed(2)}`;
  const next = previous?.key === key ? {...previous, count:previous.count+1} : {key, count:1, since:now};
  return {...next, mode, style, targetX, locked:next.count>=3 && now-next.since>=650};
}

export function recommendPose(points,style,{mood='natural',lightIssue=false}={}){
  const visible=i=>points?.[i]&&(points[i].visibility??1)>.75&&points[i].x>.03&&points[i].x<.97&&points[i].y>.03&&points[i].y<.97;
  const result=(id,reason)=>({id,reason});
  if(![0,11,12,23,24].every(visible)||lightIssue)return result('relax','Keep the pose simple while visibility improves.');
  const hands=[13,14,15,16].every(visible),feet=[25,26,27,28].every(visible);
  const center=(points[11].x+points[12].x)/2,sideRoom=Math.min(center,1-center),headroom=points[0].y;
  if(style==='seated')return hands&&mood==='calm'?result('chin','A quiet seated pose with one hand near your face.'):result('sit','Keep your hands relaxed in this seated frame.');
  if(hands&&mood==='playful'&&headroom>.17&&sideRoom>.25)return result('wave','There is room beside your face for a small wave.');
  if(hands&&mood==='confident'&&sideRoom>.24)return result('hip','Use the space beside your body for one bent arm.');
  if(hands&&(mood==='calm'||style==='portrait'))return result('hands','Keep your hands together inside the portrait frame.');
  if(feet&&style==='full'&&mood==='natural')return result('step','Both feet are visible for a small step.');
  return result('relax','A relaxed pose leaves attention on you and the background.');
}
export function suggestedPose(points,style,options){return recommendPose(points,style,options).id;}
export function settlePose(previous,candidate,now){
  if(previous?.id===candidate.id)return {...previous,reason:candidate.reason,pending:null};
  if(previous?.pending?.id!==candidate.id)return {...previous,pending:{...candidate,since:now}};
  if(now-previous.pending.since<800)return previous;
  return {...candidate,pending:null};
}

// Only screen-plane limb displacement is inferred; never infer a limb's depth.
export function jointCue(points, pose, metric, aspect) {
  const visible = i => points?.[i] && (points[i].visibility??1)>.65 && points[i].x>0 && points[i].x<1 && points[i].y>0 && points[i].y<1;
  if (!(pose==='wave'?[11,12,23,24]:[11,12,15,16,23,24]).every(visible)) return null;
  const hipY=(points[23].y+points[24].y)/2, shoulderY=(points[11].y+points[12].y)/2;
  const center=(points[23].x+points[24].x)/2, torso=hipY-shoulderY;
  if (torso<.08) return null;
  let candidates=[];
  if (pose==='hands') candidates=[15,16].map(i=>({i,x:center+(points[i].x<center?-.018:.018),y:hipY}));
  if (pose==='relax') candidates=[15,16].map(i=>({i,x:points[i].x,y:hipY+torso*.12}));
  if (pose==='wave') {
    const target=waveTarget(points,aspect);
    if(!target||target.value>=.72)return null;
    candidates=[target];
  }
  if (pose==='hip') {
    const i=Math.hypot(points[15].x-points[23].x,points[15].y-points[23].y)<Math.hypot(points[16].x-points[24].x,points[16].y-points[24].y)?15:16;
    candidates=[{i,x:points[i===15?23:24].x,y:hipY}];
  }
  const c=candidates.map(c=>({...c,dx:c.x-points[c.i].x,dy:c.y-points[c.i].y})).sort((a,b)=>Math.hypot(b.dx*aspect,b.dy)-Math.hypot(a.dx*aspect,a.dy))[0];
  if(!c||Math.hypot(c.dx*aspect,c.dy)<.035)return null;
  const horizontal=Math.abs(c.dx*aspect)>Math.abs(c.dy), direction=horizontal?(c.dx>0?'right':'left'):(c.dy>0?'down':'up');
  const meters=Number.isFinite(metric?.metersPerImageHeight)?Math.abs(horizontal?c.dx*aspect:c.dy)*metric.metersPerImageHeight:null;
  return {from:points[c.i],to:{x:clamp(c.x,.05,.95),y:clamp(c.y,.05,.95)},direction,
    instruction:`Move the highlighted hand ${direction}${meters!==null?' '+formatDistance(meters):''}.`,
    detail:'Follow the highlighted joint. Amounts describe movement across the image, not toward the lens.'};
}

export function sceneryCue(scene) {
  const base={detected:false,ready:false,score:null,kind:'scene',actor:'FRAME THE SCENERY',arrow:'◇',metrics:[],adjustments:null};
  if(!scene)return {...base,instruction:'Looking at your scene…',detail:'Point at a person or a view. Guidance appears here automatically.'};
  if(scene.lightIssue)return {...base,kind:'light',arrow:'☀',instruction:scene.lighting,detail:'Adjust the light, then check the composition.'};
  if(scene.horizon&&Math.abs(scene.horizon.angle)>1.5)return {...base,instruction:scene.level,detail:'Follow the line. A visible edge may be a wall rather than the horizon.',arrow:'↻'};
  if(scene.horizon)return {...base,instruction:'Place the horizon near a grid line.',detail:'Keep more sky or more foreground, depending on your subject.',arrow:'↕'};
  return {...base,instruction:'Keep your subject near a grid intersection.',detail:'The background and light are being checked. Point at a person for pose guidance.'};
}

