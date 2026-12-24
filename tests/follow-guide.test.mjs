import test from 'node:test';
import assert from 'node:assert/strict';
import {portraitSight,sight} from '../dist/auto-guide.js';
import {groupSubject,planScene,propConflict} from '../dist/scene-plan.js';
import {updateTable} from '../dist/arrangement.js';
import {lockScene,steadySight,resumeSight,visiblePlan} from '../dist/guide-lock.js';
import {scoreFollow} from '../scripts/qa/virtual-framing/score-follow.mjs';
import {compareFollow} from '../scripts/qa/virtual-framing/compare-follow.mjs';

test('comparison pairs actual steering by clip and engine and includes regressions',()=>{
  const row=(id,steered,held)=>({id,engine:'webkit',type:'person',depth:false,steered,
    steadyMs:held?1000:500,reach:steered&&held,normalJumps:0,normalReturns:0,jumps:0,returns:0});
  const before=[row(1,true,true),row(2,true,false),row(3,false,true)];
  const after=[row(3,true,true),row(2,true,true),row(1,false,false)];
  const report=compareFollow(before,after);
  assert.equal(report.before.commonMoved,1);
  assert.equal(report.before.commonAfter,0);
  assert.equal(report.after.commonAfter,1);
  assert.equal(report.after.afterMove,2);
  assert.equal(report.gained,1);
  assert.equal(report.lost,1);
  assert.throws(()=>compareFollow([],[]));
  assert.throws(()=>compareFollow(before,after.slice(1)));
  assert.throws(()=>compareFollow(before,[...after,after[0]]));
  assert.throws(()=>compareFollow(before,after.map(r=>({...r,engine:'chromium'}))));
});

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
test('a provisional background cannot flash a check just before the first object arrives',()=>{
  const raw={scenic:true,aligned:true,dot:{x:.5,y:.5}};
  const render=(p,pending)=>visiblePlan(p,null,393,524,620,undefined,pending);
  const held=render(raw,true);
  assert.ok(held.holding&&!held.aligned);
  assert.deepEqual(held.dot,raw.dot);
  assert.equal(render(raw,false).aligned,true);
  assert.equal(render({...raw,scenic:false},true).aligned,true);
  const approaching={...raw,aligned:false,dot:{x:.64,y:.50}};
  assert.deepEqual(render(approaching,true),approaching);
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

test('irregular paint cadence cannot combine steps into an abrupt return to the ring',()=>{
  const aim={x:.5,y:.5,tx:.5,ty:.5,fixed:true,scenic:true};
  const samples=[{...aim,x:.79,y:.28,at:0}];
  for(let t=0;t<1600;){
    for(const delta of [39,35,17,17,31,16,30]){
      t+=delta;
      const current=resumeSight(samples.at(-1),aim,t);
      for(const p of samples.filter(p=>t-p.at<=115))
        assert.ok(Math.hypot(p.x-current.x,p.y-current.y)<.05);
      assert.equal(current.tx,.5);
      assert.equal(current.ty,.5);
      samples.push(current);
    }
  }
  assert.ok(Math.hypot(samples.at(-1).x-.5,samples.at(-1).y-.5)<.004);
});
test('handheld landscape damps the reversing axis, keeps the real offset and releases on a pan',()=>{
  let lock;
  const sample=(x,y,n)=>{
    const point={type:'Scenery',x,y,w:.86,h:.86,region:true};
    lock=lockScene(lock,view(point),{w:70,h:90,tone:new Uint8Array(6300)},n*135);
    return lock.plan;
  };
  for(let n=0;n<12;n++){
    const p=sample(n%2?.42:.58,.59,n);
    if(n>=6){
      assert.ok(Math.abs(p.dot.x-.5)<.01,'alternating errors should cancel');
      assert.ok(p.dot.y>.55,'keep a persistent vertical error');
      assert.ok(!p.aligned&&!p.shaking,'do not ask the user to hold while directing a tilt');
    }
  }
  for(let n=12;n<16;n++)sample(.63,.49,n);
  assert.ok(lock.plan.dot.x>.6);
  assert.equal(lock.plan.aligned,false);
});
test('a walking bounce around a composition does not certify a photo or chase each footstep',()=>{
  let lock;
  for(let n=0;n<14;n++){
    const point={type:'Scenery',x:[.46,.60,.48,.41][n%4],y:[.57,.47,.42,.51][n%4],w:.86,h:.86,region:true};
    lock=lockScene(lock,view(point),{w:70,h:90,tone:new Uint8Array(6300)},n*145);
    assert.equal(lock.plan.aligned,false);
    if(n>=5)assert.ok(Math.hypot(lock.plan.dot.x-.5,lock.plan.dot.y-.5)<.02);
  }
  const gone=lockScene(lock,view(null),null,2200);
  assert.equal(gone.plan,null);
});

test('a moving foreground keeps its own guide through competing lines and warns about clipping',()=>{
  let state;
  const feed=(time,edge,auto=true)=>{
    const point={type:'Vehicle',label:'train',featured:true,x:.5,y:.5,w:edge?.99:.76,h:.45};
    const input={...view(point,auto?'auto':'travel'),scene:{brightness:126,horizon:{y:.63,angle:5}}};
    state=lockScene(state,input,null,time);
    return state.plan;
  };
  for(let n=0;n<8;n++){
    const p=feed(n*130,true);
    assert.ok(!p.leveling&&!p.aligned);
    assert.equal(p.edge,n>=3);
  }
  assert.ok(!feed(1060,false).aligned);
  assert.ok(feed(1700,false).aligned);
  state=null;
  assert.equal(feed(2000,false,false).leveling,true,'do not override the chosen style');
});
test('a large portrait change still gives a clear direction without lagging by a finder width',()=>{
  for(const [x,y] of [[.5,.4],[-.3,.01],[.048,-.025],[.12,.21]]){
    const p=portraitSight({detected:true,offsets:{x,y}});
    const d=Math.hypot(p.x-.5,p.y-.5);
    assert.ok(!p.centered&&d>=.041&&d<.12);
    assert.ok((.5-p.x)*x+(.5-p.y)*y>0);
    assert.ok(Math.abs((.5-p.x)*y-(.5-p.y)*x)<1e-8);
  }
});
test('a measured face in shade guides a manual frame only and invalidates on age or invalid input',async()=>{
  const {shadedFace,shadedPortrait}=await import('../dist/auto-guide.js');
  const points=[{x:.43,y:.12},{x:.87,y:.57}];
  const box=shadedFace(points,500,.75);
  const c=shadedPortrait(box,805,'Needs light');
  assert.equal(c.kind,'light');assert.equal(c.instruction,'Needs light');
  assert.equal(c.ready,false);assert.equal(c.metric,null);assert.equal(c.adjustments,null);
  assert.ok(portraitSight(c).x>.54);
  for(const now of [499,871,1500])assert.equal(shadedPortrait(box,now,'dim'),null);
  for(const p of [null,[],[{x:NaN,y:.4},points[1]],[{x:.49,y:.49},{x:.50,y:.50}],[{x:.12,y:.12},{x:.92,y:.27}]])
    assert.equal(shadedFace(p,500,.75),null);
});
test('faster tracking needs coherent movement from both shoulders and the face',async()=>{
  const {bodyResponse}=await import('../dist/auto-guide.js');
  const start=Array.from({length:33},()=>({x:.5,y:.6,visibility:1}));
  const right=start.map(p=>({...p,x:.64}));
  assert.ok(bodyResponse(start,right)>.8);
  assert.equal(bodyResponse(null,right),.45);
  assert.equal(bodyResponse(start,null),.45);
  right[11].x=.3;
  assert.equal(bodyResponse(start,right),.45);
  right[11]={x:.64,y:.6,visibility:.12};
  assert.equal(bodyResponse(start,right),.45);
  assert.equal(bodyResponse(start,start.map(p=>({...p,x:.508}))),.45);
});
