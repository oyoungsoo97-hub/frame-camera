// Geometry in visible viewfinder coordinates. This module has no physical scale.
// It is used only for automatic composition before the user calibrates the camera.
import {clamp} from './coach.js?v=25';

const known=(p,i)=>Number.isFinite(p?.[i]?.x)&&Number.isFinite(p[i].y)&&(p[i].visibility??1)>.65;
const inside=(p,i)=>known(p,i)&&p[i].x>.015&&p[i].x<.985&&p[i].y>.015&&p[i].y<.985;
const mid=(p,a,b,k)=>(p[a][k]+p[b][k])/2;

// An off-screen shoulder is common in a close shot. Require a coherent face,
// not a single guessed nose, before showing a manual portrait hint.
export function faceAnchor(p){
  if(![0,2,5].every(i=>inside(p,i)&&(p[i].visibility??1)>.75))return null;
  const x=mid(p,2,5,'x'),y=mid(p,2,5,'y'),width=Math.abs(p[2].x-p[5].x);
  if(width<.012||width>.55||Math.abs(p[2].y-p[5].y)>.6*width||
      Math.abs(p[0].x-x)>width*1.45||p[0].y<y-.015||p[0].y-y>Math.max(.05,width*1.2))return null;
  const ears=inside(p,7)&&inside(p,8);
  const span=ears?Math.abs(p[7].x-p[8].x):0;
  // Approximate head orientation, never eye gaze. Leave space ahead of a profile.
  const shift=span>Math.max(.018,width*.6)?(p[0].x-mid(p,7,8,'x'))/span:0;
  const side=Math.abs(shift)>.34?Math.sign(shift):0;
  return {x,y,width,span,side};
}
export function faceOnly(p){
  const face=faceAnchor(p);
  return !!face&&face.width>.065&&face.span>.115&&face.span>face.width*.65&&
    [11,12].some(i=>known(p,i)&&p[i].y>p[0].y+.055);
}

// If the desired shift would crop an extremity, project it onto the safe interval.
// A subject wider than the whole interval needs more distance instead.
function fitShift(a,b,desired,padding){
  const lo=padding-a,hi=1-padding-b;
  return lo<=hi?clamp(desired,lo,hi):.5-(a+b)/2;
}
export function portraitWindow(p,aspect){
  const face=faceAnchor(p);
  if(!face)return null;
  // The midpoint between the eyes shifts towards the nose in a tight
  // profile. Blend it towards the ear line to retain the back of the head.
  const tight=face.side&&face.width*aspect>.075;
  const anchor=tight?(face.x+mid(p,7,8,'x'))/2:face.x,span=Math.max(face.width*1.2,face.span*.64);
  const profile=!!tight||!!face.side&&(!inside(p,11)||!inside(p,12));
  const clearance=profile&&known(p,11)&&known(p,12)?Math.min(.33,(mid(p,11,12,'y')-p[0].y)*.95):0;
  const headSize=clamp(Math.max(face.width*aspect*1.65,face.span*aspect*.83,clearance),.105,.37);
  const top=face.y-headSize;
  const target=profile ? .5 : .5-face.side*.075;
  // A very narrow profile can hide the far arm. Leave jacket/sleeve space
  // outside the shoulder instead of pushing the face to an extreme third.
  const sides=[anchor-span,anchor+span];
  if(face.side&&inside(p,7)&&inside(p,8)){
    const skull=mid(p,7,8,'x'),radius=face.span*.87;
    sides.push(skull-radius,skull+radius);
  }
  if(face.side&&!tight&&inside(p,11)&&inside(p,12)){
    const room=clamp((mid(p,11,12,'y')-p[0].y)*.8/aspect,.08,.28);
    sides.push(Math.min(p[11].x,p[12].x)-room,Math.max(p[11].x,p[12].x)+room);
  }
  const dx=fitShift(Math.min(...sides),Math.max(...sides),target-anchor,.055);
  const dy=clamp(headSize+.11,.305,.425)-face.y;
  return {anchor,dx,dy,top,profile,oversize:span>.49||headSize>.36||
    (face.width*aspect>.14&&face.span*aspect>.25)};
}

