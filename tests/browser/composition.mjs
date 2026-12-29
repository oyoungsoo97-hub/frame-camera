import {fileURLToPath} from 'node:url';
import {chromium,webkit} from 'playwright';
import {writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const url=process.env.FRAME_TEST_URL,out=process.env.FRAME_TEST_OUTPUT;
const engine=process.env.FRAME_WEBKIT==='1'?webkit:chromium;
const browser=await engine.launch({headless:true});
const ctx=await browser.newContext({locale:'ko-KR',viewport:{width:393,height:852},serviceWorkers:'block'});
const fixture=id=>fileURLToPath(new URL('../fixtures/scene/stuttgart-'+id+'.jpg',import.meta.url));
await ctx.route('**/__fixture__/skyline.jpg',route=>route.fulfill({path:fixture('view'),contentType:'image/jpeg'}));
await ctx.addInitScript(()=>{
  window.cameraCalls=0;
  navigator.mediaDevices.getUserMedia=async()=>{
    window.cameraCalls++;
    const c=document.createElement('canvas');c.width=1080;c.height=1440;
    const staged=!!(window.room||window.sceneProbe);
    const surface=staged?document.createElement('canvas'):c;
    surface.width=c.width;surface.height=c.height;
    const g=surface.getContext('2d',{willReadFrequently:staged});
    const output=staged&&c.getContext('2d',{willReadFrequently:true});
    window.frameCanvasFixture=c;
    const skyline=new Image();skyline.src=new URL('__fixture__/skyline.jpg',location.href);await skyline.decode();
    // Pan a 3:4 camera window across the real Stuttgart cityscape.
    function draw(){
      if(window.room){
        // The extra light competes with the original high-contrast shapes
        // while the camera is being aimed. No private images are needed.
        const {x,y}=window.room;
        g.fillStyle='#181818';g.fillRect(0,0,c.width,c.height);
        for(const [a,b,w,h,v] of [[11,25,33,65,58],[27,64,17,53,98],[19,121,45,20,47],
          [41,19,16,75,38],[77,65,25,8,51]]){
          g.fillStyle='rgb('+v+','+v+','+v+')';
          g.fillRect(Math.round(a*8-x*c.width),Math.round(b*8-y*c.height),w*8,h*8);
        }
        if(x<-.06){g.fillStyle='#787878';g.fillRect(892,900,130,248);}
      }else if(window.textScene){
        // A document with repeating short rows and a drifting bright cursor.
        // No real recording or device contents are included in the fixture.
        g.fillStyle='#b8babd';g.fillRect(0,0,1080,1440);
        g.fillStyle='#75777b';
        for(let y=90;y<1350;y+=44)for(let x=112;x<950-(y%7)*64;x+=27)
          g.fillRect(x,y,10,15);
        g.fillStyle='#15171a';
        g.fillRect(window.textScene++%2?184:828,594,15,20);
      }else g.drawImage(skyline,window.panX??560,0,1440,1920,0,0,1080,1440);
      // Submit a complete frame when switching between image and vector
      // sources. A running WebKit clock is not proof of fresh pixels.
      if(staged)output.putImageData(g.getImageData(0,0,c.width,c.height),0,0);
    }
    draw();
    const stream=c.captureStream(10);
    if(staged){
      const track=stream.getVideoTracks()[0];
      window.renderRoom=()=>{draw();track.requestFrame?.();};
    }
    const clock=setInterval(window.renderRoom??draw,100);
    stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(clock),{once:true});
    return stream;
  };
});
const page=await ctx.newPage(),errors=[],passes=[];
page.setDefaultTimeout(12500);page.on('pageerror',e=>errors.push(e.message));
const pass=name=>{console.log('PASS',name);passes.push(name);};
const loc=s=>page.locator(s),click=s=>loc(s).click(),visible=s=>loc(s).waitFor({state:'visible'});
const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
const waitImage=async()=>page.waitForFunction(()=>{const i=document.querySelector('#capturedPreview');return i.complete&&i.naturalWidth>0;});
async function axe(){
  if(!await page.evaluate(()=>!!window.axe))await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
  const result=await page.evaluate(async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
  assert.deepEqual(result,[]);
}
try{
  // Stall every model. The real live guide must still run from pixels.
  const cold=await ctx.newPage();
  await cold.addInitScript(()=>{
    window.sceneProbe=true;
    window.Worker=class{postMessage(){}terminate(){}};
    window.firstFrameTimes={};
    const o=new MutationObserver(()=>{
      const photo=document.querySelector('#viewfinder');
      if(!photo||document.body?.dataset.cameraMode!=='camera')return;
      const t=window.firstFrameTimes;
      t.video??=performance.now();
      if(document.querySelector('#compositionChip')?.hidden===false){
        t.cue=performance.now();t.tracking=photo.dataset.trackingFrame;o.disconnect();
      }
    });
    o.observe(document,{subtree:true,attributes:true,childList:true});
  });
  await cold.goto(url);await cold.waitForSelector('body[data-camera-mode=camera] #compositionChip',{timeout:15000});
  const times=await cold.evaluate(()=>window.firstFrameTimes);
  assert.equal(times.tracking,'0');assert.ok(times.cue-times.video<400,JSON.stringify(times));
  assert.equal(await cold.evaluate(()=>window.cameraCalls),1);
  assert.equal(await cold.locator('dialog[open],#quickCity,#cityDialog').count(),0);
  assert.ok(await cold.locator('#shutter').isEnabled());
  console.log('Mock stream, blocked workers',times);
  pass('First live scenic cue and shutter work even with both models pending');
  const switchScene=async text=>{
    await cold.evaluate(text=>{window.textScene=+text;window.renderRoom();},text);
    await cold.waitForFunction(text=>{
      const video=document.querySelector('video');
      const c=document.createElement('canvas');c.width=16;c.height=12;
      const p=c.getContext('2d',{willReadFrequently:true});p.drawImage(video,0,0,16,12);
      const data=p.getImageData(0,0,16,12).data;
      return [0,15,176,191].every(i=>Math.abs(data[i*4+1]-186)<8)===text;
    },text,{timeout:5000});
  };
  await switchScene(true);
  await cold.waitForSelector('#viewfinder[data-phase=select]');
  const ambiguous=await cold.evaluate(async()=>{
    const readings=[];
    for(let i=0;i<16;i++){
      await new Promise(resolve=>setTimeout(resolve,100));
      readings.push([document.querySelector('#tipTitle').innerText,
        document.querySelectorAll('#compositionMarks > *,#sceneGuide path').length,
        document.querySelector('#compositionChip').hidden,!document.querySelector('#shutter').disabled]);
    }
    return readings;
  });
  for(const sample of ambiguous)assert.deepEqual(sample,['탭해서 피사체 선택',0,true,true]);
  await switchScene(false);
  await cold.waitForSelector('#viewfinder[data-phase=aim] [data-aim=point]');
  assert.equal(await cold.evaluate(()=>window.cameraCalls),1);
  pass('Ambiguous text stays quiet with shutter available, then a clear skyline reacquires automatically');
  // Observe real SVG positions through the transition. A hidden or frozen
  // reticle must fail this test even if it registers no jumps.
  const trace=await cold.evaluate(async()=>{
    const list=[],f=document.querySelector('#viewfinder');
    for(let i=0;i<32;i++){
      window.panX=560+Math.sin(i*1.7)*7+Math.min(96,Math.max(0,i-10)*10);
      await new Promise(resolve=>setTimeout(resolve,100));
      const dot=f.querySelector('[data-aim=point]'),ring=f.querySelector('[data-aim=center]');
      const a=dot?.getBoundingClientRect(),b=ring?.getBoundingClientRect(),r=f.getBoundingClientRect();
      list.push(f.dataset.phase==='aim'&&a?.width&&b?.width?
        [(a.x+a.width/2-r.x)/r.width,(a.y+a.height/2-r.y)/r.height]:null);
    }
    return list;
  });
  assert.ok(trace.every(Boolean),JSON.stringify(trace));
  assert.ok(trace[0][0]-trace.at(-1)[0]>.035,JSON.stringify(trace));
  for(let i=1;i<trace.length;i++)assert.ok(Math.hypot(trace[i][0]-trace[i-1][0],trace[i][1]-trace[i-1][1])<.055,JSON.stringify(trace));
  pass('No taps: the visible city guide rides out shake and follows a deliberate pan');
  await cold.close();
  // Start without any marker left from the previous skyline.
  const indoor=await ctx.newPage();
  await indoor.addInitScript(()=>{
    window.room={x:0,y:0};
    window.Worker=class{postMessage(){}terminate(){}};
  });
  await indoor.goto(url);
  await indoor.waitForSelector('#viewfinder[data-phase=aim] [data-aim=point]');
  const follow=await indoor.evaluate(async()=>{
    const f=document.querySelector('#viewfinder'),r=f.getBoundingClientRect();
    const sample=sel=>f.querySelector(sel)?.getBoundingClientRect();
    const hold=()=>!!sample('[data-aligned]')&&f.dataset.phase==='finish';
    const wait=()=>new Promise(resolve=>setTimeout(resolve,100));
    const video=document.querySelector('#video');
    const strip=document.createElement('canvas');
    strip.width=270;strip.height=1;
    const pixels=strip.getContext('2d',{willReadFrequently:true});
    // Measure the edge of the first rectangle in the actual preview.
    // This checks input delivery only. The guide still supplies every move.
    const applied=()=>{
      pixels.drawImage(video,0,320,1080,4,0,0,270,1);
      const data=pixels.getImageData(0,0,270,1).data;
      for(let x=0;x<270;x++)if(data[x*4+1]>40)
        return Math.abs((88-x*4)/1080-window.room.x)<.007;
      return false;
    };
    const offsets=[];
    let consecutive=0,stale=0,delivered=0;
    for(let i=0;i<60&&consecutive<10;i++){
      await wait();
      const fresh=applied();
      consecutive=hold()&&fresh?consecutive+1:0;
      if(!fresh){stale++;continue;}
      delivered++;
      const a=sample('[data-aim=point]'),b=sample('[data-aim=center]');
      if(!a?.width||!b?.width)continue;
      const dx=(a.x+a.width/2-b.x-b.width/2)/r.width;
      const dy=(a.y+a.height/2-b.y-b.height/2)/r.height;
      const distance=Math.hypot(dx,dy);
      offsets.push(distance);
      // The simulated photographer sees only the rendered markers.
      if(distance>.021){
        const fraction=Math.min(.29,.02/distance);
        window.room.x+=dx*fraction;window.room.y+=dy*fraction;
        window.renderRoom();
      }
    }
    const {x,y}=window.room;
    for(let i=0;i<6;i++){
      window.room.x=x+(i%2?.005:-.005);window.renderRoom();await wait();
      if(!hold())return {consecutive,offsets,x,y,steady:false,stale,delivered};
    }
    window.room.x=x+.11;window.renderRoom();
    return {consecutive,offsets,x,y,steady:true,stale,delivered};
  });
  if(process.env.GITHUB_ACTIONS==='true'&&(follow.consecutive!==10||!follow.steady))
    console.error('::error file=tests/browser/composition.mjs,title=Indoor framing::'+
      'delivered='+follow.delivered+' stale='+follow.stale+' samples='+follow.offsets.length+
      ' consecutive='+follow.consecutive+' held='+follow.steady);
  assert.ok(follow.offsets.length>4&&follow.offsets[0]>.12&&follow.x<-.12,JSON.stringify(follow));
  assert.equal(follow.consecutive,10,JSON.stringify(follow));
  assert.ok(follow.steady);
  await indoor.waitForSelector('#viewfinder[data-phase=aim] [data-aim=point]',{timeout:2500});
  assert.equal(await indoor.evaluate(()=>window.cameraCalls),1);
  pass('Following the visible dot reaches a sustained check, resists drift and releases on a real pan');
  await indoor.close();
  await page.goto(url);await visible('body[data-camera-mode=camera] #compositionChip');
  await page.waitForFunction(()=>Number(document.querySelector('#viewfinder').dataset.trackingFrame)>0);
  assert.equal(await page.evaluate(()=>window.cameraCalls),1);
  pass('Normal link enters the camera once, with tracking and automatic scenery guidance');
  await visible('#viewfinder[data-phase=aim] [data-aim=center]');
  const frame=await loc('#viewfinder').boundingBox();
  const ring=await loc('[data-aim=center]').boundingBox();
  assert.ok(Math.abs((ring.x+ring.width/2)-(frame.x+frame.width/2))<1);
  assert.ok(Math.abs((ring.y+ring.height/2)-(frame.y+frame.height/2))<1);
  // The skyline may have reached the directional phase before the host
  // gets a turn. Sample related fields together so a live update cannot
  // mix the title from one frame with the arrow from the next.
  const skylineCue=await page.evaluate(()=>({
    title:document.querySelector('#tipTitle').innerText.trim(),
    arrow:document.querySelector('#tipIcon').textContent.trim(),
    arrowVisible:document.querySelector('#tipIcon').getBoundingClientRect().width>0,
    detail:document.querySelector('#tipDetail').textContent.trim(),
    phase:document.querySelector('#viewfinder').dataset.phase
  }));
  const matchDot='파란 점을 가운데 원에 맞추세요.';
  const directions=new Map([
    ['카메라를 왼쪽으로 돌리세요.','←'],['카메라를 오른쪽으로 돌리세요.','→'],
    ['카메라를 위로 기울이세요.','↑'],['카메라를 아래로 기울이세요.','↓']
  ]);
  assert.equal(skylineCue.phase,'aim');
  if(directions.has(skylineCue.title)){
    assert.equal(skylineCue.arrow,directions.get(skylineCue.title));
    assert.ok(skylineCue.arrowVisible);
    assert.equal(skylineCue.detail,matchDot);
  }else assert.equal(skylineCue.title,matchDot);
  const title=await loc('#finderTip').boundingBox(),zoom=await loc('#compositionChip').boundingBox();
  assert.ok(title.y+title.height<ring.y&&zoom.y>ring.y+ring.height);
  assert.equal(await loc('#compositionChip').getAttribute('data-apply'),'false');
  assert.equal(await loc('#sceneGuide path').count(),0);
  pass('One Korean cue, fixed center ring and separate zoom control with no competing horizon');
  await shot('scene');
  const box=await loc('#viewfinder').boundingBox();
  const tap=async(x,y)=>loc('#viewfinder').click({position:{x:box.width*x,y:box.height*y}});
  await tap(.246,.496);
  await visible('#compositionMarks circle[stroke-dasharray]');
  await page.mouse.move(box.x+box.width*.73,box.y+box.height*.52);
  await page.mouse.down();await page.mouse.move(box.x+box.width*.4,box.y+box.height*.52,{steps:5});await page.mouse.up();
  await page.waitForFunction(()=>document.querySelector('[data-look=classic]').getAttribute('aria-pressed')==='true'||document.querySelector('#compositionChip').innerText.includes('클래식'));
  await shot('pan');assert.equal(await loc('#viewfinder').getAttribute('data-capture-zoom'),'1');
  pass('Tap locks a subject, swipe changes framing, camera zoom remains untouched');
  await click('#photoMode');await click('#quickComposition');await visible('#compositionDialog');
  await click('[data-look=minimal]');await visible('#compositionCompare');
  assert.match(await loc('#compositionTitle').innerText(),/풍경/);
  assert.equal(await loc('#compositionLooks button').count(),6);
  await axe();await shot('compare');await click('#compositionApply');
  assert.equal(await loc('#viewfinder').getAttribute('data-capture-zoom'),'1');
  pass('Korean comparison sheet, accessible alternatives, off-center zoom blocked');
  await page.evaluate(()=>window.panX=200);
  await page.waitForTimeout(600);await tap(.5,.498);
  await visible('#compositionChip[data-apply=true]');
  await visible('#viewfinder[data-phase=zoom] [data-aligned=true]');
  assert.equal(await loc('#compositionMarks [data-aim]').count(),0);
  assert.equal(await loc('#toast').isVisible(),false);
  assert.match(await loc('#tipTitle').innerText(),/줌/);
  pass('Alignment replaces the target with a check and only then enables zoom');
  await shot('aligned');await click('#compositionChip');
  await visible('#viewfinder[data-capture-zoom="1.5"]');
  assert.equal(await loc('#lensQuick [data-capture-zoom]').count(),4);
  await click('#shutter');await visible('#photoDialog');await visible('#rawBtn');await waitImage();
  const width=()=>loc('#capturedPreview').evaluate(i=>i.naturalWidth);
  const cropped=await width();assert.equal(cropped,720);
  await click('#frameReview summary');await visible('#reviewCanvas');await shot('review');
  await click('#rawBtn');await waitImage();assert.equal(await width(),1080);
  await visible('#reviewCanvas');assert.ok((await loc('#reviewText').innerText()).length>4);
  await click('#gradedBtn');await waitImage();assert.equal(await width(),cropped);
  pass('Aligned 1.5x digital capture keeps a wider frame, with review for both versions');
  await click('#photoDialog .close-dialog');
  await page.evaluate(()=>window.panX=560);await page.waitForTimeout(400);
  const source=await page.evaluate(()=>window.frameCanvasFixture.toDataURL('image/png').split(',')[1]);
  await loc('#fileInput').setInputFiles({name:'stuttgart.png',mimeType:'image/png',buffer:Buffer.from(source,'base64')});
  await visible('body[data-camera-mode=upload] #compositionChip');await tap(.23,.495);
  await click('#compositionChip');await click('[data-look=classic]');await visible('#compositionCompare');await shot('import');
  await click('#compositionApply');await visible('#photoDialog');await visible('#rawBtn');await waitImage();
  assert.equal(await width(),720);
  const error=await loc('#capturedPreview').evaluate(i=>{
    const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;
    const ctx=c.getContext('2d');
    ctx.drawImage(i,0,0);const data=ctx.getImageData(0,0,c.width,c.height).data;
    const im=document.querySelector('#sampleImage');
    let best=Infinity;
    for(let y=224;y<=244;y++){
      ctx.drawImage(im,0,y,720,960,0,0,720,960);
      const ref=ctx.getImageData(0,0,c.width,c.height).data;
      let total=0;for(let j=0;j<data.length;j+=52)total+=Math.abs(data[j]-ref[j]);
      best=Math.min(best,total*52/data.length);
    }
    return best;
  });
  assert.ok(error<9,'Saved source-space crop error: '+error);
  await click('#rawBtn');await waitImage();assert.equal(await width(),1080);
  pass('Off-center saved import matches source pixels, unmodified original retained');
  await click('#photoDialog .close-dialog');
  for(const [id,title] of [['view','높은 건축물'],['square','넓은 피사체'],['night','야경']]){
    await loc('#fileInput').setInputFiles(fixture(id));
    await visible('body[data-camera-mode=upload] #compositionChip');
    await page.waitForTimeout(600);await shot('stuttgart-'+id);
    await click('#compositionChip');await visible('#compositionDialog');
    await page.waitForFunction(title=>document.querySelector('#compositionSummary').innerText===title,title);
    assert.equal(await loc('[data-look=auto]').getAttribute('aria-pressed'),'true');
    await shot('compare-'+id);
    assert.equal(await loc('#skeleton line').count(),0);
    if(id==='square'){
      assert.ok(await loc('#compositionCompare').isHidden());
      await click('#compositionApply');
    }else{
      await visible('#compositionCompare');
      assert.match(await loc('#compositionAfterLabel').innerText(),id==='night'?/1[.,]3/:/1[.,]4/);
      await click('#compositionApply');await visible('#photoDialog');await waitImage();
      assert.equal(await width(),id==='night'?1108:1029);
      assert.ok(await loc('#sourceNotice').isVisible());
      assert.doesNotMatch(await loc('#photoQuality').innerText(),/눈 상태|Eye check/);
      await click('#frameReview summary');await visible('#reviewCanvas');await shot('saved-'+id);
      await click('#rawBtn');await waitImage();assert.equal(await width(),id==='night'?1440:2560);
      await click('#photoDialog .close-dialog');
    }
    pass('Real scene fixture: '+id+' — '+title);
  }
  await page.reload();await visible('body[data-camera-mode=camera] #shutter');
  pass('Return directly to the live camera on reload');
  // The exercise below intentionally loads another copy of MediaPipe.
  // On WebKit without worker WebGL, running the QA detector in the live
  // camera document races the pose loader for window.ModuleFactory.
  // Keep the live page visible, but isolate this probe in its own realm.
  await page.route('**/detector-qa.html',route=>route.fulfill({
    contentType:'text/html',body:'<!doctype html><title>Detector QA</title>'
  }));
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const frame=document.createElement('iframe');
    frame.name='detector-qa';frame.hidden=true;
    frame.onload=()=>resolve();frame.onerror=()=>reject(Error('Detector QA frame failed'));
    frame.src='./detector-qa.html';document.body.append(frame);
  }));
  const detection=await page.frame({name:'detector-qa'}).evaluate(async()=>{
    const img=new Image();img.src='./assets/demo-portrait.jpg';await img.decode();
    const c=document.createElement('canvas');c.width=300;c.height=400;c.getContext('2d').drawImage(img,0,0,300,400);
    const bitmap=await createImageBitmap(c);
    const result=await new Promise((resolve,reject)=>{
      const w=new Worker('./subject-worker.js?v=34');
      const timer=setTimeout(()=>{w.terminate();reject(Error('worker timeout'));},15000);
      w.onerror=()=>reject(Error('worker load failed'));
      w.onmessage=({data})=>{
        if(data.type==='ready'){w.postMessage({id:1,bitmap},[bitmap]);return;}
        clearTimeout(timer);w.terminate();
        resolve(data);
      };
      w.postMessage({type:'start'});
    });
    if(result.type==='objects')return {worker:true,names:result.detections.map(d=>d.categories[0].categoryName)};
    // Independently verify whether a worker can upload textures. A missing
    // asset, runtime error on capable browsers or empty result must still fail.
    const probe=URL.createObjectURL(new Blob([`onmessage=()=>{
      try{postMessage(!!new OffscreenCanvas(8,8).getContext('webgl2'));}
      catch{postMessage(false);}
    }`],{type:'text/javascript'}));
    const supported=await new Promise((resolve,reject)=>{
      const worker=new Worker(probe);
      worker.onmessage=e=>{worker.terminate();resolve(e.data);};
      worker.onerror=()=>reject(Error('WebGL capability probe failed'));
      worker.postMessage(null);
    });
    URL.revokeObjectURL(probe);
    if(supported||result.type!=='unavailable')throw Error('Detector worker failed: '+JSON.stringify(result));
    // Test the identical weights in a document only on worker-limited engines.
    // Live production guidance keeps using the nonblocking geometric path.
    const api=await import('./vendor/vision_bundle.mjs');
    const vision=await api.FilesetResolver.forVisionTasks(new URL('./vendor/wasm',location.href).href);
    const model=await api.ObjectDetector.createFromOptions(vision,{baseOptions:{
      modelAssetPath:new URL('./vendor/efficientdet_lite0.tflite',location.href).href,delegate:'CPU'
    },runningMode:'IMAGE',scoreThreshold:.48,maxResults:7});
    try{return {worker:false,reason:result.reason,names:model.detect(c).detections.map(d=>d.categories[0].categoryName)};}
    finally{model.close();}
  });
  await page.evaluate(()=>document.querySelector('iframe[name="detector-qa"]').remove());
  const {names}=detection;
  assert.ok(names.includes('person'),JSON.stringify(detection));
  if(!detection.worker){
    assert.equal(process.env.FRAME_WEBKIT,'1','Chromium must support worker detection');
    await visible('body[data-camera-mode=camera] #compositionChip');
    assert.ok(await loc('#shutter').isEnabled());
  }
  pass(detection.worker?'Local EfficientDet worker loads and detects the demo person':
    'Without worker WebGL2: live geometry and shutter stay available, actual model detects a person in document QA');
  assert.deepEqual(errors,[]);
  await writeFile(out+'/report.json',JSON.stringify({passes,errors,names},null,2));
}catch(error){
  await shot('failure');console.log('errors',errors,await page.locator('#compositionChip,#tipTitle,#compositionSummary').allTextContents());throw error;
}finally{await browser.close();}
