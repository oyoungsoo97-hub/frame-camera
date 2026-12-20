import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {objectsInFrame,features,selectedSubject,backgroundSide,suggestedZoom,trackPoint,looks,planScene,pixelsInBox,landscapeCue,lookNames,lookReasons} from '../dist/scene-plan.js';
import {analyzeScene} from '../dist/photo-analysis.js';
import {edgeWarning} from '../dist/frame-review.js';
import {translateText} from '../dist/i18n.js';
function sampleScene(x=.22,line=.25,detail=true){
  const w=180,h=240,data=new Uint8ClampedArray(w*h*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const v=j/h<line?205:detail&&Math.abs(i-x*w)<14&&Math.abs(j-.78*h)<9?38:94;
    data.set([v,v,v,255],(j*w+i)*4);
  }
  return {width:w,height:h,data};
}
const subject={type:'Detail',x:.22,y:.78,w:.15,h:.08};
test('offline detector is the expected TFLite asset',async()=>{
  const data=await readFile('dist/vendor/efficientdet_lite0.tflite');
  assert.equal(data.subarray(4,8).toString(),'TFL3');
  assert.equal(createHash('sha256').update(data).digest('hex'),'0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb');
});
test('six geometric fixtures keep the focal point safe and give directional guidance',()=>{
  for(const x of [.22,.75])for(const line of [.25,.5,.625]){
    const image=sampleScene(x,line),scene=analyzeScene(image),f=features(image,scene.horizon);
    assert.ok(Math.abs(scene.horizon.y-line)<.01);
    assert.ok(f.point&&Math.abs(f.point.x-x)<.055&&Math.abs(f.point.y-.78)<.05,JSON.stringify(f.point));
    const p=planScene({scene,profile:f.kind,point:f.point,shortEdge:1440});
    assert.equal(p.style,'cinematic');assert.ok(x<.5?p.dx<0:p.dx>0);
    assert.equal(landscapeCue(p,{}).ready,false);
    assert.ok(Math.abs(p.cy-f.point.y)+f.point.h/2<=p.span*.436);
  }
});
test('flat horizon is not a detected object and a blank wall never requests zoom',()=>{
  const flat=sampleScene(.5,.4,false),scene=analyzeScene(flat),f=features(flat,scene.horizon);
  assert.equal(f.point,null);assert.equal(planScene({scene,point:null,shortEdge:1280}).zoom,1);
  assert.equal(planScene({scene:{},point:null,shortEdge:1280}),null);
  assert.equal(planScene({scene:{lightIssue:true},point:subject,shortEdge:1280}),null);
});
test('framing alternatives are bounded and protect the selected subject in the source crop',()=>{
  for(const look of looks)for(const x of [.08,.32,.5,.72,.92])for(const y of [.08,.38,.76,.95]){
    const p=planScene({scene:{horizon:{y:.44}},point:{...subject,x,y},look,still:true,shortEdge:2160});
    const {box:b}=p;
    assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=1.00001&&b.y+b.height<=1.00001);
    assert.ok(b.x<=x-.075&&b.y<=y-.04&&b.x+b.width>=x+.075&&b.y+b.height>=y+.04);
    assert.deepEqual(pixelsInBox({x:4,y:33,width:900,height:1200},b),
      {x:4+900*b.x,y:33+1200*b.y,width:900*b.width,height:1200*b.height});
  }
});
test('digital quality cap, hardware steps, 0.5x and 4x limits',()=>{
  assert.equal(suggestedZoom(2.2,1,1600,null).zoom,2.2);
  assert.equal(suggestedZoom(2.2,1,1080,null).zoom,1.5);
  assert.equal(suggestedZoom(2.2,1,400,null).zoom,1);
  assert.equal(suggestedZoom(1.7,.5,1200,null).zoom,.5);
  assert.equal(suggestedZoom(2.2,4,2700,null).zoom,4);
  const p=suggestedZoom(2.2,1,640,{min:1,max:8,step:.5},2);
  assert.deepEqual(p,{zoom:2,camera:true,limited:true});
});
test('mirroring changes the pan cue but never substitutes cm or auto shutter',()=>{
  for(const x of [.22,.78]){
    const p=planScene({scene:{},point:{...subject,x,y:.5},look:'classic',shortEdge:1440});
    assert.equal(landscapeCue(p,{}).arrow,x<.5?'←':'→');
    assert.equal(landscapeCue(p,{},true).arrow,x<.5?'→':'←');
    assert.equal(landscapeCue(p,{}).metric,undefined);
  }
  const aligned=planScene({scene:{},point:{...subject,x:.5,y:.5},shortEdge:1440});
  assert.equal(landscapeCue(aligned,{}).ready,false);assert.equal(aligned.aligned,true);
});
test('model categories filter out people, low confidence and clipped boxes',()=>{
  const d=(categoryName,score=.9,x=3)=>({categories:[{categoryName,score}],sw:100,sh:200,boundingBox:{originX:x,originY:120,width:40,height:30}});
  const found=objectsInFrame([d('person'),d('car',.45),d('cat',.9,120),d('boat'),d('bowl'),d('dog'),d('bus')]);
  assert.deepEqual(found.map(p=>p.type),['Boat','Food & drink','Animal','Vehicle']);
  assert.equal(selectedSubject(found,{x:.18,y:.7}).type,'Boat');
  assert.equal(selectedSubject(found,{x:.9,y:.2}).type,'Selected point');
});
test('landmark selection places the subject on the opposite third and rejects overlap',()=>{
  assert.equal(backgroundSide(subject,[{x:.58}]),2/3);
  assert.equal(backgroundSide(subject,[{x:.19}]),null);
  assert.equal(backgroundSide({...subject,x:.89},[{x:.5}]),1/3);
});
test('texture tracking follows movement and rejects a replaced or blank scene',()=>{
  const patch=(dx=0)=>{const a=features(sampleScene());for(let y=70;y<98;y++)for(let x=69;x<100;x++)a.tone[y*a.w+x+dx]=((x*y+23*x+11*y)%131)*1.8;return a;};
  const p={x:83/180,y:84/240,pinned:true};
  assert.equal(trackPoint(patch(),patch(13),p).x,96/180);
  assert.equal(trackPoint(patch(),features(sampleScene()),p),null);
  assert.equal(trackPoint(features(sampleScene()),features(sampleScene()),p),null);
});
test('a pinned detail follows nearby texture through exposure shifts and crossing highlights',()=>{
  const patch=(dx,dy,light)=>{
    const w=135,h=180,tone=new Uint8Array(w*h).fill(117+light);
    for(let y=37;y<95;y++)for(let x=28;x<94;x++){
      tone[(y+dy)*w+x+dx]+=((x*y+y*11+x*23)%49)-24;
    }
    // Cover the central patch so the surrounding texture is needed.
    for(let y=58;y<72;y++)for(let x=54;x<67;x++)tone[y*w+x]=light?240:30;
    return {tone,w,h};
  };
  const p={x:60/135,y:65/180,w:.16,h:.16,pinned:true};
  const before=patch(0,0,0);
  const found=trackPoint(before,patch(3,-2,32),p);
  assert.ok(found&&Math.abs(found.x-63/135)<.001&&Math.abs(found.y-63/180)<.001);
  assert.equal(trackPoint(before,{...before,tone:new Uint8Array(135*180).fill(155)},p),null);
});
test('review reports only visible edge risks and all style names and tips are localized',()=>{
  const p=[];p[16]={x:.998,y:.55,visibility:.2};assert.equal(edgeWarning(p),null);
  p[16].visibility=.95;assert.match(edgeWarning(p),/hands/);
  for(const label of [...lookNames,...Object.values(lookReasons)])assert.notEqual(translateText(label,'ko'),label);
});
test('subpixel averaging, ambiguous reflections and matching independent person boxes',async()=>{
  const {sceneConflict,matchingPerson,halfSample}=await import('../dist/scene-plan.js');
  const f={kind:'Night lights',point:{x:.47,y:.52,type:'Night lights'}};
  const p=[];p[0]={x:.475,y:.69};p[11]={x:.45,y:.76};p[12]={x:.5,y:.76};
  assert.equal(sceneConflict(f,p),true);
  p[11].x=.3;assert.equal(sceneConflict(f,p),false);
  assert.ok(matchingPerson([{categories:[{categoryName:'person',score:.8}],sw:100,sh:100,boundingBox:{originX:22,originY:61,width:48,height:39}}],p));
  assert.equal(matchingPerson([{categories:[{categoryName:'person',score:.8}],sw:100,sh:100,boundingBox:{originX:1,originY:20,width:20,height:30}}],p),false);
  const a=sampleScene();a.data[0]=1;
  const sample=halfSample(a);assert.equal(sample.width,90);assert.equal(sample.height,120);assert.equal(sample.data[0],154);
});
test('a dark featureless frame cannot request a scenic crop, unlike a lit reflection',()=>{
  const scene={brightness:31,lightIssue:true};
  assert.equal(planScene({scene,profile:'Low light',point:subject,shortEdge:1440}),null);
  const p=planScene({scene,profile:'Night lights',point:{type:'Night lights',x:.46,y:.54,w:.29,h:.62},shortEdge:1440,still:true});
  assert.equal(p.zoom,1.3);assert.ok(p.box.y<.23&&p.box.y+p.box.height>.85);
});

import {hasPoseDetail} from '../dist/pose-runner.js';
test('flat camera frames release stale tracks without suppressing low-light color detail',()=>{
  const width=320,height=480,data=new Uint8ClampedArray(width*height*4);
  const image={width,height,data};
  for(let i=0;i<data.length;i+=4)data.set([8+i%5,11,15,255],i);
  assert.equal(hasPoseDetail(image),false);
  for(let y=30;y<60;y++)for(let x=26;x<70;x++)data[(width*y+x)*4+2]=27;
  assert.equal(hasPoseDetail(image),true);
  assert.equal(hasPoseDetail(sampleScene()),true);
});
