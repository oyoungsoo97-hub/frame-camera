import test from 'node:test';
import assert from 'node:assert/strict';
import {faceAnchor,faceOnly,portraitWindow,framingWindow,bridgeDirection} from '../dist/framing.js';
import {closePortrait,visiblePoseCue,planFrame} from '../dist/auto-guide.js';
import {analyzePose} from '../dist/coach.js';
import {analyzeScene} from '../dist/photo-analysis.js';
import {liftShadows,retryInShadow} from '../dist/pose-runner.js';

const dot=(x,y,visibility=1)=>({x,y,visibility});
function body(){
  const p=Array.from({length:33},()=>dot(.5,.5,0));
  for (const [i,x,y] of [[0,.5,.28],[2,.475,.25],[5,.525,.25],[7,.44,.255],[8,.56,.255],
    [11,.38,.35],[12,.62,.35],[13,.35,.47],[14,.65,.47],[15,.35,.62],[16,.65,.62],
    [23,.42,.6],[24,.58,.6],[25,.42,.74],[26,.58,.74],[27,.42,.88],[28,.58,.88]])
    p[i]=dot(x,y);
  return p;
}
const plan={targetX:.5,style:'travel',crop:'standing'};
const waist={...plan,crop:'waist',style:'portrait'};

test('a close face with one shoulder is a manual portrait, never a metric or auto match',()=>{
  const p=body();
  p[2]=dot(.41,.34);p[5]=dot(.59,.34);p[0]=dot(.5,.41);
  p[7]=dot(.32,.35);p[8]=dot(.68,.35);
  p[11]=dot(-.12,.65);p[12]=dot(.86,.65);p[23].visibility=p[24].visibility=0;
  assert.ok(faceOnly(p));
  assert.equal(planFrame(null,p,{},0).crop,'close');
  const cue=closePortrait(p);
  assert.equal(cue.ready,false);assert.equal(cue.metric,null);assert.equal(cue.portraitOnly,true);
  p[2].visibility=.4;
  assert.equal(faceOnly(p),false);assert.equal(closePortrait(p),null);
  assert.equal(planFrame(null,p,{},100),null);
  p[2]=dot(.45,.82);
  assert.equal(faceAnchor(p),null);
});
test('a visible profile has lead room on both sides, including mirror projection',()=>{
  for(const sign of [-1,1]){
    const p=body();p[0].x+=sign*.055;
    const a=faceAnchor(p);assert.equal(a.side,sign);
    assert.ok(portraitWindow(p,.75).dx*sign<0);
    const f=framingWindow(p,{...plan,targetX:.5+sign*.17},.75);
    assert.ok((f.targetX-f.center)*sign<0);
  }
  assert.equal(framingWindow(body(),plan,0),null);
  assert.equal(framingWindow(null,plan,.75),null);
});
test('both bent knees preserve side room even when ankles and one knee are uncertain',()=>{
  const p=body();
  p[25]=dot(.15,.60);p[26]=dot(.17,.61,.52);
  p[27].visibility=p[28].visibility=0;
  p[15]=dot(.38,.13);p[16]=dot(.48,.16);
  const f=framingWindow(p,waist,.75);
  assert.ok(f.protectedPose);assert.notEqual(f.scale,'closer');
  assert.ok(f.targetX-f.center>.1);
  const cue=visiblePoseCue({ready:true,kind:'ready',metrics:[{label:'Pose'}]},p,'hands',true);
  assert.equal(cue.kind,'framed');assert.equal(cue.ready,false);assert.deepEqual(cue.metrics,[]);
});
test('an intentional wide arm pose is kept and lateral movement cannot crop visible fingers',()=>{
  for(const w of [.5625,.75,1,1.33])for(let n=0;n<41;n++){
    const p=body();
    p[15]=dot(.09,.32);p[16]=dot(.91,.34);
    const f=framingWindow(p,{...plan,targetX:.3+n/100},w);
    assert.ok(f.protectedPose);
    assert.equal(f.scale,null);
    assert.ok(.09+f.targetX-f.center>=.072-1e-6);
    assert.ok(.91+f.targetX-f.center<=.928+1e-6);
    assert.equal(f.dy,0);
  }
});
test('a spread-arm pose keeps the vertical correction when shoes wobble on the edge',()=>{
  const p=body();p[15]=dot(.09,.32);p[16]=dot(.91,.34);
  for(const height of [.953,.957,.951,.96,.954]){
    p[27].y=p[28].y=height;
    const f=framingWindow(p,plan,.75);
    assert.ok(f.protectedPose);
    assert.ok(f.dy<0);
    assert.ok(f.extent+f.dy<=.931);
  }
});
test('center the subject before approaching, and leave the manual target unchanged',()=>{
  const p=body().map(({x,y,visibility})=>dot(.71+.55*(x-.5),.54+.55*(y-.55),visibility));
  const f=framingWindow(p,plan,.75);
  assert.equal(f.scale,null);
  assert.equal(analyzePose(p,'travel','relax',null,{framing:f}).kind,'position');
  const regular=analyzePose(p,'travel','relax',.71);
  for(const pt of p)pt.x-=.21;
  assert.equal(framingWindow(p,plan,.75).scale,'closer');
  assert.equal(regular.adjustments.lateral.aligned,true);
  p[16].visibility=0;
  assert.notEqual(framingWindow(p,waist,.75).scale,'closer');
});
test('an intermittent loss can keep direction text only, and cannot retain readiness or scale',()=>{
  const raw={kind:'scene',ready:false,detected:false};
  const prev={kind:'pan',arrow:'←',instruction:'Pan left.',guideOffset:{x:.16,y:0}};
  const r=bridgeDirection(raw,prev,195);
  assert.equal(r.instruction,'Pan left.');assert.equal(r.detected,false);
  assert.equal(r.guideOffset,undefined);assert.equal(r.ready,false);
  for(const c of [{...prev,ready:true},{...prev,metric:{}},{...prev,kind:'pose'},{...prev,kind:'distance'}])
    assert.equal(bridgeDirection(raw,c,120),raw);
  for(const age of [-1,260,500,NaN])assert.equal(bridgeDirection(raw,prev,age),raw);
});
test('shadow recovery has a bounded duty cycle, bypasses bright scenes and leaves alpha intact',()=>{
  assert.equal(retryInShadow(55,0,false),false);
  assert.equal(retryInShadow(55,2,false),true);
  assert.equal(retryInShadow(55,1,false,5),true);
  assert.equal(retryInShadow(85,0,true),true);
  assert.equal(retryInShadow(140,2,true),false);
  assert.equal(retryInShadow(12,2,false),false);
  assert.equal(retryInShadow(null,2,false),false);
  assert.equal([...Array(20).keys()].filter(i=>retryInShadow(55,i,false)).length,4);
  const data=Uint8ClampedArray.of(0,64,255,37);liftShadows(data);
  assert.deepEqual([...data],[0,128,255,37]);
});
test('backlight requires a large sample with significant near-black clipping',()=>{
  const image={width:100,height:100,data:new Uint8ClampedArray(40000).fill(168)},p=body();
  const paint=value=>{for(let y=21;y<=35;y++)for(let x=43;x<=57;x++)image.data.fill(value,(y*100+x)*4,(y*100+x)*4+3)};
  paint(70);assert.equal(analyzeScene(image,p).lightIssue,false);
  paint(12);assert.equal(analyzeScene(image,p).lightIssue,true);
  p[11].x=.49;p[12].x=.51;
  assert.equal(analyzeScene(image,p).lightIssue,false);
  image.data.fill(16);assert.equal(analyzeScene(image,p).lightIssue,true);
});

