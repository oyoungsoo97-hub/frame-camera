import {faceOnly,portraitWindow} from './framing.js?v=34';
import {poseWithRoom} from './view-plan.js?v=34';
// The camera guide consumes visible viewfinder coordinates, after mirror and zoom.
import {clamp,relaxedPocket} from './coach.js?v=34';
import {personVisible,recommendPose} from './live-coach.js?v=34';
import {canAutoShoot} from './photo-analysis.js?v=34';

const seen=(p,i)=>Number.isFinite(p?.[i]?.x)&&Number.isFinite(p[i].y)&&
  (p[i].visibility??1)>.65&&p[i].x>.015&&p[i].x<.985&&p[i].y>.015&&p[i].y<.985;
const visible=(p,ids)=>ids.every(i=>seen(p,i));

// Prefer a usable composition to asking a portrait subject to show their feet.
// Lock on the first observation. A missing ankle must not switch modes mid-step.
export function planFrame(last,p,scene,now){
  if(!personVisible(p)&&!faceOnly(p)){
    if(last&&now-last.seenAt<850)return {...last,pending:null};
    return null;
  }
  const body=personVisible(p)&&visible(p,[23,24]),feet=body&&visible(p,[27,28]);
  const crop=!body?'close':feet?'standing':'waist';
  const keep=last&&now-last.seenAt<850;
  if(keep){
    if(last.crop===crop)return {...last,seenAt:now,pending:null};
    const pending=last.pending?.crop===crop?last.pending:{crop,since:now};
    if(now-pending.since<650)return {...last,seenAt:now,pending};
  }
  // A tilt changes the position of the shoes, but not the subject's scale.
  const head=p[0].y-.8*Math.abs((p[11].y+p[12].y)/2-p[0].y);
  const height=feet?Math.max(p[27].y,p[28].y)-head:0;
  const style=feet?(height>.73?'full':'travel'):'portrait';
  const targetX=crop==='close'||!scene?.meaningful||!Number.isFinite(scene.targetX)
    ? .5 : clamp(scene.targetX,1/3,2/3);
  return {style,crop,targetX,seenAt:now,pending:null};
}

// A relaxed stance that already works should not prompt a new pose just
// because ankles became visible. Explicit moods and poses keep their own rules.
export function automaticPose(p,style,options){
  if(options.mood==='natural'&&!options.lightIssue&&style!=='seated'&&visible(p,[11,12,13,14,15,16,23,24])){
    const shoulder=(p[11].y+p[12].y)/2,hip=(p[23].y+p[24].y)/2;
    if(relaxedPocket(p,options.aspect)||(hip-shoulder>.08&&Math.min(p[15].y,p[16].y)>shoulder+.75*(hip-shoulder)))
      return {id:'relax',reason:'A relaxed pose leaves attention on you and the background.'};
  }
  return poseWithRoom(recommendPose(p,style,options),p,options.aspect);
}

// In the default camera, unobservable hands must neither block a well-framed
// manual photo nor count as a pose match for hands-free capture.
export function visiblePoseCue(cue,p,pose,protectedPose=false){
  if(protectedPose&&['pose','ready'].includes(cue?.kind))
    return {...cue,ready:false,kind:'framed',score:null,arrow:'✓',joint:null,
      instruction:'Framing looks good. Tap the shutter.',detail:'Keep this pose. Check the edges before you shoot.',
      metrics:cue.metrics.filter(m=>m.label!=='Pose')};
  if(!['pose','ready'].includes(cue?.kind)||pose==='step'||visible(p,[13,14,15,16]))return cue;
  return {...cue,ready:false,kind:'framed',score:null,arrow:'✓',joint:null,
    instruction:'Framing looks good. Tap the shutter.',detail:'Show both arms for pose guidance or take this photo now.',
    metrics:cue.metrics.filter(m=>m.label!=='Pose')};
}

