import test from 'node:test';
import assert from 'node:assert/strict';
import {photoFile,archive} from '../dist/prints.js';
import * as db from '../dist/gallery-storage.js';
test('ungraded framed PNG and exact PNG import have separate ZIP entries',async()=>{
 const p={created:1,blob:new Blob(['framed'],{type:'image/png'}),originalBlob:new Blob(['source'],{type:'image/png'})};
 for(const filmId of [undefined,'original']){
  const pair=[photoFile({...p,filmId}),photoFile(p,true)];
  assert.notEqual(pair[0].name,pair[1].name);
  assert.match(pair[0].name,/-framed.png$/);
  const bytes=Buffer.from(await (await archive(pair)).arrayBuffer());
  let offset=0;
  for(const file of pair){
   const length=bytes.readUInt16LE(offset+26),start=offset+30+length;
   assert.equal(bytes.toString('utf8',offset+30,start),file.name);
   assert.deepEqual(bytes.subarray(start,start+file.size),Buffer.from(await file.arrayBuffer()));
   offset=start+file.size;
  }
  await assert.rejects(archive([pair[0],pair[0]]),/duplicate/i);
 }
});
test('gallery rows never keep image payloads or WebKit buffers',()=>{
 const row=db.catalogEntry({id:'m',created:120,blob:new Blob(),originalBlob:new Blob(),binaryPhoto:{},favorite:true,storyId:'s',thumb:'x'});
 assert.deepEqual(row,{id:'m',created:120,favorite:true,storyId:'s'});
});
test('new capture persists even if hidden during encoding, stops before next shot',async()=>{
 const {captureFrames}=await import('../dist/capture-session.js');
 let active=true;const log=[];
 const {frames,interrupted}=await captureFrames({count:3,active:()=>active,freeze:async i=>{active=false;return {id:i};},checkpoint:async p=>{log.push(p.id);},pause:()=>assert.fail()});
 assert.equal(interrupted,true);assert.equal(frames.length,1);assert.deepEqual(log,[0]);
});
test('commit each capture before pauses and retain prior frames after encoding failure',async()=>{
 const {captureFrames}=await import('../dist/capture-session.js');
 const log=[];
 const {frames,error}=await captureFrames({count:3,active:()=>true,freeze:async i=>{if(i===2)throw Error('PNG');log.push('frame');return {id:i};},checkpoint:async p=>{await Promise.resolve();log.push(p.id);},pause:async()=>log.push('pause')});
 assert.equal(error.message,'PNG');assert.equal(frames.length,2);assert.deepEqual(log,['frame',0,'pause','frame',1,'pause']);
});
import {advanceHold,captureFrames} from '../dist/capture-session.js';
import {compatibleStill,takeStill} from '../dist/still.js';
import {smoothMetric,formatDepth} from '../dist/metric-guide.js';
import {waveTarget,analyzePose} from '../dist/coach.js';
import {jointCue} from '../dist/live-coach.js';
import {uprightFixture} from './browser/metric-fixture.mjs';
test('storage exhaustion stops the burst after preserving one exportable item',async()=>{
 const result=await captureFrames({active:()=>true,count:3,freeze:async i=>({id:i}),checkpoint:async p=>{p.persisted=false;},pause:()=>assert.fail()});
 assert.equal(result.frames.length,1);assert.equal(result.frames[0].persisted,false);
});
test('shutter requires fresh, uninterrupted alignment and explicit short hold selection',()=>{
 for(const duration of [800,2000,0]){
  let s;const target=duration===800?800:2000;
  for(let i=0;i<target;i+=100){
   s=advanceHold(s,i,true,duration);assert.equal(s.fire,false);
  }
  assert.equal(advanceHold(s,target,true,duration).fire,true);
  assert.equal(advanceHold(s,target+600,true,duration).progress,0);
  assert.equal(advanceHold(advanceHold(s,target,false,duration),target+100,true,duration).progress,0);
 }
});
test('only larger stills in matching orientation and aspect pass the memory budget',()=>{
 assert.ok(compatibleStill(3024,4032,1080,1440));
 for(const [w,h] of [[1080,1440],[4032,3024],[2160,3840],[6048,8064]])assert.equal(compatibleStill(w,h,1080,1440),false);
});
test('unsupported, ended or failing still capture falls back without a new camera request',async()=>{
 assert.equal(takeStill({readyState:'ended'},class{constructor(){assert.fail();}}),null);
 assert.equal(takeStill({readyState:'live'},null),null);
 assert.equal(await takeStill({readyState:'live'},class{async takePhoto(){throw Error('unavailable');}}),null);
});
test('a high wrist far from the face and an outstretched elbow do not count as a wave',()=>{
 const p=uprightFixture();p[8]={x:.68,y:.25,visibility:1};p[16]={x:.93,y:.27,visibility:1};
 assert.equal(analyzePose(p,'travel','wave').ready,false);
 const cue=jointCue(p,'wave',null,.75);
 assert.equal(cue.direction,'left');assert.equal(cue.to.x,waveTarget(p).x);
 p[16]={x:.72,y:.28,visibility:1};p[14]={x:.71,y:.315,visibility:1};
 assert.equal(analyzePose(p,'travel','wave').ready,false);
 p[14]={x:.81,y:.39,visibility:1};assert.equal(analyzePose(p,'travel','wave').ready,true);
 for(const a of p)a.x=1-a.x;
 assert.equal(analyzePose(p,'travel','wave',.36).ready,true);
 p[16].visibility=.1;assert.equal(analyzePose(p,'travel','wave',.36).ready,false);
});
test('metric median removes a spike and clears immediately on reversal, loss, re-calibration and missing depth',()=>{
 const cal={},base={kind:'position',adjustments:{lateral:{direction:'left'},depth:{direction:'back'}}};
 let s;
 for(const [i,n] of [.21,.22,.85].entries())s=smoothMetric(s,{lateral:n,depth:.17},base,cal,'full',i*100);
 assert.equal(s.value.lateral,.22);assert.equal(formatDepth(s.value.depth),'≈20 cm');
 assert.equal(smoothMetric(s,null,base,cal,'full',220),null);
 assert.equal(smoothMetric(s,{lateral:.42,depth:null},base,cal,'full',230).value.depth,null);
 assert.equal(smoothMetric(s,{lateral:.42},base,{},'full',230).samples.length,1);
 base.adjustments.lateral.direction='right';
 assert.equal(smoothMetric(s,{lateral:.42},base,cal,'full',230).value.lateral,.42);
});
test('catalog write exception aborts image transaction instead of reporting a partial save',async()=>{
 let aborted=false;
 const tx={abort(){aborted=true;},objectStore:name=>({put(){if(name==='catalog')throw new DOMException('Full','QuotaExceededError');}})};
 await assert.rejects(db.writePhoto({transaction:()=>tx},{id:'a',blob:new Blob()}),{name:'QuotaExceededError'});
 assert.equal(aborted,true);
});
