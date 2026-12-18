// All measurements refer to the visible, cropped viewfinder, never the raw camera frame.
export const styles = {
  travel: { name: 'Travel', x: 0.64, height: 0.69, top: 0.19, bottom: 0.90, full: true, description: 'A little you. A little scenery.' },
  full: { name: 'Full body', x: 0.5, height: 0.79, top: 0.10, bottom: 0.90, full: true, description: 'A balanced frame, from head to toe.' },
  portrait: { name: 'Portrait', x: 0.5, height: 0.75, top: 0.12, bottom: 0.94, full: false, description: 'Let your expression take the spotlight.' },
  seated: { name: 'Seated', x: 0.5, height: 0.64, top: 0.16, bottom: 0.80, full: false, extent:'knees', description: 'Frame your face, hands and bent knees.' },
};
export const poses = [
  { id: 'relax', name: 'Relaxed', sub: 'Drop your shoulders. Let your arms relax.', tip: 'Let both arms hang loosely by your sides.', icon: 'relax' },
  { id: 'hip', name: 'Hand on hip', sub: 'Create a little space with one arm.', tip: 'Rest one hand on your hip, with your elbow pointing out.', icon: 'hip' },
  { id: 'step', name: 'One step', sub: 'A small step makes it feel effortless.', tip: 'Place one foot slightly forward, keeping your weight on your back foot.', icon: 'step' },
  { id: 'wave', name: 'Wave', sub: 'A little wave. A little personality.', tip: 'Raise one hand beside your face for a gentle wave.', icon: 'wave' },
  { id: 'hands', name: 'Hands together', sub: 'Bring your hands together loosely at your waist.', tip: 'Bring both hands together in front of your waist.', icon:'hands', gaze:'Look just past the camera.' },
  { id: 'sit', name: 'Easy seat', sub: 'Sit on a stable seat and keep your back comfortably upright.', tip: 'Bend your knees and rest your hands near your thighs.', icon:'sit', seated:true, gaze:'Look toward the camera; relax your jaw.' },
  { id: 'chin', name: 'Thoughtful', sub: 'Sit comfortably, with one hand lightly near your chin.', tip: 'Bring one hand near your chin while keeping your knees bent.', icon:'chin', seated:true, gaze:'Look slightly past the camera.' },
];
export const posePacks=[
  {id:'travel',name:'Travel',style:'travel',poses:['relax','step','wave']},
  {id:'cafe',name:'Café',style:'portrait',poses:['hands','hip','chin']},
  {id:'full',name:'Full body',style:'full',poses:['relax','hip','step','hands']},
  {id:'seated',name:'Seated',style:'seated',poses:['sit','chin']},
];
export const clamp = (v, min=0, max=1) => Math.min(max, Math.max(min, v));
export function cropRect(sw, sh, vw, vh, zoom=1) {
  const scale = Math.max(vw/sw, vh/sh);
  const factor=Number.isFinite(zoom)&&zoom>=1?zoom:1;
  return { x: (sw-vw/scale/factor)/2, y: (sh-vh/scale/factor)/2, width: vw/scale/factor, height: vh/scale/factor };
}
export function projectLandmarks(points, sw, sh, vw, vh, mirror=false, zoom=1) {
  const r = cropRect(sw,sh,vw,vh,zoom);
  return points.map(p => ({...p, x: mirror ? 1-(p.x*sw-r.x)/r.width : (p.x*sw-r.x)/r.width, y:(p.y*sh-r.y)/r.height}));
}
const reliable = p => !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && (p.visibility ?? 1) > .55;
const inside = p => reliable(p) && p.x > .015 && p.x < .985 && p.y > .015 && p.y < .985;
// Smooth only reliable coordinates. A missing person/joint is never held on screen.
export function smoothLandmarks(previous, current, alpha=.45) {
  if (!current) return null;
  return current.map((p,i)=>reliable(p)&&reliable(previous?.[i])
    ? {...p,x:previous[i].x+(p.x-previous[i].x)*alpha,y:previous[i].y+(p.y-previous[i].y)*alpha}
    : {...p});
}
const percent = value => Math.max(1,Math.round(Math.abs(value)*100));
const approximatePercent = value => Math.max(5,Math.round(Math.abs(value)*100/5)*5);
// Wrist and ear must be on the same anatomical side (including mirrored selfies).
// Compare screen distances in units of torso height, not normalized x/y alone.
export function waveTarget(p,aspect=.75){
  const valid=i=>inside(p?.[i])&&(p[i].visibility??1)>.65;
  if(![0,11,12,23,24].every(valid)||!(aspect>0))return null;
  const torso=(p[23].y+p[24].y-p[11].y-p[12].y)/2;
  if(torso<.08)return null;
  const targets=[];
  for(const [i,e,s,a] of [[15,13,11,7],[16,14,12,8]]){
    if(!valid(i)||!valid(e))continue;
    const wrist=p[i],elbow=p[e],shoulder=p[s],side=Math.sign(shoulder.x-p[0].x);
    const ear=valid(a)&&p[a].y<shoulder.y&&Math.abs(p[a].y-p[0].y)<.28*torso&&
      (p[a].x-p[0].x)*side>0?p[a]:null;
    const x=ear?ear.x+side*.12*torso/aspect:shoulder.x;
    const y=(ear?.y??p[0].y)+(ear ? .12 : 0)*torso;
    const gap=Math.hypot((wrist.x-x)*aspect,wrist.y-y)/torso;
    const ux=(shoulder.x-elbow.x)*aspect,uy=shoulder.y-elbow.y;
    const vx=(wrist.x-elbow.x)*aspect,vy=wrist.y-elbow.y;
    const cosine=(ux*vx+uy*vy)/(Math.hypot(ux,uy)*Math.hypot(vx,vy));
    const bent=cosine>-.94&&cosine<.999&&elbow.y>wrist.y+.05*torso;
    const beside=(wrist.x-p[0].x)*side*aspect>.055*torso&&wrist.y<shoulder.y-.12*torso;
    const value=Math.min(bent&&beside?1:.6,clamp(1-gap*1.65));
    targets.push({i,x,y,gap,value,bent,beside});
  }
  return targets.sort((a,b)=>b.value-a.value||a.gap-b.gap)[0]??null;
}
// In natural mode a relaxed hand can rest near a pocket while the other
// arm hangs down. Score using the measured torso, never a pixel threshold.
export function relaxedPocket(p,aspect=.75){
  if(![11,12,13,14,15,16,23,24].every(i=>inside(p?.[i])&&(p[i].visibility??1)>.65))return false;
  const shoulder=(p[11].y+p[12].y)/2,hip=(p[23].y+p[24].y)/2,torso=hip-shoulder;
  if(torso<=.08)return false;
  return [[15,23,16],[16,24,15]].some(([w,h,other])=>
    p[other].y>=shoulder+.85*torso&&Math.abs(p[w].x-p[h].x)*aspect<=.28*torso&&
    p[w].y>=hip-.43*torso&&p[w].y<=hip+.2*torso);
}
function poseFit(p, id, full, aspect, natural) {
  if(id==='wave'){
    const target=waveTarget(p,aspect);
    const good=!!target&&target.value>=.72;
    return {good,value:target?Math.round(target.value*100):null,text:!target?'Keep your arms and torso in view.':
      !target.bent&&target.gap<.17?'Bend your elbow slightly.':'Hold one hand beside your ear.'};
  }
  const ids = id==='step' ? [23,24,27,28] : [11,12,13,14,15,16,23,24];
  if (!ids.every(i=>reliable(p[i]))) return {value:null,good:false,text:'Keep your arms and torso in view.'};
  if (id==='step' && (!full || !inside(p[27]) || !inside(p[28]))) return {value:null,good:false,text:'Choose a full-body frame that includes your feet.'};
  const shoulderY=(p[11].y+p[12].y)/2, hipY=(p[23].y+p[24].y)/2;
  const torso=Math.max(.08,Math.abs(hipY-shoulderY));
  let value;
  if (id==='relax') value=clamp((Math.min(p[15].y,p[16].y)-shoulderY)/torso);
  if (id==='relax'&&natural&&relaxedPocket(p,aspect))value=Math.max(value,.8);
  if (id==='hip') {
    const scores=[[15,13,23],[16,14,24]].map(([w,e,h])=> {
      const near=1-clamp(Math.hypot(p[w].x-p[h].x,p[w].y-p[h].y)/(torso*.7));
      const bend=clamp(Math.abs(p[e].x-p[w].x)/(torso*.2));
      return near*.65+bend*.35;
    }); value=Math.max(...scores);
  }
  if (id==='step') value=clamp(Math.hypot(p[27].x-p[28].x,p[27].y-p[28].y)/(torso*.55));
  if (id==='hands') value=clamp(1-Math.hypot(p[15].x-p[16].x,p[15].y-p[16].y)/(torso*.65))*clamp(1-Math.abs((p[15].y+p[16].y)/2-hipY)/torso);
  if (id==='sit'||id==='chin') {
    if(![25,26].every(i=>inside(p[i])))return {value:null,good:false,text:'Keep both knees visible to check the seated pose.'};
    const seated=clamp(1-Math.abs((p[25].y+p[26].y)/2-hipY)/(torso*.9));
    const hand=id==='chin'?clamp(1-Math.min(...[15,16].map(i=>Math.hypot(p[i].x-p[0].x,p[i].y-p[0].y)))/(torso*.7)):clamp(1-Math.abs((p[15].y+p[16].y)/2-(hipY+(p[25].y+p[26].y)/2)/2)/torso);
    value=Math.min(seated,hand);
  }
  return {value:Math.round(value*100),good:value>=.72,text:value>=.72?'Looks good. Hold that pose.':poses.find(v=>v.id===id).tip};
}
export function analyzePose(p, styleId='travel', poseId='relax',targetX=null,{poseCoaching=true,frameAspect=.75,natural=false,framing=null}={}) {
  const s={...styles[styleId]};if(Number.isFinite(targetX))s.x=clamp(targetX,.25,.75);
  if (!p || ![0,11,12,23,24].every(i=>inside(p[i]))) return {detected:false,ready:false,score:null,instruction:'Step into the frame.',detail:'Keep one person visible from face to hips to begin.',kind:'find',metrics:[],adjustments:null};
  if(framing){s.x=framing.targetX;s.height=framing.targetHeight;}
  const center=framing?.center??(p[11].x+p[12].x+p[23].x+p[24].x)/4;
  const shoulderY=(p[11].y+p[12].y)/2;
  const head=framing?.head??p[0].y-Math.abs(shoulderY-p[0].y)*.8;
  const foot=Math.max(...[27,28,29,30,31,32].filter(i=>reliable(p[i])).map(i=>p[i].y),0);
  const hip=(p[23].y+p[24].y)/2;
  const feetVisible=[27,28].every(i=>inside(p[i]));
  const kneesVisible=[25,26].every(i=>inside(p[i]));
  const extent=framing?.extent??(s.extent==='knees'?Math.max(p[25]?.y??hip,p[26]?.y??hip):s.full?foot:hip);
  const height=extent-head;
  const position=clamp(1-Math.abs(center-s.x)/.30);
  const spacing=s.full && !feetVisible ? .20 : clamp(1-Math.abs(height-s.height)/.4 - (head<.04?.4:0) - (extent>.98?.4:0));
  const fit=poseCoaching?poseFit(p,poseId,s.full,frameAspect,natural):{good:true,value:null};
  const score=Math.round((poseCoaching?position*.4+spacing*.35+(fit.value??0)/100*.25:position*.55+spacing*.45)*100);
  const metrics=[{label:'Position',value:Math.round(position*100),good:position>.78},{label:'Framing',value:Math.round(spacing*100),good:spacing>.72}];
  if(poseCoaching)metrics.push({label:'Pose',value:fit.value,good:fit.good});
  const dx=s.x-center, dy=framing?.dy??s.top+s.height/2-(head+extent)/2;
  const shoulderWidth=Math.abs(p[11].x-p[12].x);
  const widths=shoulderWidth>.045?Math.round(Math.abs(dx)/shoulderWidth*4)/4:null;
  const lateral={direction:dx>0?'right':'left',delta:dx,percent:percent(dx),shoulderWidths:widths,aligned:Math.abs(dx)<=(framing ? .041 : .03)};
  // Image scale is inverse to distance only when focal length, pose and viewing angle stay fixed.
  // This is a relative estimate, never a measured distance in cm/metres.
  const scaleReliable=height>.15&&(!!framing||head>.015&&extent<.985)&&(!s.full||feetVisible)&&(s.extent!=='knees'||kneesVisible);
  const distanceChange=scaleReliable?height/s.height-1:null;
  const depth={direction:height>s.height?'back':'closer',change:distanceChange,percent:distanceChange===null?null:approximatePercent(distanceChange),aligned:scaleReliable&&(framing?!framing.scale:Math.abs(distanceChange)<=.08),currentHeight:Math.round(height*100),targetHeight:Math.round(s.height*100)};
  const vertical={direction:dy>0?'up':'down',imageDirection:dy>0?'down':'up',delta:dy,percent:percent(dy),aligned:Math.abs(dy)<=(framing ? .046 : .035),available:scaleReliable};
  let kind='ready', instruction='That is your shot.', detail='Position, size and pose are aligned. Hold still and tap the shutter.',actor='READY TO SHOOT',arrow='✓';
  if(!poseCoaching)detail='Position and framing are aligned. Hold still and tap the shutter.';
  if (!scaleReliable) {
    kind='distance';actor='CHECK THE FRAME';arrow='◎';
    const cropped=head<.015||extent>=.985||(s.full&&[27,28].some(i=>reliable(p[i])&&!inside(p[i])));
    instruction=cropped?'Move the camera back slowly.':s.full?'Keep both feet visible.':s.extent==='knees'?'Keep both knees visible.':'Keep your face and hips in view.';
    detail=cropped?`The body is cropped. Show the ${s.full?'head and feet':'head and hips'} before an amount can be estimated.`:s.full?'A foot is hidden or unclear. Uncover it and hold still to measure the framing.':'Move closer until your face and torso are clear enough to measure.';
    depth.direction=cropped?'back':'unknown';depth.aligned=false;
  } else if (!depth.aligned&&!(framing?.panFirst&&!lateral.aligned)) {
    kind='distance';actor='MOVE THE CAMERA';arrow=depth.direction==='back'?'−':'+';
    instruction=`Move camera ${depth.direction} ≈${depth.percent}%.`;
    detail=`Of the current camera-to-person distance. Body height: ${depth.currentHeight}% → ${depth.targetHeight}% of the image. Keep zoom and pose fixed.`;
  } else if (!lateral.aligned) {
    kind='position';actor='MOVE THE PERSON · SCREEN DIRECTION';arrow=dx>0?'→':'←';
    const amount=widths!==null&&widths>=.25&&widths<=5?`≈${widths} shoulder ${widths===1?'width':'widths'}`:`${lateral.percent}% of image width`;
    instruction=`Move ${lateral.direction} ${amount}.`;
    detail=`Shift the person ${lateral.percent}% of the image width ${lateral.direction}, as seen on this screen. Keep the camera still.`;
  } else if (!vertical.aligned) {
    kind='vertical';actor='TILT THE CAMERA';arrow=dy>0?'↑':'↓';
    instruction=`Tilt camera ${vertical.direction} slightly.`;
    detail=`Move the person ${vertical.imageDirection} by ${vertical.percent}% of the image height. Follow the vertical arrow; keep your distance.`;
  } else if (!fit.good) {
    kind='pose';actor='ADJUST THE POSE';arrow='✧';instruction=fit.text;detail=poses.find(v=>v.id===poseId).sub;
  }
  return {detected:true,ready:kind==='ready',score,instruction,detail,kind,actor,arrow,metrics,center,head,foot,height,extent,bodyCenter:(head+extent)/2,adjustments:{lateral,depth,vertical}};
}
