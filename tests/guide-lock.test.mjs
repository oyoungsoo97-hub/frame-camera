import test from 'node:test';
import assert from 'node:assert/strict';
import {lockScene,liveCue,settleLight,pendingPortrait,resumeSight} from '../dist/guide-lock.js';
import {planScene,landscapeCue,features,groupSubject} from '../dist/scene-plan.js';
import {analyzeScene} from '../dist/photo-analysis.js';
import {settleCue} from '../dist/quality-engine.js';

const subject=(x=.5,y=.5)=>({type:'Boat',x,y,w:.15,h:.13});
const sample=(point,look='classic',horizon=null)=>({scene:{horizon,brightness:115},look,point,shortEdge:1600,current:1});
const blank=()=>({w:70,h:90,tone:new Uint8Array(70*90)});
const changes=seq=>seq.slice(1).filter((x,i)=>x!==seq[i]).length;
const shot=(kind,arrow)=>({kind,arrow,detected:true,ready:kind==='ready',metrics:[],instruction:kind});

test('all five v25 discontinuities resume near the last pixels and then reach the new measurement',()=>{
  const rows=[
    [.47,.66,.50,.66,208,.50,.67,.50,.54],
    [.47,.66,.56,.66,400,.50,.67,.50,.54],
    [.53,.62,.50,.61,200,.52,.62,.52,.54],
    [.53,.44,.50,.50,416,.47,.52,.50,.50],
    [.52,.44,.50,.50,400,.47,.52,.50,.50]
  ];
  for(const [x,y,tx,ty,delay,a,b,c,d] of rows){
    const goal={x:a,y:b,tx:c,ty:d};
    let prev={x,y,tx,ty,at:0};
    assert.equal(resumeSight(prev,null,delay-30),null);
    for(let i=0;i<80;i++){
      const current=resumeSight(prev,goal,delay+i*17);
      assert.ok(Math.hypot(current.x-prev.x,current.y-prev.y)<.015);
      assert.ok(Math.hypot(current.tx-prev.tx,current.ty-prev.ty)<.015);
      prev=current;
    }
    for(const k of Object.keys(goal))assert.ok(Math.abs(prev[k]-goal[k])<.004);
    assert.deepEqual(resumeSight(prev,goal,4000),{...goal,at:4000});
  }
});

test('changing axis uses fresh geometry without authorizing the shutter',()=>{
  const pan={...shot('pan','←'),center:.47,bodyCenter:.66,guideOffset:{x:.08,y:0}};
  const tilt={...shot('vertical','↓'),center:.50,bodyCenter:.67,guideOffset:{x:0,y:-.13},offsets:{x:.005,y:-.13}};
  let state=liveCue(null,pan,0);
  for(const t of [120,240,340]){
    state=liveCue(state,tilt,t);
    assert.deepEqual(state.current.guideOffset,tilt.guideOffset);
    assert.equal(state.current.arrow,'◎');assert.equal(state.current.ready,false);
  }
  assert.equal(liveCue(state,tilt,480).current.arrow,'↓');
  assert.equal(liveCue(state,{...shot('light','☀'),detected:false},510,true).current.kind,'light');
});

test('a level line can replace the dot for seconds without the dot teleporting on return',()=>{
  const prev={x:.42,y:.56,tx:.5,ty:.5,at:3500,activeAt:5900};
  const goal={x:.46,y:.41,tx:.5,ty:.5};
  const next=resumeSight(prev,goal,6019);
  assert.ok(Math.hypot(next.x-prev.x,next.y-prev.y)<.015);
  assert.ok(next.y<prev.y);
  assert.equal(resumeSight(prev,null,6019),null);
  assert.deepEqual(resumeSight(prev,goal,8000),{...goal,at:8000});
});

test('movie QA rejects hidden, frozen, wrong-mode, jumping and tapped guides',async()=>{
  const {videoScore,verifyVideo,transitions}=await import('../scripts/qa/virtual-framing/score-video.mjs');
  const base={phase:'aim',subject:'Group',ring:[.5,.5],text:'Frame the group',shown:true};
  const samples=n=>Array.from({length:n},(_,i)=>({...base,signature:i,t:4000*i/n,dot:[.25+.1*i/n,.42]}));
  const data={id:'mock',calls:1,taps:0,type:'person',readings:samples(40),detail:samples(120)};
  const score=overrides=>videoScore({...data,...overrides});
  verifyVideo(score({}));
  assert.throws(()=>score({taps:1}));
  assert.throws(()=>verifyVideo(score({type:'landscape'})));
  for(const overrides of [{shown:false},{dot:null},{signature:1},{dot:[.4,.4]}]){
    const readings=data.readings.map(s=>({...s,...overrides}));
    assert.throws(()=>verifyVideo(score({readings})));
  }
  const points=[...data.readings,{...base,t:4000,dot:[.6,.6]}];
  assert.equal(transitions(points).jumps,1);
  points.splice(-1,0,{t:3960});
  assert.equal(transitions(points).jumps,0);
  assert.equal(transitions(points).relocations,1);
  assert.throws(()=>verifyVideo(score({readings:points})));
});

