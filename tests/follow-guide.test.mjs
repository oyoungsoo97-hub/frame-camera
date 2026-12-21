import test from 'node:test';
import assert from 'node:assert/strict';
import {portraitSight,sight} from '../dist/auto-guide.js';
import {groupSubject,planScene,propConflict} from '../dist/scene-plan.js';
import {updateTable} from '../dist/arrangement.js';
import {lockScene,steadySight,resumeSight,visiblePlan} from '../dist/guide-lock.js';
import {scoreFollow} from '../scripts/qa/virtual-framing/score-follow.mjs';

const box=(categoryName,x,y,width,height,score=.7)=>({categories:[{categoryName,score}],
  boundingBox:{originX:x,originY:y,width,height},sw:100,sh:100});
const view=(point,look='auto')=>({point,look,scene:{brightness:110},shortEdge:540,current:1});

test('both portrait axes express the error from the chosen composition about a fixed centre',()=>{
  const pan={kind:'pan',center:.62,bodyCenter:.64,guideOffset:{x:-.21,y:0},offsets:{x:-.21,y:.09}};
  const aim=sight(pan,true);
  assert.deepEqual([aim.tx,aim.ty],[.5,.5]);
  assert.ok(aim.x>.70&&aim.y<.42);
  let last;
  // A 28% diagonal correction takes at least 0.83 s at the visual speed cap.
  for(let i=0;i<78;i++){
    const tilt=sight({...pan,kind:'vertical',guideOffset:{x:0,y:-.09},offsets:{x:.01,y:-.09}},true);
    last=steadySight(last,i<9?aim:tilt,16*i);
    assert.deepEqual([last.tx,last.ty],[.5,.5]);
  }
  assert.ok(Math.hypot(last.x-.49,last.y-.59)<.01);
});
test('portrait placement survives small motion but has no shutter or stale-detection authority',()=>{
  const point=x=>({detected:true,kind:'distance',offsets:{x,y:.008}});
  const start=portraitSight(point(.038));
  assert.ok(start.centered&&!start.ready);
  assert.ok(portraitSight(point(.048),start).centered);
  assert.equal(portraitSight(point(.10),start).centered,false);
  assert.equal(portraitSight({...point(0),detected:false},start),null);
  assert.equal(portraitSight({detected:true},start),null);
  assert.equal(portraitSight(point(NaN),start),null);
});
test('walkers keep a lower-third composition even when the middle person drops out',()=>{
  const a=box('person',14,63,12,30),b=box('person',70,60,14,32);
  const group=groupSubject([a,b,box('person',40,75,7,10)]);
  const initial=planScene(view(group));
  assert.ok(initial.cy>.59&&initial.cy<.69);
  assert.equal(group.y,groupSubject([b,a]).y);
  const moved=groupSubject([box('person',14,48,12,30),box('person',70,45,14,32)]);
  const next=planScene({...view(moved),lock:initial});
  assert.equal(next.groupY,initial.groupY);
  assert.ok(Math.abs(next.dy)<.02);
  assert.equal(next.factor,1);
});
test('a large device or pet underneath a proposed face needs corroboration',()=>{
  const low=[{x:.22,y:.57}];
  for(const name of ['remote','cell phone','dog','cat','train']){
    const item=box(name,1,1,96,98);
    assert.ok(propConflict([item],low));
    assert.equal(propConflict([item,box('person',10,40,28,54,.85)],low),false);
    assert.equal(propConflict([item],[{x:.5,y:.24}]),false);
  }
  assert.ok(propConflict([box('person',2,27,90,72,.63)],low));
  assert.ok(propConflict([box('person',0,39,63,61,.70)],low));
  assert.equal(propConflict([box('person',0,39,63,61,.88)],low),false);
  assert.equal(propConflict([],low),false);
});
test('a weak utensil spanning most of the view does not suppress a separate dish',()=>{
  const result=updateTable(null,null,200,[box('knife',1,3,95,67,.31),
    box('cake',33,1,65,34,.35),box('bowl',1,56,41,38,.68)]);
  assert.deepEqual(result.items.map(o=>o.label).sort(),['bowl','cake']);
});
test('centred clipped items never unlock zoom, even if they stay still',()=>{
  const set={type:'Table setting',x:.49,y:.508,w:.94,h:.83,arranged:true,
    noZoom:true,region:true,clipped:true,uncertain:true,members:[]};
  let state;
  for(const now of [0,140,320,535,710,920,1100]){
    state=lockScene(state,view(set),null,now);
    assert.equal(state.plan.aligned,false);
    assert.equal(state.plan.factor,1);
  }
  assert.ok(state.plan.centered);
  assert.deepEqual(state.plan.dot,{x:.5,y:.5});
  assert.equal(lockScene(state,view({...set,x:.75}),null,1225).plan.centered,false);
  assert.equal(lockScene(state,view(null),null,1225).plan,null);
});
test('oscillating background gives a hold cue but cannot confirm from averaged positions',()=>{
  let state;
  for(let n=0;n<8;n++){
    const point={x:n%2?.39:.61,y:.5,type:'Scenery',w:.86,h:.86,region:true};
    state=lockScene(state,view(point),{w:70,h:90,tone:new Uint8Array(6300)},n*130);
    assert.equal(state.plan.aligned,false);
  }
  assert.ok(state.plan.shaking);
});
test('a scene check waits for the rendered dot and cannot interrupt a short table occlusion',()=>{
  const raw={scenic:true,aligned:true,holding:false};
  const assess=(x,table,plan=raw)=>visiblePlan(plan,{x,y:.5,at:970},393,524,1000,table);
  const early=assess(.42);
  assert.ok(early.holding&&!early.aligned);
  assert.deepEqual(early.dot,{x:.5,y:.5});
  assert.ok(!assess(.5,390).aligned);
  assert.ok(assess(.52,100).aligned);
  assert.ok(!assess(.50,100,{...raw,aligned:false}).aligned);
  assert.ok(raw.aligned);
});
test('a brief check between opposite corrections does not bank hidden time as a jump',()=>{
  const p={x:.5,y:.53,tx:.5,ty:.5,at:0};
  const aim={x:.5,y:.39,tx:.5,ty:.5,fixed:true,scenic:true,backdrop:true};
  let reading=p;
  for(let t=300;t<=400;t+=16)reading=resumeSight(reading,aim,t);
  assert.ok(p.y-reading.y<.025&&p.y>reading.y);
  for(let t=412;t<1300;t+=16)reading=resumeSight(reading,aim,t);
  assert.ok(Math.abs(reading.y-aim.y)<.003);
  assert.equal(reading.ty,.5);
});
test('closed-loop scoring rejects absent markers, wrong modes, taps, frozen video and brief flybys',()=>{
  const readings=Array.from({length:50},(_,i)=>({t:i*100,pan:[i/500,0],signature:i,text:'Guide',shown:true,
    ring:[.5,.5],dot:[i>10?.501:.64,.5],subject:'Scenery',phase:'aim'}));
  const score=(r,over={})=>scoreFollow({readings:r,detail:r,calls:1,taps:0,type:'landscape',follow:true,...over});
  assert.ok(score(readings).reach);
  const stationary=score(readings.map(r=>({...r,pan:[0,0]})));
  assert.ok(stationary.steadyMs>=1000&&!stationary.reach);
  assert.equal(score(readings.map(r=>({...r,pan:r.pan.map(v=>-v)}))).reach,false);
  assert.equal(score(readings.map((r,i)=>i<40?{...r,dot:[.65,.5]}:r)).reach,false);
  assert.equal(score(readings.map(r=>({...r,shown:false}))).best,0);
  assert.equal(score(readings.map(r=>({...r,dot:null}))).best,0);
  assert.equal(score(readings,{type:'person'}).best,0);
  assert.equal(score(readings.map((r,i)=>i%8?r:{...r,dot:null})).reach,false);
  assert.throws(()=>score(readings,{taps:1}));
  assert.throws(()=>score(readings.map(r=>({...r,signature:1}))));
});
