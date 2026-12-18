// Re-run measured keypoints only. No generation, camera access, or video output.
import {readFile} from 'node:fs/promises';
import {analyzePose,smoothLandmarks} from '../../dist/coach.js';
import {createCalibration,estimateMetricGuide,metricPresentation,smoothMetric} from '../../dist/metric-guide.js';
import {jointCue} from '../../dist/live-coach.js';
import {advanceHold} from '../../dist/capture-session.js';
import {settleCue} from '../../dist/quality-engine.js';
const source=process.argv[2];
if(!source)throw Error('Provide a local measurement log');
const {logs,pose,heightCm}=JSON.parse(await readFile(source,'utf8'));
const context={mode:'camera',epoch:1,width:640,height:854,facing:'environment',deviceId:'FRAME inset',zoom:1,softwareZoom:1};
let prev,calibration,memory,cues;
const holds={800:{},2000:{}};
let longestReadyMs=0,from;
const transitions=[],ready=[];
for(const {i,raw} of logs){
  const points=smoothLandmarks(prev,raw?.map(([x,y,visibility])=>({x,y,visibility})));
  prev=points;
  if(!calibration&&points)calibration=createCalibration({heightCm,distanceM:'3.0',raw:points,visible:points,context});
  const base=analyzePose(points,'full',pose);
  const m=estimateMetricGuide(base,points,calibration,context,'full',.75);
  const time=100+i*45;
  memory=smoothMetric(memory,m,base,calibration,'full',time);
  const result=metricPresentation(base,memory?.value??null,!!calibration);
  if(result.kind==='pose')result.instruction=jointCue(points,pose,result.metric,.75)?.instruction??result.instruction;
  if(base.ready){ready.push(i);from??=time;longestReadyMs=Math.max(longestReadyMs,time-from);}
  else from=undefined;
  for(const [duration,track] of Object.entries(holds)){
    track.last=advanceHold(track.last,time,base.ready,+duration);
    if(track.last.fire)track.firstEligibleFrame??=i;
  }
  cues=settleCue(cues,result,time);
  const {kind,instruction}=cues.current;
  if(instruction!==transitions.at(-1)?.instruction)transitions.push({i,kind,instruction});
}
console.log(JSON.stringify({reference:source.split('/').pop(),samples:logs.length,heightCm,assumedDistanceM:3,
  sampleIntervalMs:45,landmarksOnly:true,physicalDevice:false,readyStart:ready[0]??null,readyEnd:ready.at(-1)??null,
  longestReadyMs,poseOnlyFirstEligibleFrame:Object.fromEntries(Object.entries(holds).map(([k,v])=>[k,v.firstEligibleFrame??null])),
  transitions},null,2));
