import test from 'node:test';
import assert from 'node:assert/strict';
import {qualityStats,chooseBest,eyeState,canAutoShoot} from '../dist/photo-analysis.js';
import {compareBurst,readEyes,burstPicks,pickNote} from '../dist/shot-choice.js';
import {planRetake,poseWithRoom} from '../dist/view-plan.js';
import {messages} from '../dist/translations.js';

function stripes(offset,softness=0,noise=0){
  const n=96,data=new Uint8ClampedArray(n*n*4);
  const gray=x=>Math.sin((x+offset)*.2)>0?160:90;
  let seed=187;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    seed=(1664525*seed+1013904223)>>>0;
    const value=(1-2*softness)*gray(x)+softness*(gray(x-1)+gray(x+1))+10*Math.sin(y*.3)+noise*(seed/4294967296-.5);
    data.set([value,value,value,255],(y*n+x)*4);
  }
  return {data,width:n,height:n};
}
function burst(images){
  let previous=null;
  return images.map(image=>{
    const {gray,...quality}=qualityStats(image,previous);previous=gray;
    return {quality:{...quality,eyes:'unknown'}};
  });
}
test('moving an in-focus subject cannot let the softer first shot win',()=>{
  const frames=burst([stripes(0,.25),stripes(4),stripes(8)]);
  assert.notEqual(chooseBest(frames),0);
  assert.notEqual(chooseBest(frames.reverse()),2);
});
const face=(blink,smile=0)=>({categories:[['eyeBlinkLeft',blink],['eyeBlinkRight',blink],['mouthSmileLeft',smile],['mouthSmileRight',smile]].map(([categoryName,score])=>({categoryName,score}))});
function observations(...signals){
  return {faceLandmarks:signals.map((_,i)=>[{x:.1+i*.25,y:.2},{x:.3+i*.25,y:.45}]),faceBlendshapes:signals};
}
test('squinting during a smile stays uncertain and cannot start auto capture',()=>{
  const eyes=eyeState(observations(face(.6,.95)));
  assert.equal(eyes,'unknown');
  assert.equal(canAutoShoot(true,{at:0,eyes,motion:0,sharpness:100},100),false);
  assert.equal(eyeState(observations(face(.92,.95))),'closed');
});
test('all observed faces count regardless of detector order',()=>{
  for(const signs of [[face(.1),face(.93)],[face(.93),face(.1)]]){
    assert.equal(eyeState(observations(...signs)),'closed');
  }
});
test('a full group beats a missing or blinking member at equal focus',()=>{
  const frames=[[.1,.9],[.1],[.1,.1]].map(signals=>({
    quality:{...readEyes(observations(...signals.map(v=>face(v)))),detail:54}
  }));
  assert.deepEqual(compareBurst(frames),{winner:2,reason:'group'});
  assert.deepEqual(compareBurst(frames.reverse()),{winner:0,reason:'group'});
});
test('when a face is comparable across the burst, background texture cannot win',()=>{
  const q=(faceDetail,detail)=>({quality:{faces:1,open:1,closed:0,eyes:'open',faceDetail,detail}});
  assert.deepEqual(compareBurst([q(32,85),q(70,36)]),{winner:1,reason:'face'});
  assert.deepEqual(compareBurst([q(null,85),q(70,36)]),{winner:0,reason:'focus'});
});
test('ranking accounts for exposure and framing only on comparable inputs',()=>{
  const q=(clipping,score)=>({quality:{clipping,detail:45,framing:{score}}});
  assert.deepEqual(compareBurst([q(75,.9),q(2,.9)]),{winner:1,reason:'exposure'});
  assert.deepEqual(compareBurst([q(6,.4),q(9,.9)]),{winner:1,reason:'composition'});
  assert.equal(compareBurst([q(0,null),q(0,.9)]).reason,'similar');
  assert.equal(compareBurst([q(0,.9)]).reason,null);
  assert.equal(compareBurst([]).winner,-1);
});
test('a manual choice replaces one suggestion only, even after sorting the gallery',()=>{
  const rows=[{id:1,burstId:'a',bestPick:true},{id:2,burstId:'b',bestPick:true},
    {id:3,burstId:'a',pickedAt:12},{id:4,favorite:true}];
  assert.equal(burstPicks(rows).size,2);
  assert.equal(burstPicks(rows.reverse()).get('a').id,3);
  assert.equal(burstPicks(rows.slice(2)).get('a').id,1);
  assert.equal(burstPicks(rows).get('b').id,2);
});
function body(){
  const p=[];
  p[0]={x:.5,y:.23};
  for(const s of [0,1]){
    const x=s ? .65 : .35;
    p[11+s]={x,y:.34};p[23+s]={x,y:.64};p[27+s]={x,y:.86};
  }
  return p;
}
test('a narrow frame reserves room for a raised hand, elbow and step',()=>{
  const p=body(),wave={id:'wave'};
  assert.equal(poseWithRoom(wave,p,.75),wave);
  assert.equal(poseWithRoom({id:'hip'},p,.5).id,'hands');
  for(const i of [27,28])p[i].y=.94;
  assert.equal(poseWithRoom({id:'step'},p,.75).id,'relax');
  p[0].y=.12;
  assert.equal(poseWithRoom(wave,p,.75).id,'hands');
  assert.equal(poseWithRoom(wave,null,.75),wave);
});
test('retake checks both sides and does not invent an off-screen lower body',()=>{
  const p=body(),before=JSON.stringify(p);
  assert.equal(planRetake(p,'standing'),null);
  assert.equal(JSON.stringify(p),before);
  p[15]={x:.01,y:.4,z:-.26};
  assert.match(planRetake(p,'standing'),/Pan left/);
  p[16]={x:.99,y:.42,z:.13};
  assert.match(planRetake(p,'standing'),/Step back/);
  p[15].visibility=.2;
  assert.match(planRetake(p,'standing'),/Pan right/);
  p[16].visibility=.2;p[27].y=.98;
  assert.match(planRetake(p,'standing'),/down/);
  assert.equal(planRetake(p,'waist'),null);
  assert.equal(planRetake(p,'close'),null);
  assert.equal(planRetake(null,'standing'),null);
});
test('every suggestion has a German and Korean explanation',()=>{
  for(const key of ['group','eyes','face','focus','exposure','composition','similar']){
    const msg=messages[pickNote(key)];
    assert.ok(msg.ko&&msg.de,key);
  }
});
