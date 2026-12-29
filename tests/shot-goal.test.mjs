import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseSubject,foodEvidence,guideStep,mainPoint,peripheral,settleDot,steadyLabel,setEvidence} from '../dist/shot-goal.js';
import {updateTable} from '../dist/arrangement.js';
import {lockScene} from '../dist/guide-lock.js';
import {portraitSight} from '../dist/auto-guide.js';
import {translateText} from '../dist/i18n.js';
import {dotMotion} from '../scripts/qa/virtual-framing/score-follow.mjs';

const box=(label,x,y,w,h,score,type='Table item')=>({label,x,y,w,h,score,type});
const laptop=box('laptop',.64,.72,.69,.55,.72);
const bottle=box('bottle',.11,.34,.06,.15,.54,'Food & drink');
const cup=box('cup',.25,.25,.24,.24,.75,'Food & drink');
const detect=o=>({sw:100,sh:100,categories:[{categoryName:o.label,score:o.score}],
  boundingBox:{originX:(o.x-o.w/2)*100,originY:(o.y-o.h/2)*100,width:o.w*100,height:o.h*100}});
const panel=(x=.65,y=.72)=>({dx:x-.5,dy:y-.5,span:1,point:{primary:true},dot:{x,y}});
const frame={w:96,h:128,tone:Uint8Array.from({length:96*128},(_,i)=>(i*31+i*i*13)%251)};
const step=(last,p,t,painted=p.dot,mirror=false)=>guideStep(last,p,painted,393,524,t,mirror);

test('motion counts visible small departures and breaks the path on a gap or check',()=>{
  const row=(t,x)=>({t,dot:[x,.5],ring:[.5,.5],shown:true});
  const rows=[row(0,.5),row(100,.53),row(200,.51),{t:300,check:true},
    row(400,.9),row(710,.5),{...row(820,.8),shown:false},row(920,.7)];
  const result=dotMotion(rows,400,600);
  assert.equal(result.exits,1);
  assert.equal(result.pairs,6);
  assert.equal(result.steps,2);
  assert.equal(result.durationMs,200);
  assert.ok(Math.abs(result.pathPx-20)<.001);
});