test('a group needs distinct detections, ignores duplicate boxes and yields to a close subject',()=>{
  const box=(x,h=30)=>({sw:100,sh:100,categories:[{categoryName:'person',score:.8}],
    boundingBox:{originX:x,originY:30,width:12,height:h}});
  assert.equal(groupSubject([box(15),box(16)]),null);
  assert.equal(groupSubject([box(15),box(60,68)]),null);
  const group=groupSubject([box(12),box(22),box(74)]);
  assert.equal(group.type,'Group');assert.ok(Math.abs(group.x-.49)<.001);
  assert.equal(planScene(sample(group,'auto')).factor,1);
});

test('handheld movement can change a whole scene without dropping the guide or approving a stale crop',()=>{
  let state=null;
  for(const [i,x] of [.50,.50,.28,.66,.72,.24].entries()){
    const p={type:'Scenery',x,y:.5,w:.86,h:.86,region:true};
    state=lockScene(state,sample(p,'auto'),blank(),i*300);
    assert.ok(state.plan?.dot);
    if(i>1)assert.equal(state.plan.aligned,false);
  }
  assert.equal(lockScene(state,sample(null,'auto'),blank(),1800).plan,null);
});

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

test('a changing set of local highlights cannot move the automatic target away from the same texture',()=>{
  let lock;
  const w=135,h=180;
  const source=(shift)=>{
    const tone=new Uint8Array(w*h);
    for(let i=0;i<tone.length;i++){
      const x=i%w-shift,y=Math.floor(i/w);
      tone[i]=90+((x*91+y*73+x*y*113)%109);
    }
    return {tone,w,h};
  };
  const proposal=x=>({...subject(x),type:'Scenery',w:.86,h:.86,region:true});
  for(let i=0;i<16;i++){
    const shift=i<10?i%2:2*(i-9);
    const point=proposal(i===0?.34:i%2?.28:.65);
    lock=lockScene(lock,sample(point),source(shift),i*310);
    assert.ok(lock.plan);
    assert.ok(Math.abs(lock.plan.point.x-(.34+shift/w))<.025);
  }
  assert.ok(lock.plan.dot.x>.4);
  const empty=lockScene(lock,sample(null),{w,h,tone:new Uint8Array(w*h)},5100);
  assert.equal(empty.plan,null);
});

test('automatic regions work on distributed colour and night texture, not a cursor or single colour',()=>{
  const width=135,height=180;
  for(const night of [true,false]){
    const data=new Uint8ClampedArray(width*height*4).fill(night?14:145);
    assert.equal(features({data,width,height},null,true).point,null);
    for(let y=55;y<121;y++)for(let x=69;x<119;x++){
      const i=(y*width+x)*4,v=(Math.floor(x/4)+Math.floor(y/5))%2;
      if(v){data[i]=216;data[i+1]=185;data[i+2]=72;}
    }
    const result=features({data,width,height},null,true);
    assert.ok(result.point.x>.54);
    const plan=lockScene(null,{...sample(result.point),profile:result.kind},result,100);
    assert.ok(plan.plan);assert.equal(plan.plan.zoom,1);
  }
});

