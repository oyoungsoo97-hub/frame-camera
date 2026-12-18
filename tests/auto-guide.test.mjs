import test from 'node:test';
import assert from 'node:assert/strict';
import {planFrame,automaticPose,closePortrait,guideCue,sight,visiblePoseCue} from '../dist/auto-guide.js';
import {analyzePose,projectLandmarks} from '../dist/coach.js';
import {settleCue} from '../dist/quality-engine.js';
import {uprightFixture} from './browser/metric-fixture.mjs';

function standing(){
  const p=uprightFixture();
  for(const a of p)a.x-=.14;
  p[0].y=.18;p[11].y=p[12].y=.28;
  return p;
}
function close(x=.5,y=.36){
  const p=standing();
  for(const a of p)a.visibility=0;
  for(const [i,xx,yy] of [[0,x,y],[11,x-.14,y+.2],[12,x+.14,y+.2]])p[i]={x:xx,y:yy,visibility:1};
  return p;
}
test('first reading picks the less cluttered third or center, and tilt does not change framing style',()=>{
  const p=standing(),scene={meaningful:true,targetX:1/3};
  const a=planFrame(null,p,scene,0);
  assert.equal(a.targetX,1/3);assert.equal(a.style,'full');
  assert.equal(planFrame(null,p,{},0).targetX,.5);
  for(const pt of p)pt.y-=.04;
  assert.equal(planFrame(null,p,scene,0).style,'full');
  assert.equal(planFrame(null,uprightFixture(),scene,0).style,'travel');
});
test('composition survives jitter, locks during pan, and releases on sustained tracking loss',()=>{
  const p=standing(),scene={meaningful:true,targetX:2/3};
  let a=planFrame(null,p,scene,0);
  a=planFrame(a,p,{...scene,targetX:1/3},300);assert.equal(a.targetX,2/3);
  p[27].visibility=.2;
  for(const t of [450,750,970]){a=planFrame(a,p,scene,t);assert.equal(a.crop,'standing');}
  a=planFrame(a,p,scene,1160);assert.equal(a.crop,'waist');assert.equal(a.style,'portrait');
  assert.equal(planFrame(a,null,scene,1400).pending,null);
  assert.equal(planFrame(a,null,scene,2020),null);
});
test('close portrait needs face and both shoulders, no invented pose, measurements or auto release',()=>{
  const p=close(),r=closePortrait(p);
  assert.equal(planFrame(null,p,{meaningful:true,targetX:.333},10).targetX,.5);
  assert.equal(r.kind,'portrait');assert.equal(r.metric,null);assert.equal(r.adjustments,null);
  assert.equal(guideCue(r,{auto:true}).ready,false);
  p[11].visibility=.4;assert.equal(closePortrait(p),null);
  assert.equal(closePortrait(close(.5,.12)).kind,'distance');
  assert.equal(closePortrait(standing()),null);assert.equal(closePortrait(null),null);
});
test('manual alignment is withdrawn on the very next frame',()=>{
  const before=settleCue(null,closePortrait(close()),0);
  assert.equal(settleCue(before,guideCue(closePortrait(close(.68))),40).current.kind,'pan');
});
test('rear pan, subject movement and mirrored selfie have distinct coordinates',()=>{
  const p=close(.69),subject=closePortrait(p);
  assert.equal(guideCue(subject,{movePerson:true}).arrow,'←');
  assert.equal(guideCue(subject,{calibrated:true}).kind,'position');
  assert.equal(guideCue({...subject,metric:{side:.2}}).kind,'position');
  const pan=guideCue(subject);
  assert.equal(pan.arrow,'→');assert.equal(pan.kind,'pan');assert.equal(sight(pan).tx,.5);
  assert.equal(sight(subject),null);
  const mirror=projectLandmarks(p,480,640,390,520,true);
  const front=guideCue(closePortrait(mirror),{mirror:true});
  assert.equal(front.arrow,'→');assert.ok(sight(front).x<.5);
  assert.equal(guideCue(closePortrait(close(.3))).arrow,'←');
});
test('vertical sight points to the destination and clears on match',()=>{
  const a=guideCue(closePortrait(close(.5,.49))),mark=sight(a);
  assert.equal(a.arrow,'↓');assert.ok(mark.ty<mark.y);
  assert.equal(sight(closePortrait(close())),null);
});
test('natural stance preserves an already relaxed pose and respects an explicit mood',()=>{
  const p=standing();
  assert.equal(automaticPose(p,'full',{mood:'natural'}).id,'relax');
  assert.equal(automaticPose(p,'full',{mood:'confident'}).id,'hip');
  const r=analyzePose(p,'full','relax',.5);
  assert.equal(r.ready,true);assert.equal(guideCue(r).instruction,'Looks good. Tap the shutter.');
});
test('unseen arms keep the manual shutter useful without confirming a pose',()=>{
  const p=standing();p[15].visibility=0;
  const r=visiblePoseCue(analyzePose(p,'full','relax',.5),p,'relax');
  assert.equal(r.ready,false);assert.equal(r.kind,'framed');assert.equal(r.score,null);
  assert.ok(!r.metrics.some(m=>m.label==='Pose'));assert.equal(r.joint,null);
});
test('best shot requires fresh open eyes, sharpness and low motion for auto hold',()=>{
  const r=analyzePose(standing(),'full','relax',.5),quality={at:1100,eyeAt:1100,eyes:'open',motion:1,sharpness:40};
  const check=q=>guideCue(r,{auto:true,bestShot:true,now:1800,quality:q});
  assert.equal(check(quality).ready,true);
  for(const patch of [{eyeAt:600},{eyes:'closed'},{eyes:'unknown'},{motion:8},{sharpness:14}]){
    const cue=check({...quality,...patch});assert.equal(cue.kind,'steady');assert.equal(cue.ready,false);
  }
  assert.equal(check(null).ready,false);
});
test('a natural pocket pose passes without relaxing a chosen pose or an arm across the face',()=>{
  const p=standing();p[16].x=p[24].x+.02;p[16].y=.47;
  const check=natural=>analyzePose(p,'full','relax',.5,{natural}).kind;
  assert.equal(automaticPose(p,'full',{mood:'natural'}).id,'relax');
  assert.equal(check(false),'pose');assert.equal(check(true),'ready');
  p[16].y=.22;assert.equal(check(true),'pose');
  p[16].y=.47;p[16].x=.9;assert.equal(check(true),'pose');
});