test('a peripheral bottle cannot turn a computer into a meal, real food stays supported',()=>{
  assert.ok(peripheral(bottle));
  assert.equal(foodEvidence([bottle,laptop],false),false);
  assert.ok(foodEvidence([cup,bottle],true));
  const table=updateTable(null,null,100,[detect(laptop),detect(bottle)]);
  assert.ok(table.target&&!table.target.meal);
  assert.equal(table.primary.label,'laptop');
  assert.equal(mainPoint(table.primary,200).clipped,true);
  assert.equal(mainPoint(table.primary,1700),null);
  assert.equal(chooseSubject(null,[laptop,cup],110),null);
});
test('same screen, different label keeps identity, a lost or weak box cannot confirm',()=>{
  const tv={...laptop,label:'tv',type:'Object',score:.36};
  const first=chooseSubject(null,[tv],0);
  assert.equal(mainPoint(first,50),null);
  assert.ok(mainPoint(chooseSubject(first,[tv],450),450).uncertain);
  const next=chooseSubject(first,[laptop,bottle],460);
  assert.equal(next.hits,2);
  assert.ok(mainPoint(next,500).noZoom);
  assert.ok(mainPoint(chooseSubject(next,[],930),930).uncertain);
  assert.equal(mainPoint({...next,lost:true},490),null);
  assert.equal(chooseSubject(next,[],1600),null);
});
test('a set survives a weaker cup beside a computer and a temporary missed detection',()=>{
  const mug={...cup,score:.41};
  assert.ok(setEvidence([mug,laptop],false));
  assert.ok(!setEvidence([laptop,bottle],false));
  assert.ok(!setEvidence([laptop,box('potted plant',.21,.2,.2,.24,.43,'Object')],false));
  assert.ok(!setEvidence([laptop,{...laptop,label:'tv'}],false));
  const first=updateTable(null,null,0,[laptop,mug].map(detect));
  const second=updateTable(first,null,510,[laptop,mug].map(detect));
  assert.ok(second.target&&!second.primary);
  const next=updateTable(second,null,970,[laptop].map(detect));
  assert.ok(next.target&&!next.primary);
});
test('stationary image with noisy boxes holds the exact same painted target, a real pan releases',()=>{
  let state=settleDot(null,panel(),frame,0);
  const origin=state.aim;
  for(let n=1;n<40;n++){
    const p=panel(.65+.015*Math.sin(n),.72+.02*Math.cos(n));
    state=settleDot(state,p,frame,n*100);
    assert.deepEqual(state.aim,origin);
  }
  const panned={...frame,tone:frame.tone.map((_,i)=>frame.tone[i+8]??0)};
  state=settleDot(state,panel(.57,.72),panned,4000);
  assert.ok(state.aim.x<origin.x);
  state=settleDot(state,panel(.51,.525),panned,4100);
  assert.deepEqual(state.aim,{x:.51,y:.525});
  assert.equal(settleDot(state,null,panned,4200),null);
});
test('centred set resists a short box change and releases after sustained displacement',()=>{
  const set={arranged:true,uncertain:true};
  const base={...panel(.5,.5),point:set,centered:true};
  const shift={...panel(.42,.52),point:set};
  let active=settleDot(null,base,frame,0);
  for(const time of [100,220,380,520]){
    active=settleDot(active,shift,frame,time);
    assert.deepEqual(active.aim,base.dot);
  }
  assert.ok(settleDot(active,shift,frame,700).aim.x<.45);
  const switched=settleDot(active,panel(),frame,560);
  assert.ok(switched.change);
  assert.equal(settleDot(switched,base,frame,610).change,undefined);
  const background={...panel(.5,.58),point:{type:'Scenery'}};
  for(const time of [580,800,1020,1240]){
    active=settleDot(active,background,frame,time);
    assert.deepEqual(active.aim,base.dot);
  }
  assert.deepEqual(settleDot(active,background,frame,1500).aim,background.dot);
  assert.equal(settleDot(active,{...base,point:{pinned:true}},frame,600),null);
});
test('only visible overlap plus a fresh measured match can show the positioning step',()=>{
  const p={...panel(.5,.5),centered:true,point:{primary:true,clipped:true}};
  assert.equal(step(null,p,0,{x:.55,y:.5}).positioned,undefined);
  assert.equal(step(null,p,100).instruction,'Position set. Step back for room.');
  assert.equal(step(null,panel(.69,.7),200,{x:.5,y:.5}).positioned,undefined);
  assert.equal(step(null,{...p,aligned:true},300),null);
  const weak={...p,point:{...p.point,uncertain:true}};
  const waiting=step(null,weak,0);
  assert.ok(!waiting.positioned);
  assert.equal(step(waiting,weak,350).instruction,'Position set. Check the edges.');
});
test('movement is one axis, mirror-aware, and cannot retain a wrong arrow',()=>{
  for(const [x,y,mirror,arrow] of [[.62,.5,false,'→'],[.62,.5,true,'←'],[.5,.33,false,'↑'],[.5,.7,true,'↓']]){
    const p=panel(x,y);
    const pending=step(null,p,0,p.dot,mirror);
    assert.ok(!pending.arrow);
    const shown=step(pending,p,250,p.dot,mirror);
    assert.equal(shown.arrow,arrow);
    for(const lang of ['de','ko'])assert.notEqual(translateText(shown.instruction,lang),shown.instruction);
    assert.ok(!step(shown,p,350,{x:1-x,y:1-y},mirror).arrow);
  }
});
test('position first, then horizon, never approve a tilted or uncertain frame',()=>{
  const input={scene:{brightness:110,horizon:{angle:5,y:.5}},look:'auto',current:1,shortEdge:1200};
  const target={type:'Wide landmark',region:true,x:.73,y:.5,w:.55,h:.5,noZoom:true};
  const pan=lockScene(null,{...input,point:target},frame,0).plan;
  assert.ok(!pan.leveling&&!pan.aligned);
  const center=lockScene(null,{...input,point:{...target,x:.5}},frame,0).plan;
  assert.ok(center.leveling&&!center.aligned);
  let lock;
  for(let n=0;n<10;n++){
    const point={...mainPoint({...laptop,confirmed:true,seen:n*200},n*200),x:.5,y:.5,clipped:false,uncertain:true};
    lock=lockScene(lock,{...input,point},frame,n*200);
    assert.equal(lock.plan.aligned,false);
  }
});
test('a short scene label and tiny portrait changes cannot send the user chasing',()=>{
  let s=steadyLabel(null,'Classic',0);
  s=steadyLabel(s,'Travel',100);
  assert.equal(steadyLabel(s,'Classic',250).value,'Classic');
  assert.equal(steadyLabel(s,'Travel',680).value,'Travel');
  const person=x=>({detected:true,offsets:{x,y:0}});
  const start=portraitSight(person(.21));
  assert.deepEqual(portraitSight(person(.19),start),start);
  assert.ok(portraitSight(person(.02),start).centered);
});
