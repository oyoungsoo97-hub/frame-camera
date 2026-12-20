import test from 'node:test';
import assert from 'node:assert/strict';
import {lockScene,liveCue,settleLight,pendingPortrait} from '../dist/guide-lock.js';
import {planScene,landscapeCue,features} from '../dist/scene-plan.js';
import {analyzeScene} from '../dist/photo-analysis.js';
import {settleCue} from '../dist/quality-engine.js';

const subject=(x=.5,y=.5)=>({type:'Boat',x,y,w:.15,h:.13});
const sample=(point,look='classic',horizon=null)=>({scene:{horizon,brightness:115},look,point,shortEdge:1600,current:1});
const blank=()=>({w:70,h:90,tone:new Uint8Array(70*90)});
const changes=seq=>seq.slice(1).filter((x,i)=>x!==seq[i]).length;
const shot=(kind,arrow)=>({kind,arrow,detected:true,ready:kind==='ready',metrics:[],instruction:kind});

test('brief tiny shoulder detections cannot interrupt an ambiguous scene, clear portraits win immediately',()=>{
  const p=[{x:.6,y:.08}];
  p[11]={x:.63,y:.05};p[12]={x:.64,y:.09};
  const since=pendingPortrait(null,p,0);
  assert.equal(since,0);
  assert.equal(pendingPortrait(since,p,120),0);
  assert.equal(pendingPortrait(since,p,270),null);
  assert.equal(pendingPortrait(since,null,180),null);
  p[11]={x:.44,y:.29};p[12]={x:.76,y:.3};
  assert.equal(pendingPortrait(null,p,100),null);
});

