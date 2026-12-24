// Real bundled ML, simulated video input. This is not a physical-device camera test.
import {metricFixture} from './metric-fixture.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const isWebKit=process.env.FRAME_WEBKIT==='1';
const out=process.env.FRAME_TEST_OUTPUT||'/tmp/frame-browser-qa';await mkdir(out,{recursive:true});
const base=process.env.FRAME_TEST_URL||'http://127.0.0.1:4182/';
const browser=isWebKit?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
const errors=[],results=[];
async function scenario(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS',name);}catch(e){results.push({name,passed:false,error:e.message});console.log('FAIL',name,e.message);}}
const expect=(value,message)=>{if(!value)throw Error(message);};
async function settings(page,tab){if(!await page.locator('#controlsDialog').isVisible())await page.locator('#optionsBtn').click();await page.locator('[data-settings-tab="'+tab+'"]').click();}
async function closeSettings(page){if(await page.locator('#controlsDialog').isVisible())await page.locator('#controlsDialog .close-dialog').click();}
async function format(page,key){await page.locator('#ratioBtn').click();await page.locator('[data-ratio="'+key+'"]').click();}
async function tracked(page){await page.waitForFunction(()=>Number(document.querySelector('#viewfinder').dataset.trackingFrame)>0,null,{timeout:60000});}
const context=await browser.newContext({serviceWorkers:'block',viewport:{width:393,height:852},locale:'ko-KR'});
await context.addInitScript(()=>{window.__testMediaDevices=navigator.mediaDevices;navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied for test','NotAllowedError');};});
let page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
await scenario('First screen is camera; denied permission has an actionable retry',async()=>{await page.locator('#gateTitle').filter({hasText:'카메라를 켤 준비'}).waitFor();expect(await page.locator('#gateStart').isVisible(),'No retry');expect(!await page.locator('#sampleImage').isVisible(),'Unexpected demo on entry');await page.screenshot({path:out+'/01-camera-permission-ko.png'});});
await scenario('Explicit demo runs the real model and defaults to an uncluttered frame',async()=>{await page.locator('#gateDemo').click();await page.waitForFunction(()=>document.querySelector('#engineLabel').textContent.includes('데모 포즈'),null,{timeout:60000});expect((await page.locator('#previewMode').innerText()).includes('데모'),'Demo not labeled');expect(await page.locator('#skeleton line').count()>0,'Body tracking not enabled by default');expect(!await page.locator('#targetGuide path').count(),'Target pose shown by default');expect(!await page.locator('#movementHud').isVisible(),'Extra HUD shown');expect(!await page.locator('#grid').isVisible(),'Grid shown by default');await page.screenshot({path:out+'/02-demo-ko.png'});});
await scenario('Uncertain-foot fixture rejects centimeter calibration with actionable guidance',async()=>{const uncertain=await context.newPage();await metricFixture(uncertain,{uncertain:true});await uncertain.goto(base);await uncertain.locator('#gateDemo').click();await uncertain.waitForFunction(()=>document.querySelectorAll('#skeleton line').length>0,null,{timeout:60000});await settings(uncertain,'coach');await uncertain.locator('#focusScaleBtn').click();await uncertain.locator('#heightCm').fill('170');await uncertain.locator('#scaleForm button[type=submit]').click();await uncertain.waitForFunction(()=>document.querySelector('#scaleError').textContent.length>0);expect(await uncertain.locator('#scaleDialog').isVisible(),'Unreliable calibration was accepted');await uncertain.close();});
await scenario('Body tracking, pose coaching and target outline are independent; grid is opt-in',async()=>{
 await settings(page,'coach');await page.locator('#poseCoachBtn').click();expect(await page.locator('#skeleton line').count()>0,'Pose toggle hid actual body');expect(await page.locator('#poseGuideBtn').isDisabled(),'Target should be disabled with pose coaching off');
 await page.locator('#poseCoachBtn').click();await page.locator('#poseGuideBtn').click();expect(await page.locator('#targetGuide path').count()>0,'No target pose');await page.locator('#guideBtn').click();expect(!await page.locator('#skeleton line').count(),'Body remains visible');expect(await page.locator('#targetGuide path').count()>0,'Body toggle hid target pose');expect(await page.locator('#poseCoachBtn').getAttribute('aria-pressed')==='true','Body toggle disabled pose coaching');
 await page.locator('#guideBtn').click();await page.locator('#poseGuideBtn').click();await page.screenshot({path:out+'/07-coach-settings-ko.png'});await settings(page,'camera');await page.locator('#gridBtn').click();await page.screenshot({path:out+'/08-camera-settings-ko.png'});await closeSettings(page);expect(await page.locator('#grid').isVisible(),'Grid not enabled');await settings(page,'camera');await page.locator('#gridBtn').click();await closeSettings(page);
});
await scenario('German and English settings and gallery remain accessible',async()=>{for(const lang of ['de','en','ko']){await settings(page,'app');await page.locator('#controlsDialog .language-picker').selectOption(lang);expect(await page.locator('html').getAttribute('lang')===lang,'Wrong language');await closeSettings(page);}await page.locator('#exitFocusBtn').click();await page.locator('#galleryView').waitFor({state:'visible'});await page.locator('#galleryView .back-studio').first().click();expect(await page.locator('#viewfinder').isVisible(),'No camera return');});
await scenario('Every format fits small phones, landscape and tablets without overflow',async()=>{for(const viewport of [{width:320,height:568},{width:852,height:393},{width:768,height:1024},{width:393,height:852}]){await page.setViewportSize(viewport);for(const key of ['portrait','wide','square','full']){await format(page,key);await page.waitForTimeout(120);for(const id of ['viewfinder','shutter','optionsBtn','exitFocusBtn','flipBtn','lensQuick']){const r=await page.locator('#'+id).boundingBox();expect(r&&r.width>=44&&r.height>=44&&r.y>=-1&&r.y+r.height<=viewport.height+1&&r.x>=-1&&r.x+r.width<=viewport.width+1,`${viewport.width} ${key}: ${id} ${JSON.stringify(r)}`);}expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow');}await format(page,'portrait');await page.screenshot({path:out+`/layout-${viewport.width}x${viewport.height}.png`});}});
await scenario('Import from settings returns directly to the photo preview',async()=>{await settings(page,'camera');const choosing=page.waitForEvent('filechooser');await page.locator('#uploadBtn').click();const chooser=await choosing;const photo=await (await page.request.get(new URL('assets/demo-portrait.jpg',base).href)).body();await chooser.setFiles({name:'portrait.jpg',mimeType:'image/jpeg',buffer:photo});await page.waitForFunction(()=>document.body.dataset.cameraMode==='upload');expect(!await page.locator('#controlsDialog').isVisible(),'Settings cover imported photo');expect(await page.locator('#previewMode').isVisible(),'Imported photo not labeled');});
await context.close();
const live=await browser.newContext({serviceWorkers:'block',viewport:{width:393,height:852},locale:'en-US'});
await live.addInitScript(()=>{
 window.__cameraRequests=0;window.__testStreams=[];window.__blankScene=false;
 // A strong reference prevents WebKit from discarding its JS wrapper/override.
 window.__testMediaDevices=navigator.mediaDevices;navigator.mediaDevices.getUserMedia=async()=>{
  window.__cameraRequests++;
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=1024;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const img=new Image();img.src=new URL('assets/demo-portrait.jpg',location.href);await img.decode();
  // Produce complete CPU frames on a single clock. Switching an accelerated
  // image canvas to fillRect (or resizing the live source) can leave Linux
  // WebKit sending the old portrait while video.currentTime still advances.
  const frames=['#809ba1','#839ea4','#cbcbc9','#efefed'].map((color,index)=>{
   if(index>=2)ctx.drawImage(img,0,0,canvas.width,canvas.height);
   ctx.fillStyle=color;
   ctx.fillRect(0,0,index<2?canvas.width:16,index<2?canvas.height:16);
   return ctx.getImageData(0,0,canvas.width,canvas.height);
  });
  let frame=0,track;
  const draw=()=>{
   frame++;
   ctx.putImageData(frames[(window.__blankScene?0:2)+frame%2],0,0);
  };
  window.__videoSample=()=>{
   const sample=document.createElement('canvas');sample.width=24;sample.height=32;
   const g=sample.getContext('2d');g.drawImage(document.querySelector('#video'),0,0,24,32);
   const v=g.getImageData(0,0,24,32).data.filter((_,i)=>i%4===1);
   return {spread:Math.max(...v)-Math.min(...v),green:v[300]};
  };
  draw();const stream=canvas.captureStream(10);window.__testStreams.push(stream);
  track=stream.getVideoTracks()[0];
  const timer=setInterval(draw,100);
  window.__changeScene=blank=>{
   window.__blankScene=blank;
   draw();
   return ctx.getImageData(200,200,1,1).data[1];
  };
  window.__sameTrack=()=>document.querySelector('#video').srcObject?.getVideoTracks()[0]===track;
  stream.getTracks()[0].addEventListener('ended',()=>clearInterval(timer));return stream;
 };
});
page=await live.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
await scenario('Camera auto-starts without a Start tap',async()=>{
 try{
  await page.waitForFunction(()=>document.body.dataset.cameraMode==='camera');
  expect(await page.evaluate(()=>window.__cameraRequests)===1,'Wrong request count');
 }catch(error){
  // Distinguish an inactive canvas track from a startup or playback error.
  // Report state only, never camera pixels, labels or device identifiers.
  console.log('Camera startup',await page.evaluate(()=>{
   const video=document.querySelector('#video');
   return {mode:document.body.dataset.cameraMode,visibility:document.visibilityState,
    requests:window.__cameraRequests,streams:window.__testStreams.length,
    tracks:window.__testStreams.flatMap(s=>s.getVideoTracks().map(t=>[t.readyState,t.muted])),
    attached:!!video?.srcObject,ready:video?.readyState,paused:video?.paused,time:video?.currentTime,
    error:!!document.querySelector('#cameraStatus.error')};
  }));
  throw error;
 }
});
await scenario('Actual pose inference and automatic composition run continuously',async()=>{await tracked(page);await page.waitForFunction(()=>document.querySelector('#liveSceneLabel').textContent==='Person + background',null,{timeout:60000});await page.waitForTimeout(1800);const data=await page.locator('#viewfinder').evaluate(e=>({...e.dataset}));expect(isWebKit||data.trackingMode==='worker','Chrome worker did not run');expect(!await page.locator('#previewMode').isVisible(),'Live mistaken for demo');console.log('PERF: simulated video, desktop only',data);await page.screenshot({path:out+'/03-live-coach-en.png'});});
// Keep both directions of the transition on the same live stream, before
// any secondary calibration page can background the camera on WebKit.
await scenario('Person leaving switches to scenery and removes person measurements',async()=>{
 const change=async blank=>{
  const before=await page.evaluate(blank=>{
    const frame=Number(document.querySelector('#viewfinder').dataset.trackingFrame);
    const green=window.__changeScene(blank);
    if(blank&&green!==155&&green!==158)throw Error('Missing blank camera source frame');
    return frame;
  },blank);
  try{
   // Verify the pixels actually delivered to the video before classification.
   const pixels=blank=>{
    const {spread,green}=window.__videoSample();
    return blank ? spread<11&&green>145&&green<170 : spread>=45;
   };
   await page.waitForFunction(pixels,blank,{polling:100,timeout:10000});
   expect(await page.evaluate(()=>window.__sameTrack()),'Video track changed during the transition');
   await page.waitForFunction(({before,blank})=>{
    if(Number(document.querySelector('#viewfinder').dataset.trackingFrame)<=before)return false;
    const label=document.querySelector('#liveSceneLabel').textContent;
    const tracked=document.querySelectorAll('#skeleton line').length;
    if(blank?window.__videoSample().spread>10:window.__videoSample().spread<45)return false;
    return blank ? label==='Scenery + light'&&document.querySelector('#movementHud').hidden&&!tracked
                 : label==='Person + background'&&tracked>0;
   },{before,blank},{polling:100,timeout:30000});
  }catch(error){
   console.log('Transition',blank,before,await page.evaluate(()=>({
    mode:document.body.dataset.cameraMode,visibility:document.visibilityState,sample:window.__videoSample(),
    frames:document.querySelector('#viewfinder').dataset.trackingFrame,video:document.querySelector('#video').readyState,
    label:document.querySelector('#liveSceneLabel').textContent,lines:document.querySelectorAll('#skeleton line').length
   })));
   throw error;
  }
 };
 try{
  await change(true);await page.screenshot({path:out+'/06-scenery-en.png'});
  await change(false);
  expect(await page.evaluate(()=>window.__cameraRequests)===1,'Transition restarted camera');
 }finally{await page.evaluate(()=>window.__changeScene(false));}
});
await scenario('All four photo formats export the visible crop, without UI overlays',async()=>{
 await settings(page,'camera');if(await page.locator('#bestShotBtn').getAttribute('aria-checked')==='true')await page.locator('#bestShotBtn').click();await closeSettings(page);
 for(const [key,expected] of [['portrait',.75],['wide',9/16],['square',1],['full',393/852]]){
  await format(page,key);const ratio=await page.locator('#viewfinder').evaluate(e=>e.clientWidth/e.clientHeight);expect(Math.abs(ratio-expected)<.003,'Preview ratio wrong');
  await page.locator('#shutter').click();await page.locator('#photoDialog').waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('#capturedPreview').naturalWidth>0);const dims=await page.locator('#capturedPreview').evaluate(e=>[e.naturalWidth,e.naturalHeight]);expect(Math.abs(dims[0]/dims[1]-ratio)<.003,'Saved crop wrong '+dims);
  if(key==='portrait')await page.locator('#capturedPreview').screenshot({path:out+'/04-captured-photo.png'});await page.locator('#photoDialog .close-dialog').click();
 }await format(page,'portrait');
});
await scenario('Ideal-landmark calibration accepts height-only, rejects invented depth, and clears without stopping tracking',async()=>{
 const fixture=await live.newPage();await metricFixture(fixture);await fixture.goto(base);await tracked(fixture);await settings(fixture,'coach');await fixture.locator('#focusScaleBtn').click();await fixture.locator('#heightCm').fill('170');await fixture.locator('#scaleForm button[type=submit]').click();await fixture.waitForFunction(()=>!document.querySelector('#scaleDialog').open);expect((await fixture.locator('#liveScaleBtn').textContent()).includes('height reference'),'No height-only state');expect(!/camera.*≈/.test(await fixture.locator('#tipTitle').innerText()),'Invented depth');await settings(fixture,'coach');await fixture.locator('#focusScaleBtn').click();await fixture.locator('#clearScaleBtn').click();const before=await fixture.locator('#viewfinder').getAttribute('data-tracking-frame');await fixture.waitForFunction(before=>document.querySelector('#viewfinder').dataset.trackingFrame!==before,before);expect(!(await fixture.locator('#liveScaleBtn').textContent()).includes('≈'),'Calibration survived clearing');await fixture.close();
});
await scenario('Cue details expand and three languages switch live',async()=>{await page.locator('#finderTip').click();expect(await page.locator('#tipDetail').isVisible(),'No detail');await page.locator('#finderTip').click();for(const lang of ['ko','de','en']){await settings(page,'app');await page.locator('#controlsDialog .language-picker').selectOption(lang);await closeSettings(page);await page.locator('#toast').waitFor({state:'hidden',timeout:6000});await page.screenshot({path:out+`/05-camera-${lang}.png`});}await page.locator('#ratioBtn').click();await page.screenshot({path:out+'/09-formats-en.png'});await page.locator('#ratioDialog .close-dialog').click();});
await scenario('Pause releases every track and camera resumes repeatedly',async()=>{for(let i=0;i<3;i++){await settings(page,'app');await page.locator('#pauseCameraBtn').click();await page.waitForFunction(()=>document.body.dataset.cameraMode==='idle');expect(await page.evaluate(()=>window.__testStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))),'Track leaked');await page.locator('#gateStart').click();await page.waitForFunction(()=>document.body.dataset.cameraMode==='camera');await tracked(page);}});
await scenario('Worker-unavailable fallback still runs the actual pose model',async()=>{const fallback=await browser.newContext({serviceWorkers:'block',viewport:{width:393,height:852}});await fallback.addInitScript(()=>{window.Worker=undefined;window.__testMediaDevices=navigator.mediaDevices;navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=768;c.height=1024;const ctx=c.getContext('2d'),img=new Image();img.src=new URL('assets/demo-portrait.jpg',location.href);await img.decode();ctx.drawImage(img,0,0,768,1024);setInterval(()=>ctx.drawImage(img,0,0,768,1024),100);return c.captureStream(10);};});const fp=await fallback.newPage();fp.on('pageerror',e=>errors.push(e.message));await fp.goto(base);await tracked(fp);expect(await fp.locator('#viewfinder').getAttribute('data-tracking-mode')==='main','Fallback not running');await fallback.close();});
await browser.close();await writeFile(out+'/browser-test-results.json',JSON.stringify({browser:isWebKit?'WebKit':'Chrome',simulatedCamera:true,results,errors},null,2));if(results.some(r=>!r.passed)||errors.length)process.exitCode=1;