// Slowly pan a dark room. New areas entering the view can move the
// brightest region in the opposite direction from the actual walls.
function room(shift=0,tilt=0,light=0){
  const w=135,h=180,tone=new Uint8Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i-shift,y=j-tilt;
    tone[j*w+i]=light+22+(x>23+y*.13&&x<59?15:0)+
      (x>76&&y>65+x*.15&&y<152?26:0)+(x<66&&y>102&&y<115?20:0);
  }
  return {w,h,tone};
}
const dimInput=(x,y=.5)=>({
  ...sample(x==null?null:{x,y,type:'Night lights',w:.86,h:.86,region:true},'auto'),
  scene:{brightness:38,lightIssue:true},profile:x==null?'Low light':'Night lights'
});
test('dim room follows real movement into the ring despite a competing highlight, then releases',()=>{
  let state=lockScene(null,dimInput(.36,.56),room(),0);
  const read=(x,y,t,proposal=.25)=>{
    state=lockScene(state,dimInput(proposal,.64),room(x,y,3),t);
    return state.plan;
  };
  const a=read(6,-3,135);
  assert.ok(a.dot.x>.39&&a.dot.y<.56&&!a.aligned);
  assert.ok(read(12,-6,270,.72).dot.x>.44);
  const b=read(16,-9,405);
  assert.ok(b.holding&&!b.aligned);
  assert.deepEqual(b.dot,{x:.5,y:.5});
  for(let i=0;i<9;i++){
    const plan=read(18+i%2,-10,540+i*135,i%2?.2:.8);
    assert.ok(plan.aligned);assert.equal(plan.factor,1);
  }
  assert.equal(read(25,-10,1800).aligned,true);
  const moved=read(31,-10,1935);
  assert.ok(!moved.aligned&&!moved.holding&&moved.dot.x>.57);
});
test('one large pan must release the check even if a different highlight lands at center',()=>{
  for(const [x,y] of [[15,0],[-15,0],[0,20],[0,-20]]){
    let lock=null;
    for(let n=0;n<6;n++)lock=lockScene(lock,dimInput(.5-Math.sign(x)*.046,.5-Math.sign(y)*.046),room(),n*135);
    assert.ok(lock.plan.aligned);
    for(let n=6;n<11;n++){
      lock=lockScene(lock,dimInput(.5),room(x,y),n*135);
      assert.equal(lock.plan.aligned,false);
      assert.ok((lock.plan.dot.x-.5)*x+(lock.plan.dot.y-.5)*y>.7);
    }
  }
});
test('a flyby, a blank frame and a long observation gap cannot approve framing',()=>{
  const start=lockScene(null,dimInput(.44),room(),0);
  const pass=lockScene(start,dimInput(.5),room(8),140);
  assert.equal(pass.plan.holding,true);
  assert.equal(pass.plan.aligned,false);
  assert.equal(lockScene(pass,dimInput(.58),room(19),280).plan.aligned,false);
  assert.equal(lockScene(pass,dimInput(null),blank(),280).plan,null);
  assert.equal(lockScene(pass,dimInput(.5),room(8),900).plan.aligned,false);
  const dark={...room(8),tone:new Uint8Array(135*180).fill(17)};
  assert.equal(lockScene(pass,dimInput(null),dark,280).plan,null);
});
test('the scene ring stays exactly centered throughout the final approach on either axis',()=>{
  let view={x:.38,y:.61,tx:.5,ty:.5,at:0};
  for(let t=16;t<900;t+=16){
    const aim={x:.5,y:t<300?.54:.5,tx:.5,ty:.5,fixed:true,scenic:true,backdrop:true,holding:t>=300};
    view=resumeSight(view,aim,t);
    assert.equal(view.tx,.5);assert.equal(view.ty,.5);
  }
  assert.ok(Math.hypot(view.x-.5,view.y-.5)<.002);
});
test('a tracked low-light dip requires live texture and expires without a new observation',()=>{
  let state=lockScene(null,dimInput(.32),room(),0);
  state=lockScene(state,dimInput(null),room(6),150);
  assert.ok(state.plan.dot.x>.35&&!state.plan.aligned);
  for(const time of [390,650,950,1250])state=lockScene(state,dimInput(null),room(8),time);
  assert.equal(state.plan,null);
});
test('a long sweep cannot send a background across the ring to chase an opposite highlight',()=>{
  const frame=offset=>{
    const w=135,h=180,tone=new Uint8Array(w*h);
    for(let i=0;i<tone.length;i++){
      const x=i%w-offset+135,y=Math.floor(i/w);
      tone[i]=18+((x*43+y*83+x*y*17)%47);
    }
    return {tone,w,h};
  };
  let state=lockScene(null,dimInput(.6),frame(0),0);
  for(let i=1;i<=12;i++){
    state=lockScene(state,dimInput(.18),frame(6*i),i*140);
    assert.ok(state.plan.dot.x>.6&&state.plan.dot.x<=2/3);
    assert.ok(!state.plan.holding&&!state.plan.aligned);
  }
  const turn=lockScene(state,dimInput(.18),frame(66),1820);
  assert.ok(turn.plan.dot.x<state.plan.dot.x-.03);
  const tapped={...dimInput(.78).point,pinned:true};
  assert.equal(lockScene(turn,{...dimInput(.78),point:tapped},frame(66),1960).measured.x,.78);
});
test('a changing surround cannot steal the aim from a clearly tracked local patch',()=>{
  const patch=(shift,seed)=>{
    const w=135,h=180,tone=new Uint8Array(w*h);
    for(let i=0;i<tone.length;i++){
      const x=i%w-shift,y=Math.floor(i/w);
      const local=Math.abs(x-48)<24&&Math.abs(y-88)<24;
      tone[i]=14+(local?(x*31+y*73+x*y*113)%48:(x*seed+y*73+x*y*seed)%89);
    }
    return {tone,w,h};
  };
  const start=lockScene(null,dimInput(.36),patch(0,37),0);
  const after=lockScene(start,dimInput(.8),patch(4,17),140);
  assert.ok(Math.abs(after.measured.x-(.36+4/135))<.001);
  assert.ok(after.plan.dot.x<.4&&!after.plan.aligned);
});
test('a single distant person supports framing but a crowd or incidental pose cannot take over',async()=>{
  const {incidentalPose,distantSubject}=await import('../dist/scene-plan.js');
  const p=[];
  p[0]={x:.45,y:.8};p[2]={x:.44};p[5]={x:.45};
  p[11]={x:.43,y:.78};p[12]={x:.48,y:.78};
  assert.ok(incidentalPose(p));
  p[11].y=p[12].y=.9;
  assert.ok(!incidentalPose(p));
  const person={categories:[{categoryName:'person',score:.64}],sw:300,sh:400,
    boundingBox:{originX:142,originY:165,width:14,height:49}};
  const point=distantSubject([person]);
  assert.equal(point.type,'Distant person');
  assert.equal(distantSubject([person,person]),null);
  assert.equal(distantSubject([{...person,boundingBox:{...person.boundingBox,originY:330}}]),null);
  const plan=planScene(sample(point,'auto'));
  assert.equal(landscapeCue(plan,{}).ready,false);
});

