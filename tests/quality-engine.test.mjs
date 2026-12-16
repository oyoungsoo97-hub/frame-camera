import test from 'node:test';import assert from 'node:assert/strict';
import {settleCue,metricConfidence,createPresentationWriter} from '../dist/quality-engine.js';import {recommendPose,settlePose} from '../dist/live-coach.js';import {SessionDiagnostics} from '../dist/diagnostics.js';
const cue=(direction='left')=>({detected:true,kind:'position',actor:'PERSON',arrow:direction==='left'?'←':'→',instruction:`Move the person ${direction}.`,ready:false});
test('brief contradictory frames do not flip the cue but a sustained change does',()=>{let m=settleCue(null,cue(),0);m=settleCue(m,cue('right'),100);assert.equal(m.current.arrow,'←');m=settleCue(m,cue(),200);m=settleCue(m,cue('right'),300);m=settleCue(m,cue('right'),650);assert.equal(m.current.arrow,'→');});
test('loss of detection replaces the cue immediately and never holds a false metric',()=>{const m=settleCue(null,cue(),0),lost={detected:false,kind:'find',instruction:'Find a person',metric:null};assert.equal(settleCue(m,lost,10).current,lost);});
test('presentation does not mutate live capture readiness',()=>{const r=cue(),m=settleCue(null,r,0),ready={...r,kind:'ready',ready:true};settleCue(m,ready,10);assert.equal(r.ready,false);assert.equal(ready.ready,true);});
test('render caching avoids writing unchanged source strings after translation',()=>{const w=createPresentationWriter(),node={textContent:''};assert.equal(w.text(node,'Camera'),true);node.textContent='카메라';assert.equal(w.text(node,'Camera'),false);assert.equal(node.textContent,'카메라');assert.equal(w.text(node,'Person'),true);});
function body(){const p=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));for(const [i,[x,y]] of Object.entries({0:[.5,.22],11:[.42,.34],12:[.58,.34],13:[.4,.45],14:[.6,.45],15:[.4,.55],16:[.6,.55],23:[.45,.6],24:[.55,.6],25:[.45,.7],26:[.55,.7],27:[.45,.88],28:[.55,.88]}))p[i]={x,y,visibility:1};return p;}
test('moods use visible hand/leg evidence and free space',()=>{const p=body();assert.equal(recommendPose(p,'full').id,'step');assert.equal(recommendPose(p,'travel',{mood:'playful'}).id,'wave');assert.equal(recommendPose(p,'travel',{mood:'confident'}).id,'hip');assert.equal(recommendPose(p,'seated',{mood:'calm'}).id,'chin');p[15].visibility=.1;assert.equal(recommendPose(p,'portrait',{mood:'playful'}).id,'relax');});
test('wave needs headroom and poor light uses a simple attainable pose',()=>{const p=body();p[0].y=.1;assert.notEqual(recommendPose(p,'travel',{mood:'playful'}).id,'wave');assert.equal(recommendPose(body(),'full',{mood:'confident',lightIssue:true}).id,'relax');});
test('pose recommendation waits for a stable candidate instead of switching on one frame',()=>{let p=settlePose(null,{id:'wave',reason:'room'},0);assert.equal(p.id,undefined);p=settlePose(p,{id:'wave',reason:'room'},800);assert.equal(p.id,'wave');p=settlePose(p,{id:'hip',reason:'room'},900);assert.equal(p.id,'wave');});
test('metric confidence suppresses low-confidence and strongly turned shoulders',()=>{const p=body(),c={shoulderToTorso:.16/.26};assert.equal(metricConfidence(p,c,'full'),true);p[27].visibility=.6;assert.equal(metricConfidence(p,c,'full'),false);p[27].visibility=1;p[11].x=.47;p[12].x=.53;assert.equal(metricConfidence(p,c,'portrait'),false);});
test('diagnostics bound retained samples and distinguish permission time from preview delay',()=>{let time=0;const d=new SessionDiagnostics(()=>time);time=500;d.permissionGranted();time=650;d.previewReady();time=800;d.record({inferenceMs:15,renderMs:2,detected:true,cue:'left'});for(let i=0;i<2000;i++)d.record({inferenceMs:20,renderMs:3,detected:true,cue:'left'});const x=d.snapshot();assert.equal(x.permissionToPreviewMs,150);assert.equal(x.previewToFirstPoseMs,150);assert.equal(x.cueChanges,0);assert.equal(d.buckets[0].inference.length,600);assert.equal(x.thermal,null);assert.equal('landmarks'in x,false);});

test('lost metric confidence removes stale numeric instructions immediately',()=>{const current={...cue(),metric:{lateral:.5},instruction:'Move left ≈50 cm.'},next={...cue(),metric:null};assert.equal(settleCue(settleCue(null,current,0),next,10).current,next);});
test('unknown and non-finite joints cannot qualify as a confident measurement',()=>{for(const key of ['visibility','x','y']){const p=body();p[11][key]=undefined;assert.equal(metricConfidence(p,{shoulderToTorso:.16/.26},'full'),false);}});

test('first body detection immediately replaces a previous scenery hint',()=>{
 const scene={detected:false,kind:'scene',instruction:'Find a view'};
 const person=cue();
 const first=settleCue(settleCue(null,scene,0),person,1);
 assert.equal(first.current,person);
 assert.equal(settleCue(first,cue('right'),20).current,person);
});