export function framingWindow(p,plan,aspect){
  if(!plan||![0,11,12,23,24].every(i=>inside(p,i))||!(aspect>0))return null;
  const shoulder=mid(p,11,12,'y'),hip=mid(p,23,24,'y'),torso=hip-shoulder;
  if(torso<.075||shoulder<p[0].y+.015)return null;
  const face=faceAnchor(p),eye=face?.y??p[0].y;
  const head=Math.min(p[0].y-.87*(shoulder-p[0].y),eye-Math.max(.038,(face?.width||0)*aspect*1.4));
  // A near knee can obscure the far knee. Use the latter only to
  // reserve space, not to authorize a pose or a shutter release.
  const bent=[25,26].every(i=>Number.isFinite(p[i]?.y)&&p[i].visibility>.38&&
      p[i].y>hip-.90*torso&&p[i].y<hip+.4*torso)&&
    [25,26].some(i=>inside(p,i)&&Math.abs(p[i].x-p[i-2].x)*aspect>.22*torso);
  const full=plan.crop==='standing';
  const raised=[15,16].some(i=>inside(p,i)&&p[i].y<p[0].y-.035);
  const spread=[15,16].every(i=>inside(p,i)&&p[i].y<shoulder+.34*torso)&&
    Math.abs(p[15].x-p[16].x)>Math.max(.5,Math.abs(p[11].x-p[12].x)*1.8);
  const protectedPose=bent||raised||spread;
  const arms=[13,14,15,16,17,18,19,20].filter(i=>known(p,i)&&p[i].y>.01&&p[i].y<.99&&p[i].x>-.12&&p[i].x<1.12);
  const legs=full||bent?[25,26,27,28,29,30,31,32].filter(i=>known(p,i)&&p[i].y<1.16&&p[i].y>hip-.4*torso):[];
  const edges=[0,11,12,23,24,...arms,...legs].map(i=>p[i].x);
  // With both bent knees pointing to the same side, the outside shoe
  // is often occluded. Allow a foot beyond the knee even when the ankle drops.
  if(bent&&Math.abs(p[25].x-p[26].x)*aspect<.6*torso){
    const reach=clamp(.65*torso/aspect,.08,.23);
    for(const dir of [-1,1]){
      if([25,26].every(i=>(p[i].x-p[i-2].x)*dir*aspect>.22*torso))
        edges.push(...[25,26].map(i=>p[i].x+dir*reach));
    }
  }
  const left=Math.min(...edges),right=Math.max(...edges);
  // Respect incomplete arm observations without inventing their positions.
  const hidden=[13,14,15,16].some(i=>!inside(p,i));
  const sleeve=hidden&&!full&&!bent?clamp(.55*torso/aspect,.07,.26):0;
  const outerLeft=Math.min(left,Math.min(p[11].x,p[12].x)-sleeve);
  const outerRight=Math.max(right,Math.max(p[11].x,p[12].x)+sleeve);
  const top=Math.min(head,...arms.map(i=>p[i].y));
  const bottom=Math.max(hip,...legs.map(i=>p[i].y),...arms.map(i=>p[i].y));
  const height=bottom-top,width=right-left;
  const bodyX=(p[11].x+p[12].x+p[23].x+p[24].x)/4;
  const faceX=face?.x??p[0].x;
  const center=full&&!bent?bodyX:faceX;
  let target=plan.targetX;
  // In a seated gesture the face may turn independently of the arms.
  // Frame the gesture consistently through small changes of head angle.
  if(bent&&raised)target=.5;
  else if(face?.side)target=.5-face.side*.09;
  else if(hidden&&!full&&!bent)target=.5;
  // Constrain the face as well as the torso. A profile must not look into the edge.
  const preference=clamp(target-center,.30-faceX,.70-faceX);
  const dx=fitShift(outerLeft,outerRight,preference,.072);
  const midY=full&&plan.style==='travel'&&!protectedPose ? .54 : .50;
  const preferredY=protectedPose||full?midY-(top+bottom)/2:clamp(eye-head+.125,.26,.355)-eye;
  const keepSeated=bent&&top>.085&&bottom<.926&&eye>.17&&eye<.44;
  // A few pixels of shoe motion used to change a spread-arm pose from
  // "framed" to a full vertical correction. Ease in as head/foot room runs
  // out, without treating a clipped extremity as safely composed.
  const pressure=spread&&eye>.15&&eye<.36?
    clamp(Math.max((.11-top)/.05,(bottom-.90)/.045)):1;
  const dy=keepSeated||!pressure?0:pressure*fitShift(top,bottom,preferredY,.07);
  const tooBig=height>.907||width>.925;
  const nearEdge=Math.min(left,1-right,top,1-bottom)<.052;
  // Accept different head-to-hip spans in a medium shot. Do not zoom until
  // the direction is safe and the next step leaves space for hands and shoes.
  const small=full?height<.58:height<.415;
  const closer=small&&(full||!hidden)&&!protectedPose&&!nearEdge&&width<.77&&Math.abs(dx)<.045&&Math.abs(dy)<.05;
  return {center,head:top,extent:bottom,targetX:center+dx,dy,protectedPose,
    // A tall subject that fits horizontally can be centered even where
    // the photographer has no room to move farther back.
    panFirst:tooBig&&width<.85&&Math.abs(dx)>.10,
    scale:tooBig?'back':closer?'closer':null,
    targetHeight:tooBig?Math.min(.8,height*.81/Math.max(.01,width)):closer?(full ? .69 : .52):height};
}

// Bridge a single dropped frame in a pan with text only. Never reuse
// coordinates, a distance, a pose match or permission to fire the shutter.
export function bridgeDirection(raw,previous,age,crop){
  if(raw.kind!=='scene'||!(age>=0&&age<850))return raw;
  if(age<260&&!previous?.ready&&!previous?.metric&&['pan','vertical'].includes(previous?.kind)){
    const {kind,arrow,instruction,detail}=previous;
    return {...raw,kind,arrow,instruction,detail,ready:false,detected:false};
  }
  // An intermittent close-up is not evidence the user wants landscape advice.
  // Wait for a fresh observation without keeping a target on screen.
  if(crop==='close')return {...raw,kind:'find',arrow:'◎',instruction:'Keep the face visible',
    detail:'Frame the face with a little room above the head.',ready:false,detected:false};
  return raw;
}