// Portrait framing needs only face and shoulder observations. No inferred hips,
// centimeter estimates or automatic releases on an incomplete body observation.
export function closePortrait(p,aspect=.75){
  const body=personVisible(p)&&visible(p,[23,24]);
  if(body)return null;
  const hasShoulders=visible(p,[0,11,12]);
  if(!hasShoulders&&!faceOnly(p))return null;
  const frame=portraitWindow(p,aspect);
  if(frame){
    const cue={detected:true,portraitOnly:true,ready:false,metrics:[],adjustments:null,
      center:frame.anchor,bodyCenter:clamp(p[0].y+.24,.42,.67),metric:null,offsets:{x:frame.dx,y:frame.dy},
      detail:'Frame the face with a little room above the head.'};
    const {dx,dy}=frame;
    if(frame.oversize)return {...cue,kind:'distance',arrow:'−',instruction:'Move the camera back slowly.'};
    if(Math.abs(dx)>.066&&(frame.top>=.04||frame.profile||dy<=.02))return {...cue,kind:'position',arrow:dx>0?'→':'←',
      instruction:dx>0?'Move the person right.':'Move the person left.',guideOffset:{x:dx,y:0}};
    if(Math.abs(dy)>.049||frame.top<.04&&dy>.02)return {...cue,kind:'vertical',arrow:dy>0?'↑':'↓',
      instruction:dy>0?'Tilt up a little.':'Tilt down a little.',guideOffset:{x:0,y:dy}};
    return {...cue,kind:'portrait',arrow:'✓',instruction:'Portrait framed. Tap the shutter.',
      detail:'Face framing only. Check the edges and take this photo manually.'};
  }
  if(!personVisible(p)||!visible(p,[0,11,12])||visible(p,[23,24]))return null;
  const x=p[0].x,y=p[0].y,shoulderY=(p[11].y+p[12].y)/2;
  const span=shoulderY-y,width=Math.abs(p[11].x-p[12].x);
  if(span<.06||width<.1)return null;
  const dx=.5-x,dy=.36-y;
  const cue={detected:true,portraitOnly:true,ready:false,metrics:[],adjustments:null,
    center:x,bodyCenter:shoulderY,metric:null,detail:'Keep the face and both shoulders visible.'};
  if(y-.85*span<.025||width>.88)return {...cue,kind:'distance',arrow:'−',instruction:'Move the camera back slowly.'};
  if(Math.abs(dx)>.055)return {...cue,kind:'position',arrow:dx>0?'→':'←',
    instruction:dx>0?'Move the person right.':'Move the person left.',guideOffset:{x:dx,y:0}};
  if(Math.abs(dy)>.065)return {...cue,kind:'vertical',arrow:dy>0?'↑':'↓',
    instruction:dy>0?'Tilt up a little.':'Tilt down a little.',guideOffset:{x:0,y:dy}};
  return {...cue,kind:'portrait',arrow:'✓',instruction:'Portrait framed. Tap the shutter.',
    detail:'Only face and shoulders are in view. Use the shutter for this portrait.'};
}

export function guideCue(cue,{mirror=false,movePerson=false,calibrated=false,auto=false,bestShot=false,quality=null,now=0}={}){
  if(!cue?.detected||cue.kind==='light')return cue;
  if(cue.ready){
    // A geometrically good shot and a safe automatic release are different states.
    if(auto&&bestShot&&!canAutoShoot(true,quality,now)){
      const fresh=quality&&now-quality.at<1000&&now-(quality.eyeAt??quality.at)<1000;
      const instruction=!fresh||quality.eyes==='unknown'?'Show your eyes or tap the shutter.':
        quality.eyes==='closed'?'Open your eyes.':'Hold the phone steady.';
      return {...cue,kind:'steady',ready:false,arrow:'◎',instruction,detail:'Auto capture waits for clear, open eyes and a steady frame.'};
    }
    return {...cue,instruction:auto?'Hold that pose.':'Looks good. Tap the shutter.',arrow:'✓'};
  }
  const a=cue.adjustments;
  if(cue.kind==='position'&&!movePerson&&!calibrated&&!cue.metric){
    const dx=cue.guideOffset?.x??a?.lateral?.delta;
    if(!Number.isFinite(dx)||!dx)return cue;
    const right=mirror?dx>0:dx<0;
    return {...cue,kind:'pan',actor:'MOVE THE CAMERA',arrow:right?'→':'←',
      instruction:right?'Pan right a little.':'Pan left a little.',
      detail:'Turn the phone until the dot meets the ring. Keep the person still.',guideOffset:{x:dx,y:0}};
  }
  if(cue.kind==='vertical'&&a?.vertical?.available)return {...cue,guideOffset:{x:0,y:a.vertical.delta}};
  return cue;
}

