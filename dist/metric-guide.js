import {analyzePose,styles} from './coach.js?v=24';
import {metricConfidence} from './quality-engine.js?v=24';

// A user-supplied scale, not a depth sensor. Units follow a pinhole approximation
// with an upright subject, unchanged camera intrinsics and a near-level phone.
export function parseMeasurement(value){
  const text=String(value??'').trim();
  return /^\d+(?:[.,]\d+)?$/.test(text)?Number(text.replace(',','.')):NaN;
}
export function formatDistance(meters){
  if(!Number.isFinite(meters)||meters<0)return '—';
  if(meters===0)return '0 cm';
  const rounded=Math.max(.05,Math.round(meters*20)/20);
  return rounded<1?`≈${Math.round(rounded*100)} cm`:`≈${(Math.round(meters*10)/10).toFixed(1)} m`;
}
export const formatDepth=meters=>formatDistance(Math.max(.1,Math.round(meters*10)/10));
export function createCalibration({heightCm,distanceM,raw,visible,context,allowHeightOnly=false}){
  const h=parseMeasurement(heightCm),d=allowHeightOnly&&!String(distanceM??'').trim()?null:parseMeasurement(distanceM);
  if(!Number.isFinite(h)||h<50||h>250)throw Error('Enter the person’s height between 50 and 250 cm.');
  if(d!==null&&(!Number.isFinite(d)||d<.5||d>20))throw Error('Enter the current camera-to-person distance between 0.5 and 20 m.');
  const full=analyzePose(raw,'full'),framed=analyzePose(visible,'full'),portrait=analyzePose(raw,'portrait');
  if(!full.adjustments||full.adjustments.depth.change===null||!framed.adjustments||framed.adjustments.depth.change===null)
    throw Error('Show the entire person, including the head and both feet, then try again.');
  if(!Number.isFinite(context.width)||!Number.isFinite(context.height)||context.width<=0||context.height<=0)
    throw Error('Wait for the camera image to load, then try again.');
  const shoulderX=(raw[11].x+raw[12].x)/2,hipX=(raw[23].x+raw[24].x)/2;
  const shoulderY=(raw[11].y+raw[12].y)/2,hipY=(raw[23].y+raw[24].y)/2;
  if(hipY<=shoulderY||Math.abs(shoulderX-hipX)*context.width/context.height>(hipY-shoulderY)*.35)
    throw Error('Stand upright and hold the phone level before calibrating.');
  const shoulderToTorso=Math.abs(raw[11].x-raw[12].x)/(hipY-shoulderY);
  const calibration={heightMeters:h/100,distanceMeters:d,fullSpan:full.height,portraitSpan:portrait.height,shoulderToTorso,context:{...context}};
  if(!metricConfidence(raw,calibration,'full'))throw Error('Keep your face, shoulders, hips and feet clear before setting cm.');
  return calibration;
}
export function sameCamera(calibration,context){
  return !!calibration&&['mode','epoch','width','height','facing','deviceId','zoom','softwareZoom'].every(key=>calibration.context[key]===context[key]);
}
export function estimateMetricGuide(result,raw,calibration,context,styleId,frameAspect){
  if(styleId==='seated')return null;
  if(!metricConfidence(raw,calibration,styleId))return null;
  if(!sameCamera(calibration,context)||!result?.adjustments||result.adjustments.depth.change===null||!Number.isFinite(frameAspect)||frameAspect<=0)return null;
  const source=analyzePose(raw,styleId);
  if(!source.adjustments||source.adjustments.depth.change===null)return null;
  const sx=(raw[11].x+raw[12].x)/2,hx=(raw[23].x+raw[24].x)/2;
  const sy=(raw[11].y+raw[12].y)/2,hy=(raw[23].y+raw[24].y)/2;
  if(hy<=sy||Math.abs(sx-hx)*context.width/context.height>(hy-sy)*.35)return null;
  const whole=analyzePose(raw,'full'),torso=analyzePose(raw,'portrait');
  if(whole.adjustments?.depth.change!==null&&whole.height>0&&
    Math.abs((torso.height/whole.height)/(calibration.portraitSpan/calibration.fullSpan)-1)>.18)return null;
  const full=styles[styleId].full;
  const referenceSpan=full?calibration.fullSpan:calibration.portraitSpan;
  const physicalSpan=calibration.heightMeters*referenceSpan/calibration.fullSpan;
  const currentDistance=calibration.distanceMeters===null?null:calibration.distanceMeters*referenceSpan/source.height;
  const metersPerImageHeight=physicalSpan/result.height;
  return {
    lateral:Math.abs(result.adjustments.lateral.delta)*frameAspect*metersPerImageHeight,
    depth:currentDistance===null?null:Math.abs(currentDistance*result.adjustments.depth.change),
    currentDistance,metersPerImageHeight,
  };
}

// Replace all movement percentages in the camera cue, including speech. Alignment
// scores elsewhere remain percentages and do not pretend to measure distance.
export function metricPresentation(result,measurements,calibrated=false){
  const r={...result,metric:measurements};
  if(!r.adjustments)return r;
  const {lateral:l,depth:d,vertical:v}=r.adjustments;
  if(r.kind==='position'){
    r.instruction=measurements?`Move ${l.direction} ${formatDistance(measurements.lateral)}.`:`Move the person ${l.direction}.`;
    r.detail=measurements?'Estimated sideways movement. Follow the screen arrow and keep the camera still.':calibrated?'Keep the full body visible for a distance estimate.':'Tap Set cm / m and enter height and camera distance for a metric estimate.';
  }else if(r.kind==='distance'&&d.change!==null){
    r.instruction=Number.isFinite(measurements?.depth)?`Move camera ${d.direction} ${formatDepth(measurements.depth)}.`:`Move the camera ${d.direction}.`;
    r.detail=Number.isFinite(measurements?.depth)?'Estimated movement from your calibration. Keep the person still, the phone level and zoom unchanged.':measurements?'Add the current camera distance in cm / m for forward and backward estimates.':calibrated?'The body must be clearly visible to estimate the remaining distance.':'Tap Set cm / m and enter height and camera distance for a metric estimate.';
  }else if(r.kind==='vertical'){
    r.detail=`Tilt until the person moves ${v.imageDirection} to the guide. Keep your distance; this is a rotation, not a step.`;
  }
  return r;
}

// Presentation only. Never reuse samples across subject loss, scale, zoom,
// pose, crop, handoff, direction changes or long gaps between detections.
export function smoothMetric(memory,measurement,base,calibration,key,now){
  if(!measurement||!base.adjustments)return null;
  const {lateral,depth}=base.adjustments;
  const intent=[key,base.kind,lateral.direction,depth.direction].join('|');
  const same=memory?.intent===intent&&memory.calibration===calibration&&now-memory.at<450;
  const samples=[...(same?memory.samples.slice(-2):[]),measurement];
  const median=axis=>{
    const values=samples.map(m=>m[axis]);
    if(values.length<3||!values.every(Number.isFinite))return measurement[axis];
    return values.sort((a,b)=>a-b)[1];
  };
  return {at:now,calibration,intent,samples,value:{...measurement,lateral:median('lateral'),depth:median('depth')}};
}