test('the portrait ring resists single-frame side changes and follows sustained movement',async()=>{
  const {steadySight}=await import('../dist/guide-lock.js');
  const aim={x:.64,y:.56,tx:.41,ty:.56};
  let view=steadySight(null,aim,0);
  view=steadySight(view,{...aim,tx:.5},100);
  assert.ok(view.tx<.45&&view.tx>.41);
  for(let i=2;i<=10;i++)view=steadySight(view,{...aim,x:.73,tx:.5},i*100);
  assert.ok(view.x>.72&&view.tx>.49);
  assert.equal(steadySight(view,null,1100),null);
  assert.equal(steadySight(view,aim,1500).x,.64);
});
test('a nearby portrait takes over a scenic marker without teleporting the ring diagonally',async()=>{
  const {steadySight}=await import('../dist/guide-lock.js');
  let prev={x:.558,y:.568,tx:.5,ty:.5,at:0};
  const portrait={x:.58,y:.62,tx:.42,ty:.62};
  for(let i=1;i<=12;i++){
    const next=steadySight(prev,portrait,i*100);
    assert.ok(Math.hypot(next.tx-prev.tx,next.ty-prev.ty)<.033);
    prev=next;
  }
  assert.ok(Math.abs(prev.tx-portrait.tx)<.01&&Math.abs(prev.ty-portrait.ty)<.01);
});
test('while changing axis the old instruction needs a new, same-sign measurement',()=>{
  const a=liveCue(null,{...shot('pan','→'),guideOffset:{x:-.2,y:0}},100);
  const cue={...shot('vertical','↓'),offsets:{x:-.06,y:-.09},guideOffset:{x:0,y:-.09}};
  const b=liveCue(a,cue,210);
  assert.equal(b.current.kind,'pan');assert.equal(b.current.guideOffset.x,-.06);
  assert.equal(liveCue(a,{...cue,offsets:{x:.08}},210).current.guideOffset,null);
  assert.equal(liveCue(b,cue,600).current.kind,'vertical');
});

test('QA cannot score hidden, frozen, wrong-mode or missing guidance as successful tracking',async()=>{
  const {score}=await import('../scripts/qa/virtual-framing/score-live.mjs');
  const read=(t,x)=>({t,off:[t>3000?-.07:0,0],phase:'aim',focus:[x,.6],shown:true,
    text:'Aim',dot:[x,.6],ring:[.5,.5]});
  const readings=[1900,2100,2300,4700,4900,5100].map(t=>read(t,.52));
  const measure=rs=>score({taps:0,calls:1,id:29,type:'landscape',readings:rs});
  const frozen=measure(readings);
  assert.equal(frozen.valid,6);assert.equal(frozen.response.matched,false);
  for(const invalid of [{shown:false},{dot:null},{phase:'select'},{phase:'portrait'}]){
    const row=measure(readings.map(r=>({...r,...invalid})));
    assert.equal(row.validPairs,0);assert.equal(row.valid,0);assert.equal(row.response,null);
  }
  const moving=measure(readings.map(r=>read(r.t,.52-r.off[0])));
  assert.ok(moving.response.matched);
  assert.equal(moving.jump5,1);
});
