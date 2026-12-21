// No real device or camera. Hold permission, vision and storage independently.
import {createRequire} from 'node:module';
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile,mkdir} from 'node:fs/promises';
const engine=process.env.FRAME_WEBKIT==='1'?webkit:chromium;
const base=process.env.FRAME_TEST_URL||'http://127.0.0.1:4182/';
const out=process.env.FRAME_TEST_OUTPUT||'artifacts/instant';
await mkdir(out,{recursive:true});
const browser=await engine.launch({headless:true});
const errors=[],checks=[];
function pass(name){checks.push(name);console.log('PASS',name);}
async function device(mode){
  const ctx=await browser.newContext({locale:'en-US',viewport:{width:393,height:852},serviceWorkers:'block'});
  await ctx.addInitScript(mode=>{
    window.frameDeviceLanguages=['ko-KR','de-DE'];
    window.__media=navigator.mediaDevices;
    window.__calls=0;
    window.__media.getUserMedia=async constraints=>{
      ++window.__calls;
      window.__launch={lang:document.documentElement.lang,beforeUI:!document.querySelector('#shutter'),audio:constraints.audio};
      if(mode==='permission')await new Promise(r=>window.__release=r);
      // Use the same decoded video fixture as the studio suite. The changing
      // corner lets us distinguish the exact frame even after PNG export.
      const canvas=document.createElement('canvas');canvas.width=480;canvas.height=640;
      const image=new Image();image.src=new URL('assets/demo-portrait.jpg',location.href);await image.decode();
      // Deliver complete frames on one capture clock, even when WebKit
      // coalesces accelerated drawing operations under load.
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const frames=['#ec1510','#1015ec'].map(color=>{
        ctx.drawImage(image,0,0,480,640);
        ctx.fillStyle=color;ctx.fillRect(0,0,96,96);
        return ctx.getImageData(0,0,480,640);
      });
      const paint=()=>ctx.putImageData(frames[window.__blue?1:0],0,0);
      paint();window.__paint=setInterval(paint,100);
      return window.__stream=canvas.captureStream(10);
    };
    if(mode==='waiting'||mode==='guide'){
      window.OffscreenCanvas??=class{};
      window.createImageBitmap??=()=>null;
      window.__workerStarts=0;
      // Do not respond to the worker init message. The app must remain usable.
      window.Worker=class{constructor(){++window.__workerStarts;}postMessage(){}terminate(){}};
      Object.defineProperty(window,'indexedDB',{configurable:true,value:{open:()=>window.__open={}}});
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(...args){
        draw.apply(this,args);
        if(args[0]?.id==='video'&&this.canvas.width===480&&window.__checkTap){
          window.__tapPixel=[...this.getImageData(10,10,1,1).data];
          window.__checkTap=false;
        }
      };
    }
  },mode);
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  if(mode==='eye-wait'){
    // Keep the eye model download pending while the real pose model is running.
    let releaseEyes;
    const held=new Promise(resolve=>releaseEyes=resolve);
    page.releaseEyes=releaseEyes;
    await ctx.route('**/vendor/face_landmarker.task',async route=>{
      page.eyesRequested=true;await held;
      await route.continue().catch(()=>{});
    });
  }
  if(mode==='guide'){
    // Replace only the pose observations in the local test document. The camera,
    // rendering, crop, translation, shutter and dialogs use production code.
    await page.route('**/*',async route=>{
      if(!route.request().isNavigationRequest())return route.continue();
      const response=await route.fetch(),html=await response.text();
      const hook='function updateAnalysis(){';
      assert.ok(html.includes(hook));
      await route.fulfill({response,body:html.replace(hook,hook+`
        if(state.mode==='camera'){
          const x=window.__guideX??.68;
          state.raw=Array.from({length:33},()=>({x,y:.45,visibility:0}));
          for(const [i,xx,yy] of [[0,x,.36],[11,x-.14,.56],[12,x+.14,.56]])
            state.raw[i]={x:xx,y:yy,visibility:1};
          state.lastDetectionAt=performance.now();
        }`)});
    });
  }
  await page.goto(base);
  return {ctx,page};
}
try{
  {
    const {ctx,page}=await device('waiting');
    try{
      await page.waitForFunction(()=>document.body.dataset.cameraMode==='camera',null,{polling:100});
    }catch(error){
      console.log('Fixture startup',errors,await page.evaluate(()=>({
        calls:window.__calls,request:window.__launch,workerStarts:window.__workerStarts,
        mode:document.body.dataset.cameraMode,video:document.querySelector('#video')?.readyState,
        prompt:document.querySelector('#gateDetail')?.textContent
      })));
      throw error;
    }
    assert.deepEqual(await page.evaluate(()=>window.__launch),{lang:'ko',beforeUI:true,audio:false});
    assert.equal(await page.locator('#photoMode').textContent(),'자동 가이드');
    assert.equal(await page.evaluate(()=>window.__calls),1);
    assert.equal(await page.locator('#cameraGate').isVisible(),false);
    assert.equal(await page.locator('#cameraStatus').isVisible(),false);
    assert.equal(await page.locator('#shutter').isEnabled(),true);
    pass('Single early request in the native phone locale, no connection or loading overlay');
    await page.locator('#ratioBtn').click();await page.locator('[data-ratio=portrait]').click();
    await page.locator('#filmBtn').click();assert.equal(await page.locator('[data-film]').count(),16);
    await page.locator('#filmDialog .close-dialog').click();
    await page.locator('#optionsBtn').click();await page.locator('[data-settings-tab=camera]').click();
    await page.locator('#bestShotBtn').click();await page.locator('#controlsDialog .close-dialog').click();
    await page.evaluate(()=>{window.frameDeviceLanguages=['de-CH'];window.dispatchEvent(new Event('languagechange'));});
    assert.equal(await page.locator('html').getAttribute('lang'),'de');
    assert.equal(await page.locator('#lensQuick button[data-capture-zoom="0.5"]').textContent(),'0,5×');
    assert(await page.evaluate(()=>window.__workerStarts>0));
    assert.equal(await page.locator('#viewfinder').getAttribute('data-tracking-frame'),'0');
    pass('Zoom labels, film, ratio and settings respond while the detector is pending');
    const pixel=await page.evaluate(()=>{
      window.__checkTap=true;
      document.querySelector('#shutter').click();
      window.__blue=true;
      return window.__tapPixel;
    });
    assert(pixel?.[0]>180&&pixel?.[2]<80,'Shutter did not sample the tap-time red frame');
    // Keep storage pending until the virtual camera has actually turned blue.
    await page.waitForFunction(()=>{
      const c=document.createElement('canvas').getContext('2d');
      c.drawImage(document.querySelector('#video'),0,0);return c.getImageData(1,1,1,1).data[2]>180;
    });
    await page.evaluate(()=>window.__open.onblocked());
    await page.locator('#capturedPreview').waitFor();
    assert.equal(await page.locator('#photoStorageWarning').isVisible(),true);
    // Test the exported bytes independently. WebKit may return a blank
    // canvas for the preview on the first paint after image.decode().
    const saved=await page.locator('#capturedPreview').evaluate(async image=>{
      await image.decode();
      const bitmap=await createImageBitmap(await (await fetch(image.src)).blob());
      const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      try{
        c.drawImage(bitmap,0,0);
        return [...c.getImageData(10,10,1,1).data];
      }finally{bitmap.close();}
    });
    assert.deepEqual(saved,pixel,'Saved PNG must preserve the shutter-time pixel during the disk stall');
    await page.waitForFunction(()=>{
      const image=document.querySelector('#capturedPreview');
      if(!image.complete||!image.naturalWidth)return false;
      const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      c.drawImage(image,0,0);
      const [red,,blue,alpha]=c.getImageData(10,10,1,1).data;
      return red>180&&blue<80&&alpha===255;
    },null,{timeout:3000});
    pass('First shutter freezes the tap frame during gallery delay and preserves export on failure');
    await ctx.close();
  }
  {
    const {ctx,page}=await device('permission');
    await page.locator('#gateStart').waitFor();
    assert(await page.locator('#shutter').isDisabled());
    await page.locator('#lensQuick button[data-capture-zoom="2"]').click();
    assert.equal(await page.locator('#lensQuick button[data-capture-zoom="2"]').getAttribute('aria-pressed'),'true');
    await page.locator('#ratioBtn').click();await page.locator('[data-ratio=square]').click();
    await page.locator('#filmBtn').click();await page.locator('#filmDialog').waitFor();
    assert.equal(await page.locator('[data-film]').count(),16);
    await page.locator('#filmDialog .close-dialog').click();
    await page.evaluate(()=>window.__release());
    await page.waitForFunction(()=>document.body.dataset.cameraMode==='camera'&&document.querySelector('#viewfinder').dataset.captureZoom==='2');
    assert.equal(await page.locator('#ratioBtn').textContent(),'1:1');
    assert.equal(await page.evaluate(()=>window.__calls),1);
    assert(await page.locator('#shutter').isEnabled());
    pass('Ratio, zoom and films are available while permission is pending and carry into the first preview');
    await ctx.close();
  }
  {
    const {ctx,page}=await device('eye-wait');
    try{
      await page.waitForFunction(()=>document.querySelectorAll('#skeleton line').length>0,null,{timeout:60000});
      for(let i=0;i<100&&!page.eyesRequested;i++)await page.waitForTimeout(50);
      assert(page.eyesRequested,'Face detector did not start');
      const frame=await page.locator('#viewfinder').getAttribute('data-tracking-frame');
      await page.locator('#lensQuick button[data-capture-zoom="2"]').click();
      await page.waitForFunction(f=>Number(document.querySelector('#viewfinder').dataset.trackingFrame)>Number(f),frame);
      await page.locator('#optionsBtn').click();await page.locator('#controlsDialog .close-dialog').click();
      await page.locator('#shutter').click();
      await page.locator('#photoDialog').waitFor();
      await page.waitForFunction(()=>document.querySelector('#capturedPreview').naturalWidth>0);
      assert.equal(await page.evaluate(()=>window.__calls),1);
      pass('Pose advances, zoom and controls respond and a burst saves before the first eye check is ready');
    }finally{page.releaseEyes();await ctx.close();}
  }
  {
    const {ctx,page}=await device('permission');
    await page.locator('#gateStart').waitFor();
    assert.equal(await page.locator('#gateStart').textContent(),'취소');
    await page.locator('#gateStart').click();
    await page.evaluate(()=>window.__release());
    await page.waitForFunction(()=>window.__stream?.getTracks()[0].readyState==='ended',null,{polling:100});
    assert.equal(await page.evaluate(()=>window.__calls),1);
    assert.equal(await page.locator('#gateStart').textContent(),'카메라 켜기');
    pass('Cancelling a pending permission request releases its late stream');
    await ctx.close();
  }
  {
    const {ctx,page}=await device('live');
    for(const name of ['support','privacy']){
      await page.goto(new URL(name+'.html',base).href);
      assert.equal(await page.locator('article:visible').getAttribute('lang'),'ko');
      await page.locator('nav [href="#de"]').click();await page.locator('article[lang=de]').waitFor();
      assert.equal(await page.locator('article:visible').count(),1);
    }
    pass('Help and privacy open in the device language and support explicit deep links');
    await ctx.close();
  }
  {
    const {ctx,page}=await device('guide');
    const el=s=>page.locator(s);
    const step=async kind=>page.waitForFunction(k=>document.querySelector('#viewfinder')?.dataset.guideStep===k,kind);
    await step('pan');
    assert.equal(await el('#photoMode').textContent(),'자동 가이드');
    assert.equal(await el('#tipIcon').textContent(),'→');
    assert.ok((await el('#tipTitle').innerText()).includes('오른쪽'));
    await el('#movementGuide .aimMarks').waitFor({state:'visible'});
    // The SVG nodes are replaced on every tracking tick. Resolve and measure
    // both in one browser task so detached nodes cannot return zero rectangles.
    const rings=await page.evaluate(()=>Array.from(document.querySelectorAll('#movementGuide .aimMarks circle'),
      c=>c.getBoundingClientRect()));
    assert.equal(rings.length,2);
    assert.ok(rings.every(r=>r.width>0&&r.height>0));
    assert.ok(rings[0].x<rings[1].x);
    assert.ok(Math.abs(rings[0].width-rings[0].height)<1);
    pass('Auto guide starts with a camera pan and a circular destination on a close portrait');
    await el('#photoMode').click();await el('#quickGuideDialog').waitFor();
    assert.equal(await el('#quickAuto').getAttribute('aria-checked'),'false');
    assert.equal(await el('[data-guide-role=camera]').getAttribute('aria-pressed'),'true');
    await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
    const issues=await page.evaluate(async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
    assert.deepEqual(issues,[]);
    await el('[data-guide-role=person]').click();await el('#quickGuideDone').click();
    await step('position');
    assert.equal(await el('#movementGuide .aimMarks').count(),0);
    assert.equal(await el('#tipIcon').textContent(),'←');
    assert.equal(await el('#photoMode').evaluate(n=>document.activeElement===n),true);
    pass('Accessible quick controls switch the actor and return focus without enabling automatic release');
    await page.evaluate(()=>{window.frameDeviceLanguages=['de-DE'];window.dispatchEvent(new Event('languagechange'));});
    await el('#photoMode').click();
    assert.equal(await el('#quickGuideTitle').textContent(),'Auto-Guide');
    await el('[data-guide-role=camera]').click();await el('#quickAuto').click();
    assert.equal(await el('#quickAuto').getAttribute('aria-checked'),'true');
    await el('#quickGuideDone').click();await step('pan');
    await page.evaluate(()=>window.__guideX=.5);await step('portrait');
    await page.waitForTimeout(2150);
    assert.equal(await el('#photoDialog').isVisible(),false);
    assert.equal(await el('#shutter').isEnabled(),true);
    assert.ok((await el('#tipTitle').innerText()).includes('auslösen'));
    await el('#photoMode').click();await el('#quickAuto').click();
    await el('#quickScale').click();await el('#scaleDialog').waitFor();
    pass('German guide updates live, incomplete pose never auto-fires and cm setup is one tap from the guide');
    await ctx.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(out+'/instant-results.json',JSON.stringify({errors,checks},null,2));
  await browser.close();
}
