// Capability fixtures exercise browser plumbing, NOT physical optical lenses.
import {metricFixture,setMetricFixture} from './metric-fixture.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const isWebKit=process.env.FRAME_WEBKIT==='1',out=process.env.FRAME_TEST_OUTPUT||'/tmp/frame-lenses-qa',base=process.env.FRAME_TEST_URL||'http://127.0.0.1:4182/';await mkdir(out,{recursive:true});
const browser=isWebKit?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
const errors=[],results=[],expect=(v,m)=>{if(!v)throw Error(m);};
async function scenario(name,fn){try{await fn();results.push({name,passed:true});console.log('PASS',name);}catch(e){const calibrationError=await page.locator('#scaleError').textContent().catch(()=>null);results.push({name,passed:false,error:e.message,calibrationError});console.log('FAIL',name,e.message,calibrationError);await page.screenshot({path:out+'/failure-'+results.length+'.png'}).catch(()=>{});}}
const context=await browser.newContext({serviceWorkers:'block',viewport:{width:393,height:852},locale:'en-US'});
await context.addInitScript(()=>{
 window.__streams=[];window.__requests=[];window.__rejectDevice=null;window.__ignoreZoom=false;window.__delayDevice=null;window.__noCapabilities=false;window.__halfZoom=false;
 window.__testMediaDevices=navigator.mediaDevices;
 const devices=[['ultra','Back Ultra Wide Camera'],['wide','Back Wide Angle Camera'],['tele','Back Telephoto Camera'],['front','Front Camera']];
 navigator.mediaDevices.enumerateDevices=async()=>window.__noCapabilities?[]:devices.map(([deviceId,label])=>({deviceId,label,kind:'videoinput'}));
 navigator.mediaDevices.getUserMedia=async c=>{
  const id=c.video.deviceId?.exact??(c.video.facingMode?.ideal==='user'?'front':'wide');window.__requests.push(c);
  if(id===window.__rejectDevice)throw new DOMException('Unavailable fixture','NotReadableError');
  const delayed=id===window.__delayDevice;
  if(delayed)await new Promise(r=>{window.__releaseCamera=r;});
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=1024;const ctx=canvas.getContext('2d'),img=new Image();img.src=new URL('assets/demo-portrait.jpg',location.href);await img.decode();ctx.drawImage(img,0,0,768,1024);const timer=setInterval(()=>ctx.drawImage(img,0,0,768,1024),100);
  window.__fixtureCanvas=canvas;const stream=canvas.captureStream(10),track=stream.getVideoTracks()[0];let zoom=1;
  track.getSettings=()=>({deviceId:id,facingMode:id==='front'?'user':'environment',width:768,height:1024,...(!window.__noCapabilities?{zoom}:{})});
  track.getCapabilities=()=>window.__noCapabilities?{}:{zoom:{min:window.__halfZoom?.5:1,max:4,step:.5}};
  track.applyConstraints=async c=>{if(!window.__ignoreZoom)zoom=c.advanced[0].zoom;};
  const stop=track.stop.bind(track);track.stop=()=>{clearInterval(timer);stop();if(delayed)window.__lateStopped=track.readyState;};
  window.__streams.push(stream);return stream;
 };
});
const page=await context.newPage();await metricFixture(page,{enabled:false});page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
const active=async id=>page.waitForFunction(id=>document.querySelector('#video').srcObject?.getVideoTracks()[0].getSettings().deviceId===id&&document.body.dataset.cameraMode==='camera'&&!document.querySelector('#lensBtn').disabled,id,{polling:100,timeout:60000});
const settings=async tab=>{await page.locator('#optionsBtn').click();await page.locator(`[data-settings-tab="${tab}"]`).click();};
const close=async()=>{if(await page.locator('#controlsDialog').isVisible())await page.locator('#controlsDialog .close-dialog').click();};
const openLens=async()=>{if(!await page.locator('#controlsDialog').isVisible())await page.locator('#optionsBtn').click();await page.locator('[data-settings-tab="camera"]').click();await page.locator('#lensBtn').click();};
const lens=async id=>{if(!await page.locator('#lensDialog').isVisible())await openLens();await page.locator(`#lensList [data-camera-id="${id}"]`).click();};
await scenario('Only exposed lenses appear; actual current input is selected',async()=>{await active('wide');await page.waitForFunction(()=>document.querySelectorAll('#lensQuick button').length===4);expect(await page.locator('#lensQuick [data-capture-zoom="0.5"]').isDisabled(),'Invented half zoom');expect(await page.locator('#lensQuick [aria-pressed=true]').getAttribute('data-capture-zoom')==='1','Incorrect initial zoom');expect(!await page.locator('#lensBtn').isVisible(),'Device names exposed in main camera');await page.waitForFunction(()=>Number(document.querySelector('#viewfinder').dataset.trackingFrame)>0,null,{timeout:60000});await page.screenshot({path:out+'/lenses-live-en.png'});});
await scenario('Lens switch requests exact device, releases old stream, restarts tracking and clears calibration',async()=>{
 await setMetricFixture(page,true);await settings('coach');await page.locator('#focusScaleBtn').click();await page.locator('#heightCm').fill('170');await page.locator('#scaleForm button[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#scaleDialog').open);await setMetricFixture(page,false);await close();expect((await page.locator('#liveScaleBtn').textContent()).includes('≈'),'Missing calibration');
 await lens('tele');await active('tele');expect(await page.evaluate(()=>window.__streams[0].getTracks().every(t=>t.readyState==='ended')),'Old camera leaked');expect(await page.evaluate(()=>window.__requests.at(-1).video.deviceId.exact)==='tele','Not an exact lens request');expect(!(await page.locator('#liveScaleBtn').textContent()).includes('≈'),'Calibration reused');await page.waitForFunction(()=>Number(document.querySelector('#viewfinder').dataset.trackingFrame)>0,null,{timeout:60000});expect(await page.locator('#skeleton line').count()>0,'Tracking not restarted');
});
await scenario('Camera zoom applies a track constraint and separates zoom from optical lenses',async()=>{
 await setMetricFixture(page,true);await settings('coach');await page.locator('#focusScaleBtn').click();await page.locator('#heightCm').fill('170');await page.locator('#scaleForm button[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#scaleDialog').open);await setMetricFixture(page,false);await close();
 await openLens();expect(await page.locator('#zoomSection').isVisible(),'No supported zoom');await page.locator('#zoomList [data-zoom="2"]').click();await page.waitForFunction(()=>document.querySelector('#zoomList [data-zoom="2"]').getAttribute('aria-pressed')==='true');expect(await page.evaluate(()=>document.querySelector('#video').srcObject.getVideoTracks()[0].getSettings().zoom)===2,'No actual zoom');expect(!(await page.locator('#liveScaleBtn').textContent()).includes('≈'),'Zoom reused calibration');await page.screenshot({path:out+'/lenses-sheet-en.png'});await page.locator('#lensDialog .close-dialog').click();
});
await scenario('Ignored zoom does not falsely select a new zoom value',async()=>{await page.evaluate(()=>window.__ignoreZoom=true);await openLens();await page.locator('#zoomList [data-zoom="3"]').click();await page.waitForFunction(()=>!document.querySelector('#lensBtn').disabled);expect(await page.locator('#zoomList [aria-pressed=true]').getAttribute('data-zoom')==='2','Ignored zoom reported as applied');await page.evaluate(()=>window.__ignoreZoom=false);await page.locator('#lensDialog .close-dialog').click();});
await scenario('Unavailable lens restores previous camera without leaving a blank locked screen',async()=>{await page.evaluate(()=>window.__rejectDevice='ultra');await lens('ultra');await active('tele');expect((await page.locator('#toast').textContent()).includes('previous camera'),'No recovery feedback');await page.evaluate(()=>window.__rejectDevice=null);});
await scenario('Front and rear switching preserves real facing metadata and mirrored preview',async()=>{await page.locator('#flipBtn').click();await active('front');expect(await page.locator('#video').evaluate(e=>e.classList.contains('mirror')),'Front not mirrored');await page.locator('#flipBtn').click();await active('wide');expect(!await page.locator('#video').evaluate(e=>e.classList.contains('mirror')),'Rear mirrored');});
await scenario('Pose coaching off keeps live body tracking; body display off keeps inference active',async()=>{
 await page.waitForFunction(()=>Number(document.querySelector('#viewfinder').dataset.trackingFrame)>0,null,{timeout:60000});await settings('coach');await page.locator('#poseCoachBtn').click();expect(await page.locator('#skeleton line').count()>0,'Pose disabled body');await page.locator('#guideBtn').click();expect(!await page.locator('#skeleton line').count(),'Body still shown');const before=await page.locator('#viewfinder').getAttribute('data-tracking-frame');await page.waitForFunction(before=>document.querySelector('#viewfinder').dataset.trackingFrame!==before,before);await close();
 await page.reload();await active('wide');await settings('coach');expect(await page.locator('#guideBtn').getAttribute('aria-pressed')==='false','Explicit body preference not restored');expect(await page.locator('#poseCoachBtn').getAttribute('aria-pressed')==='false','Pose preference not restored');await page.locator('#guideBtn').click();await page.locator('#poseCoachBtn').click();await close();
});
await scenario('Legacy settings migrate to body tracking ON without enabling the target outline',async()=>{await page.evaluate(()=>localStorage.setItem('frame-settings',JSON.stringify({cameraFirstVersion:2,detailedGuide:false,grid:false})));await page.reload();await active('wide');await settings('coach');expect(await page.locator('#guideBtn').getAttribute('aria-pressed')==='true','Legacy migration kept tracking off');expect(await page.locator('#poseGuideBtn').getAttribute('aria-pressed')==='false','Legacy migration enabled ghost');await close();});
await scenario('Pausing a pending lens request prevents late streams or recovery from restarting camera',async()=>{
 // Wait for the delayed stream itself to stop. Rendering can be suspended while the camera is paused.
 await active('wide');
 await page.evaluate(()=>{window.__delayDevice='tele';window.__releaseCamera=null;window.__lateStopped=null;});
 await lens('tele');
 await page.waitForFunction(()=>typeof window.__releaseCamera==='function',null,{polling:50,timeout:15000});
 await settings('app');
 await page.locator('#pauseCameraBtn').click();
 const requestCount=await page.evaluate(()=>{window.__delayDevice=null;window.__releaseCamera();return window.__requests.length;});
 await page.waitForFunction(()=>window.__lateStopped==='ended',null,{polling:50,timeout:15000});
 expect(await page.locator('body').getAttribute('data-camera-mode')==='idle','Camera restarted after pause');
 expect(await page.evaluate(()=>window.__streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))),'Late stream leaked');
 expect(await page.evaluate(()=>window.__requests.length)===requestCount,'Unexpected recovery request after pause');
 await page.locator('#gateStart').click();
 await active('tele');
 expect(await page.evaluate(()=>window.__requests.length)===requestCount+1,'Expected one deliberate restart');

});
await scenario('A stalled resume repairs the preview without a second camera request',async()=>{
 await settings('app');await page.locator('#pauseCameraBtn').click();
 const before=await page.evaluate(()=>{
  const v=document.querySelector('#video'),play=v.play.bind(v);
  // Withhold the first attachment from the native decoder, including
  // autoplay. A pending play() promise alone cannot stop WebKit autoplay.
  window.__plays=0;let held=null;
  Object.defineProperty(v,'srcObject',{configurable:true,get(){return held;},set(stream){
   if(stream){held=stream;return;}
   delete this.srcObject;this.srcObject=null;
  }});
  v.play=function(){
   if(++window.__plays===1)return new Promise(()=>{});
   if(!held||held!==this.srcObject)throw Error('Recovery switched streams');
   delete this.play;return play();
  };
  return window.__requests.length;
 });
 await page.locator('#gateStart').click();
 await active('tele');
 const after=await page.evaluate(()=>[window.__plays,window.__requests.length,document.querySelector('#video').videoWidth]);
 expect(after[0]===2&&after[1]===before+1&&after[2]>0,'Missing preview recovery or repeated device request: '+after);
});
await scenario('Available lens buttons fit compact and landscape screens in all three languages',async()=>{
 for(const lang of ['de','ko','en']){await settings('app');await page.locator('#controlsDialog .language-picker').selectOption(lang);await close();for(const size of [{width:320,height:568},{width:852,height:393},{width:393,height:852}]){await page.setViewportSize(size);await page.waitForTimeout(120);const box=await page.locator('#lensQuick').boundingBox();expect(box&&box.x>=0&&box.y>=0&&box.x+box.width<=size.width+1&&box.y+box.height<=size.height+1,'Lens control outside viewport');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Lens controls overflow');}}await page.screenshot({path:out+'/lenses-live-final.png'});
});
await scenario('Unsupported capabilities show honest availability, without invented optical or zoom buttons',async()=>{
 await page.evaluate(()=>window.__noCapabilities=true);await settings('app');await page.locator('#pauseCameraBtn').click();await page.locator('#gateStart').click();await active('tele');await openLens();expect(!await page.locator('#zoomSection').isVisible(),'Invented zoom');expect(await page.locator('#lensList button').count()===1,'Invented camera');expect((await page.locator('#lensNote').textContent()).includes('only the current camera'),'Missing availability explanation');await page.locator('#lensDialog .close-dialog').click();
});
await scenario('2× and 4× digital zoom crop preview, landmarks and the saved photo consistently',async()=>{
 await settings('camera');if(await page.locator('#bestShotBtn').getAttribute('aria-checked')==='true')await page.locator('#bestShotBtn').click();await close();
 for(const value of [2,4,1]){
  await page.locator(`#lensQuick [data-capture-zoom="${value}"]`).click();await page.waitForFunction(value=>Number(document.querySelector('#viewfinder').dataset.captureZoom)===value,value);
  expect(Number(await page.locator('#viewfinder').getAttribute('data-software-zoom'))===value,'Missing software crop');
  const transform=await page.locator('#video').evaluate(e=>getComputedStyle(e).transform);expect(transform.startsWith(`matrix(${value},`),'Preview zoom does not match crop');
  if(value===2)await page.screenshot({path:out+'/zoom-2x-digital.png'});
  await page.locator('#shutter').click();await page.locator('#photoDialog').waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('#capturedPreview').naturalWidth>0);
  await page.locator('#capturedPreview').evaluate(e=>e.decode());
  const comparison=await page.evaluate(value=>{
   const photo=document.querySelector('#capturedPreview'),video=window.__fixtureCanvas;const a=document.createElement('canvas'),b=document.createElement('canvas');a.width=b.width=32;a.height=b.height=32;
   a.getContext('2d').drawImage(photo,0,0,32,32);const w=video.width/value,h=video.height/value;b.getContext('2d').drawImage(video,(video.width-w)/2,(video.height-h)/2,w,h,0,0,32,32);
   const x=a.getContext('2d').getImageData(0,0,32,32).data,y=b.getContext('2d').getImageData(0,0,32,32).data;let error=0;for(let i=0;i<x.length;i++)error+=Math.abs(x[i]-y[i]);return {width:photo.naturalWidth,height:photo.naturalHeight,error:error/x.length};
  },value);
  expect(comparison.width===768/value&&comparison.height===1024/value,'Wrong crop dimensions '+JSON.stringify(comparison));expect(comparison.error<7,'Saved content is not the zoomed preview '+comparison.error);await page.locator('#photoDialog .close-dialog').click();
 }
});
await scenario('0.5× uses an exposed camera zoom range and never fabricates a wider software image',async()=>{
 await page.evaluate(()=>{window.__noCapabilities=false;window.__halfZoom=true;});await openLens();await page.locator('#lensDialog .close-dialog').click();expect(!await page.locator('#lensQuick [data-capture-zoom="0.5"]').isDisabled(),'Supported 0.5× disabled');await page.locator('#lensQuick [data-capture-zoom="0.5"]').click();await page.waitForFunction(()=>document.querySelector('#viewfinder').dataset.captureZoom==='0.5');expect(await page.locator('#viewfinder').getAttribute('data-software-zoom')==='1','Fake software zoom out');expect(await page.evaluate(()=>document.querySelector('#video').srcObject.getVideoTracks()[0].getSettings().zoom)===.5,'Camera did not zoom out');await page.screenshot({path:out+'/zoom-controls-en.png'});await page.locator('#lensQuick [data-capture-zoom="1"]').click();await page.waitForFunction(()=>document.querySelector('#viewfinder').dataset.captureZoom==='1');await page.evaluate(()=>window.__halfZoom=false);
});
await scenario('All three languages localize the new lens and coach controls',async()=>{for(const [lang,label,pose] of [['ko','카메라 옵션','포즈 추천'],['de','Kameraoptionen','Posen-Coach'],['en','Camera options','Pose coaching']]){await settings('app');await page.locator('#controlsDialog .language-picker').selectOption(lang);await page.locator('[data-settings-tab="coach"]').click();expect(await page.locator('#poseCoachBtn').getAttribute('aria-label')===pose,'Untranslated pose control');await close();expect((await page.locator('#lensBtn').textContent()).includes(label),'Untranslated lenses');}});
await browser.close();await writeFile(out+'/lens-test-results.json',JSON.stringify({browser:isWebKit?'WebKit':'Chrome',simulatedCamera:true,simulatedLensCapabilities:true,results,errors},null,2));if(results.some(r=>!r.passed)||errors.length)process.exitCode=1;