// The live reticle displays a framing error, not the person's body coordinates.
// The desired composition can be off-centre while the ring stays in the middle.
export function sight(cue,fixed=false){
  const shift=cue?.guideOffset;
  if(!shift||!['pan','vertical'].includes(cue.kind)||![cue.center,cue.bodyCenter,shift.x,shift.y].every(Number.isFinite))return null;
  if(fixed){
    const a=cue.adjustments;
    const dx=cue.kind==='pan'?shift.x:cue.offsets?.x??a?.lateral?.delta??0;
    const dy=cue.kind==='vertical'?shift.y:cue.offsets?.y??(a?.vertical?.available?a.vertical.delta:0);
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return null;
    return {x:clamp(.5-dx,.055,.945),y:clamp(.5-dy,.09,.91),tx:.5,ty:.5,fixed:true};
  }
  const x=clamp(cue.center,.055,.945),y=clamp(cue.bodyCenter,.3,.665);
  return {x,y,tx:clamp(x+shift.x,.055,.945),ty:clamp(y+shift.y,.19,.725)};
}

// A close face can fill the image even when a pose model has mistaken
// glasses or a collar for shoulders. This is a framing observation only.
export function shadedFace(points,at,aspect){
  if(!points?.length||!(aspect>0))return null;
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const left=Math.min(...xs),top=Math.min(...ys);
  const w=Math.max(...xs)-left,h=Math.max(...ys)-top;
  if(!(w>.13&&h>.115&&w<1.1&&h<1.1&&w*aspect/h>.38&&w*aspect/h<1.35))return null;
  const x=left+w/2,y=top+h/2;
  if(!(x>.04&&x<.96&&y>.04&&y<.96))return null;
  return {x,y,h,w,at};
}
export function shadedPortrait(face,now,lighting){
  if(!face||now<face.at||now-face.at>370)return null;
  // For a large head, pan to the nearest comfortable framing, not the
  // exact nose position. Leave less freedom when an edge is at risk.
  const nearest=(error,space)=>Math.sign(error)*Math.max(0,Math.abs(error)-space);
  const dx=nearest(.5-face.x,clamp(Math.min(face.w*.09,.42-face.w/2),0,.046));
  const dy=nearest(clamp(.17+face.h*.5,.34,.49)-face.y,clamp(Math.min(face.h*.06,.40-face.h/2),0,.032));
  return {detected:true,portraitOnly:true,kind:'light',ready:false,metrics:[],adjustments:null,
    metric:null,arrow:'☀',center:face.x,bodyCenter:face.y,offsets:{x:dx,y:dy},
    instruction:lighting,detail:'Adjust the light, then check the composition.'};
}

// Fast movement of the whole subject needs less temporal smoothing than
// a shaking wrist or a single bad landmark. No extrapolation across gaps.
export function bodyResponse(before,next){
  if(![0,11,12].every(i=>(before?.[i]?.visibility??0)>.65&&(next?.[i]?.visibility??0)>.65))return .45;
  const steps=[0,11,12].map(i=>[next[i].x-before[i].x,next[i].y-before[i].y]);
  const [x,y]=steps[0],d=Math.hypot(x,y);
  if(!(d>.032&&d<.33)||steps.some(([u,v])=>!(Math.hypot(u-x,v-y)<d*.68)))return .45;
  return Math.min(.9,.45+4.5*(d-.032));
}

// Keep the framing cue through a change to lighting, pose or distance
// advice. A centred reticle alone must never authorize the shutter.
export function portraitSight(cue,previous){
  if(!cue?.detected)return null;
  const dx=cue.offsets?.x??cue.adjustments?.lateral?.delta;
  const dy=cue.offsets?.y??cue.adjustments?.vertical?.delta;
  if(!Number.isFinite(dx)||!Number.isFinite(dy))return null;
  const near=previous?.centered ? .059 : .041;
  const error=Math.hypot(dx,dy),centered=error<=near;
  // The target can cross the finder faster than the marker can animate.
  // Bound the trip back to the ring while preserving the measured direction
  // and a visible gap for every correction outside the original tolerance.
  const gain=centered?0:(.041+.078*(1-Math.exp(-5*(error-.041))))/error;
  const x=.5-dx*gain,y=.5-dy*gain;
  if(!centered&&previous?.fixed&&!previous.centered&&Math.hypot(previous.x-x,previous.y-y)<.014)return previous;
  return {x,y,
    tx:.5,ty:.5,fixed:true,centered};
}