test('a moving cursor cannot become a large crop just because of minimum crop bounds',()=>{
  const width=135,height=180;
  for(const x of [19,69,105,45]){
    const data=new Uint8ClampedArray(width*height*4).fill(188);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)data.fill(20,4*((72+j)*width+x+i),4*((72+j)*width+x+i)+3);
    const image={width,height,data};
    assert.equal(features(image,null).point?.type,'Detail');
    assert.equal(features(image,null,true).point,null);
  }
});
test('text rules do not pass for a horizon, broad sky and ground still do',()=>{
  const width=135,height=180;
  const data=new Uint8ClampedArray(width*height*4).fill(190);
  data.fill(50,4*width*70,4*width*72);
  const image={width,height,data};
  assert.ok(analyzeScene(image).horizon);
  assert.equal(analyzeScene(image,null,true).horizon,null);
  data.fill(70,4*width*72);
  assert.ok(analyzeScene(image,null,true).horizon);
});
test('only consecutive details at the same place can start a guide, even at low frame rates',()=>{
  for(const step of [300,500]){
    let last;
    const measure=(x,i)=>last=lockScene(last,sample({...subject(x),type:'Detail'}),blank(),step*i);
    for(let i=0;i<12;i++)assert.equal(measure([.14,.86,.54][i%3],i).plan,null);
    assert.equal(measure(.3,12).plan,null);
    assert.equal(measure(.31,13).plan,null);
    assert.ok(measure(.30,14).plan);
    assert.equal(measure(.78,15).plan,null);
    assert.equal(measure(.26,16).plan,null);
    assert.equal(measure(.5,17).plan,null);
    const pin=lockScene(last,sample({...subject(.8),pinned:true}),blank(),step*18);
    assert.equal(pin.plan.cx,.8);
    assert.equal(pin.plan.aligned,false);
  }
});
test('an object label alone cannot confirm a jump to a different object of the same kind',()=>{
  let lock=lockScene(null,sample(subject(.18)),blank(),0);
  for(const [index,x] of [.78,.32,.71,.46].entries()){
    lock=lockScene(lock,sample(subject(x)),blank(),300*(index+1));
    assert.equal(lock.plan,null);
  }
  lock=lockScene(lock,sample(subject(.475)),blank(),1500);
  assert.equal(lock.plan.cx,.475);
  assert.equal(lock.plan.aligned,false);
});
test('tiny shakes leave the painted dot still but a real pan moves it',()=>{
  let lock=lockScene(null,sample(subject(.32)),blank(),0);
  const dot=lock.plan.dot;
  for(let i=1;i<=8;i++){
    lock=lockScene(lock,sample(subject(i%2?.325:.315)),blank(),300*i);
    assert.deepEqual(lock.plan.dot,dot);
    assert.notEqual(lock.plan.cx,dot.x);
  }
  lock=lockScene(lock,sample(subject(.39)),blank(),2700);
  assert.ok(lock.plan.dot.x>dot.x+.04);
});
test('a skyline wavering by 0.4% around midpoint keeps the same target third',()=>{
  let last;const before=[],after=[];
  for(let i=0;i<24;i++){
    const input=sample(null,'auto',{angle:0,y:.5+(i%2?.004:-.004)});
    before.push(landscapeCue(planScene(input),{}).arrow);
    last=lockScene(last,input,blank(),i*300);
    after.push(landscapeCue(last.plan,{}).arrow);
  }
  assert.equal(changes(before),23);assert.equal(changes(after),0);
});
test('a boat crossing the center retains a third and zoom until reframed',()=>{
  let state;
  for(const [i,x] of [.48,.51,.49,.53,.55].entries()){
    const item=sample(subject(x),'cinematic');
    state=lockScene(state,item,blank(),300*i);
    assert.equal(state.plan.side,1/3);
    assert.equal(state.plan.zoom,2.2);
  }
  state=lockScene(state,sample(subject(.56),'classic'),blank(),1550);
  assert.equal(state.plan.style,'classic');
  state=lockScene(state,sample(subject(.56),'cinematic'),blank(),3100);
  assert.equal(state.plan.side,2/3);
});
test('zoom waits for fresh alignment, tolerates small drift and releases on an actual pan',()=>{
  let last;
  const pan=(x,now)=>{last=lockScene(last,sample(subject(x)),blank(),now);return last.plan.aligned;};
  assert.equal(pan(.50,0),false);
  assert.equal(pan(.50,60),false);
  assert.equal(pan(.50,220),true);
  assert.equal(pan(.516,480),true);
  assert.equal(pan(.519,780),true);
  assert.equal(pan(.57,1080),false);
  assert.equal(pan(.50,1400),false);
  assert.equal(pan(.50,1700),true);
  assert.equal(lockScene(last,sample(null),blank(),2000).plan,null);
});
test('a new source or competing subject cannot authorize a stale crop',()=>{
  const start=lockScene(null,sample(subject()),blank(),0);
  const old=lockScene(start,sample(subject()),blank(),300);
  const newTarget=sample({...subject(.8),type:'Animal'});
  const pending=lockScene(old,newTarget,blank(),600);
  assert.equal(pending.plan,null);
  const next=lockScene(pending,newTarget,blank(),900);
  assert.equal(next.plan.point.type,'Animal');
  assert.equal(next.plan.aligned,false);
  assert.equal(lockScene(old,sample(subject()),{...blank(),w:72},610).plan.aligned,false);
});
test('leveling has separate enter and exit thresholds and exposure warnings clear only on sustained recovery',()=>{
  let lock;
  const levels=[1.49,1.51,1.48,1.54,5.1,1.8,1.1,.2,0].map((angle,i)=>{
    lock=lockScene(lock,sample(null,'auto',{angle,y:.3}),blank(),i*300);return lock.plan.leveling;
  });
  assert.equal(changes(levels),2);
  const dark=settleLight(null,{lighting:'dark',lightIssue:true},100);
  const clear={lighting:'ok',lightIssue:false};
  assert.equal(settleLight(dark,clear,500).lightIssue,true);
  assert.equal(settleLight(dark,clear,750).lightIssue,false);
});
test('oscillating manual match cannot flash a check or reverse the pan',()=>{
  let before,after;const previous=[],next=[];
  for(let i=0;i<24;i++){
    const cue=i%2?shot('portrait','✓'):shot('pan','→');
    before=settleCue(before,cue,i*100);
    after=liveCue(after,cue,i*100);
    previous.push(before.current.kind);next.push(after.current.kind);
  }
  assert.equal(changes(previous),23);assert.equal(changes(next),1);
  assert.ok(!next.includes('portrait'));
  for(const now of [2400,2600,2800])after=liveCue(after,shot('portrait','✓'),now);
  assert.equal(after.current.kind,'portrait');
  after=liveCue(after,shot('pan','←'),2900);
  assert.equal(after.current.kind,'settling');assert.equal(after.current.ready,false);
  after=liveCue(after,shot('pan','←'),3300);
  assert.equal(after.current.arrow,'←');
});
test('one dropped person frame clears measurements, movement and capture without a scenery jump',()=>{
  const current={...shot('position','→'),metric:{lateral:25},adjustments:{},joint:{}};
  const first=liveCue(null,current,0);
  const missing={kind:'scene',stage:'aim',ready:false,detected:false,metrics:[]};
  const gap=liveCue(first,missing,100,true);
  assert.equal(gap.current.kind,'settling');
  for(const field of ['metric','adjustments','joint'])assert.equal(gap.current[field],null);
  assert.equal(gap.current.ready,false);
  assert.equal(liveCue(gap,missing,1050,false).current.kind,'scene');
});
test('fresh confirmation is required for ready, and invalidation is immediate',()=>{
  let last;
  for(const t of [0,100,200]){last=liveCue(last,shot('ready','✓'),t);assert.equal(last.current.ready,false);}
  last=liveCue(last,shot('ready','✓'),340);assert.ok(last.current.ready);
  last=liveCue(last,shot('vertical','↑'),405);assert.equal(last.current.ready,false);
  assert.notEqual(last.current.arrow,'✓');
});
