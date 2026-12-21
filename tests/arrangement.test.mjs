import test from 'node:test';
import assert from 'node:assert/strict';
import {arrangement,collect,updateTable,tableCue,tableContext,tablePortrait,preferTable,inspectSurface,compositionQuality} from '../dist/arrangement.js';
import {trackShape,distinctRegions,separateDetail} from '../dist/subject-regions.js';
import {objectsInFrame,planScene} from '../dist/scene-plan.js';
import {lockScene,steadySight} from '../dist/guide-lock.js';
import {chooseBest} from '../dist/photo-analysis.js';
import {translateText} from '../dist/i18n.js';
import {checkPair,scoreObjects,validate,validateRelease} from '../scripts/qa/virtual-framing/score-objects.mjs';
const detected=(name,x,y,w=.2,h=.18,score=.7)=>({sw:100,sh:100,
  categories:[{categoryName:name,score}],boundingBox:{originX:(x-w/2)*100,originY:(y-h/2)*100,width:w*100,height:h*100}});
const a=detected('cup',.3,.35),b=detected('cake',.7,.64);
const input=point=>({scene:{brightness:126,horizon:{y:.63,angle:5}},point,current:1,shortEdge:1600,look:'auto'});
const frame=(x=0,base=112)=>({w:100,h:120,tone:Uint8Array.from({length:12000},(_,i)=>{
 const u=i%100-x,v=Math.floor(i/100);
 return Math.hypot(u-30,v-42)<10?35:u>59&&u<81&&v>66&&v<87?202:base;
})});
test('both ends of a diagonal survive recommended zoom and score ordering',()=>{
  for(const gap of [.24,.33,.43,.58,.67])for(const offset of [-.04,0,.04]){
    const all=[detected('cup',.5-gap/2+offset,.38),detected('cake',.5+gap/2+offset,.61)];
    const p=planScene(input(arrangement(collect(all))));
    const other=planScene(input(arrangement(collect([...all].reverse()))));
    assert.deepEqual([p.cx,p.cy,p.zoom],[other.cx,other.cy,other.zoom]);
    for(const o of objectsInFrame(all)){
      assert.ok(Math.abs(o.x-p.cx)+o.w/2<=p.span/2);
      assert.ok(Math.abs(o.y-p.cy)+o.h/2<=p.span/2);
    }
    assert.equal(p.third,null);
  }
});
test('nested and duplicate detections cannot manufacture a second item',()=>{
 assert.equal(collect([a,a,detected('bowl',.31,.35),detected('person',.8,.7)]).length,1);
 assert.equal(updateTable(null,frame(),20,[detected('pizza',.5,.5,.96,.96)]),null);
 assert.equal(collect([detected('cup',.25,.25,.2,.2,.23)]).length,0);
});
test('a visual neighbour cannot trigger zoom and nothing survives an actual cut',()=>{
 const first=updateTable(null,frame(),20,[a,b]);
 assert.equal(first.target.members.length,2);
 const second=updateTable(first,frame(3),320);
 assert.ok(second.target.x>first.target.x);
 const blank={...frame(),tone:new Uint8Array(12000).fill(220)};
 assert.equal(updateTable(second,blank,620).target,null);
 const uncertain=arrangement([...collect([a]),{x:.57,y:.55,w:.11,h:.1,label:'region'}]);
 assert.equal(planScene(input(uncertain)).factor,1);
 assert.deepEqual(distinctRegions(blank),[]);
});
test('the whole rim can move when the patch centre is uniform',()=>{
 const m=trackShape(frame(),frame(-6),collect([a])[0]);
 assert.ok(Math.abs(m.x-.24)<.02);
 assert.equal(trackShape(frame(),frame(),{x:.5,y:.11,w:.1,h:.1}),null);
});
test('a hand obscuring a cup is not enough for a portrait, a person above it is',()=>{
 const hand=detected('person',.62,.79,.75,.41,.61);
 const props=collect([detected('cup',.23,.58,.46,.39)]);
 assert.equal(tablePortrait([hand],[{x:.31,y:.665}],props),false);
 assert.equal(tablePortrait([detected('person',.6,.72,.78,.55,.5)],[{x:.57,y:.55}],props),false);
 assert.equal(tablePortrait([detected('person',.43,.55,.65,.82,.59)],[{x:.31,y:.35}],props),true);
 assert.equal(tablePortrait([],[],props),false);
 assert.equal(tablePortrait([detected('person',.5,.5,1,.96,.63)],[{x:.6,y:.23}],props),false);
 const full=detected('person',.5,.5,1,.96,.84);
 const face=[{x:.6,y:.23}];
 assert.equal(tablePortrait([full],face,props),false);
 for(const [i,x,y] of [[2,.55,.18],[5,.65,.18],[7,.5,.21],[8,.7,.21],[9,.56,.27],[10,.64,.27],[11,.38,.42]])face[i]={x,y,visibility:.99};
 assert.equal(tablePortrait([full],face,props),true);
 const scene=updateTable(null,frame(),20,[a,b]);
 assert.ok(preferTable(scene,[hand,detected('person',.24,.34,.47,.62,.52)],80));
 assert.ok(!preferTable(scene,[hand,detected('person',.24,.34,.47,.62,.82)],80));
 assert.ok(!preferTable(scene,[hand],2000));
});
test('a weak stationery proposal needs separate texture on the desk',()=>{
 const weak=detected('scissors',.6,.5,.5,.42,.27);
 const blank={...frame(),tone:new Uint8Array(12000).fill(170)};
 assert.equal(updateTable(null,blank,0,[weak]).target,null);
 const desk=updateTable(null,frame(),0,[weak]);
 const group=desk.target;
 assert.ok(tableContext(desk,1750));
 assert.ok(!tableContext(desk,2200));
 assert.ok(group.noZoom&&group.uncertain);
 assert.equal(separateDetail(frame(),[],1).x>.5,true);
 assert.equal(separateDetail(frame(),[],-1).x<.5,true);
 assert.equal(separateDetail(frame(),[],-1,'y').y<.5,true);
 const weakFood=detected('apple',.3,.35,.23,.21,.28);
 assert.equal(updateTable(null,frame(),0,[weakFood]).target,null);
 const meal=updateTable(null,frame(),0,[weakFood,detected('dining table',.5,.5,.95,.95,.4)]);
 assert.ok(meal.target?.noZoom&&meal.target.members.every(o=>o.label==='region'));
});
test('the scene marker brakes a single reversal and follows a sustained turn',()=>{
 const aim=x=>({x,y:.45,tx:.5,ty:.5,scenic:true});
 const start=steadySight(null,aim(.3),0);
 const next=steadySight(start,aim(.6),100);
 assert.ok(next.x>start.x);
 const flick=steadySight(next,aim(.1),200);
 assert.equal(flick.x,next.x);
 const steady=steadySight(flick,aim(.1),300);
 const turn=steadySight(steady,aim(.1),400);
 assert.ok(turn.x<next.x&&turn.x>next.x-.05);
 const frames=[start];
 for(let t=16;t<900;t+=16)frames.push(steadySight(frames.at(-1),aim(t<224?.7:.15),t));
 for(let i=14;i<frames.length;i++){
   const a=frames[i-14].x,b=frames[i-7].x,c=frames[i].x;
   assert.ok((c-b)*(b-a)>=0||Math.min(Math.abs(c-b),Math.abs(b-a))<=.01);
 }
 assert.ok(frames.at(-1).x<start.x);
 assert.ok(steadySight(next,{...aim(.1),scenic:false},200).x<next.x);
});
test('clipped or uncertain sets cannot build up alignment time',()=>{
 const set=arrangement(collect([a,b]));
 let last=null;
 function step(t,props={}){
   last=lockScene(last,input({...set,...props}),frame(),t);
   return last.plan.aligned;
 }
 for(let t=0;t<=1000;t+=100)assert.equal(step(t,{uncertain:true}),false);
 assert.equal(step(1100),false);
 assert.equal(step(1500,{clipped:true}),false);
 for(let t=1600;t<2500;t+=100)assert.equal(step(t),false);
 assert.equal(step(2500),true);
 assert.equal(step(2600,{uncertain:true}),false);
});
test('strict footage audit rejects a single miss, reversal or text bounce',()=>{
 const row={id:'test',calls:1,taps:0,signatureCount:50,n:50,shown:48,pairs:41,
   fine:{pairs:132,jumps:0,relocations:0},jumps:0,relocations:0,expected:true,travel:.08,
   multi:43,personMode:0,reverse:0,backs:0,snapshots:[{match:true},{match:true},{match:true}]};
 validateRelease(row);
 for(const field of ['personMode','reverse','backs'])assert.throws(()=>validateRelease({...row,[field]:1}));
 row.snapshots[2].match=false;
 assert.throws(()=>validateRelease(row),/missed pair/);
});
test('a weak frame-wide desktop box cannot count as a recognized item',()=>{
 const group=updateTable(null,frame(),150,[detected('book',.5,.5,.95,.90,.36)]);
 assert.equal(group.items.length,0);
 assert.ok(group.target?.members.every(o=>o.label==='region'));
 assert.ok(group.target.noZoom);
});
test('a nearby textured region needs independent edges and cannot authorize zoom or alignment',()=>{
 const background={...frame(),tone:new Uint8Array(12000).fill(180)};
 const items=collect([a]);
 assert.equal(separateDetail(background,items),null);
 const detail=separateDetail(frame(),items);
 assert.ok(detail&&detail.x>.5&&detail.y>.45);
 const point=arrangement([...items,detail]);
 const first=lockScene(null,input(point),frame(),100);
 const next=lockScene(first,input(point),frame(),620);
 assert.equal(next.plan.factor,1);
 assert.equal(next.plan.aligned,false);
});
test('a vertical pair or four peripheral dishes do not exclude an independent serving dish',()=>{
 const f=frame();
 f.tone=f.tone.map((_,i)=>Math.hypot(i%100-25,Math.floor(i/100)-62)<16?42:148);
 const table=detected('dining table',.5,.5,.98,.98);
 const cup=(x,y)=>detected('cup',x,y,.13,.13);
 for(const dishes of [[cup(.5,.4),cup(.55,.76)],[cup(.14,.91),cup(.52,.88),cup(.87,.91),cup(.88,.17)]]){
   const group=updateTable(null,f,0,[table,...dishes]).target;
   assert.ok(group.members.some(o=>o.label==='region'&&Math.hypot(o.x-.25,o.y-.52)<.12));
   assert.ok(group.uncertain&&group.noZoom);
 }
});
test('a new prop group supersedes texture and a false table horizon',()=>{
 const wide={type:'Scenery',x:.3,y:.52,w:.86,h:.86,region:true};
 const before=lockScene(null,input(wide),frame(),100);
 const group=arrangement(collect([a,b]));
 const after=lockScene(before,input(group),frame(),400);
 assert.equal(after.plan.point.type,'Table setting');assert.equal(after.plan.leveling,false);
 const cut=arrangement(collect([detected('cup',.08,.41),b]));
 assert.equal(planScene(input(cut)).zoom,1);
 assert.equal(tableCue(cut),'Raise the phone to fit the spread.');
});
test('glare, shadows and positioning prompts have German and Korean copy',()=>{
 const members=collect([a,b]),f=frame();
 f.tone=f.tone.map(v=>v===202?255:v);
 const glare=inspectSurface(f,members).warning;
 assert.match(glare,/glare/);
 f.tone=f.tone.map(v=>v===255?0:v);
 const shadow=inspectSurface(f,members).warning;
 assert.match(shadow,/light/);
 for(const msg of [glare,shadow,tableCue(arrangement(members)),'Framing compared','Frame the set. Match the dot to the ring.']){
   for(const lang of ['ko','de'])assert.notEqual(translateText(msg,lang),msg);
 }
});
test('burst scores use the frozen shot and fall back when observations are missing',()=>{
 const ref={frame:frame(),members:collect([a,b])};
 const q=compositionQuality(ref,frame());
 assert.ok(q.score>.8);
 assert.equal(compositionQuality(ref,{...frame(),tone:new Uint8Array(12000)}),null);
 const shots=[100,90,88].map((sharpness,i)=>({quality:{sharpness,motion:0,eyes:'unknown',framing:{score:i===1?.93:.4}}}));
 assert.equal(chooseBest(shots),1);
 delete shots[2].quality.framing;
 assert.equal(chooseBest(shots),0);
});
test('no UI, lost shapes or a single repeated detection cannot pass the video audit',()=>{
 const r={shown:true,text:'align',phase:'aim',dot:[.6,.5],ring:[.5,.5],subjects:[['cup',.3,.3,.2,.2,'model',false]]};
 const zones=[[.1,.1,.4,.4],[.6,.6,.75,.75]];
 assert.equal(checkPair(r,zones),false);
 r.subjects.push(['cake',.7,.7,.13,.14,'track',true]);
 assert.equal(checkPair(r,zones),false);
 r.subjects[1][6]=false;assert.ok(checkPair(r,zones));
 const d={readings:Array.from({length:50},(_,i)=>({...r,shown:false,t:i*100,signature:i})),detail:[],taps:0,calls:1};
 assert.throws(()=>validate(scoreObjects(d,{id:'a',duration:5,pairs:[zones]})),/coverage/);
});