test('a lost close-up briefly asks for the face, without a stale target or shutter',()=>{
  const scene={kind:'scene',ready:false,detected:false};
  const match={kind:'portrait',ready:true,guideOffset:{x:.08,y:0}};
  const cue=bridgeDirection(scene,match,420,'close');
  assert.equal(cue.kind,'find');assert.equal(cue.guideOffset,undefined);
  assert.equal(cue.ready,false);assert.equal(cue.detected,false);
  assert.equal(bridgeDirection(scene,match,851,'close'),scene);
  assert.equal(bridgeDirection(scene,match,430,'standing'),scene);
});
test('large lateral corrections in a tall crop precede backing up, without declaring scale aligned',()=>{
  const p=body();
  p[0].y=.12;p[2].y=p[5].y=.1;p[11].y=p[12].y=.21;p[27].y=p[28].y=.97;
  for(const pt of p)pt.x+=.22;
  const framing=framingWindow(p,plan,1);
  assert.equal(framing.scale,'back');assert.equal(framing.panFirst,true);
  const c=analyzePose(p,'full','relax',null,{framing});
  assert.equal(c.kind,'position');assert.equal(c.adjustments.depth.aligned,false);
  for(const pt of p)pt.x-=.22;
  assert.equal(analyzePose(p,'full','relax',null,{framing:framingWindow(p,plan,1)}).kind,'distance');
});
