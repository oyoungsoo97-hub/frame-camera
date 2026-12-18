// No real device or camera. Hold permission, vision and storage independently.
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
      const paint=()=>{
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,480,640);
        ctx.fillStyle=window.__color||'#ec1510';ctx.fillRect(0,0,96,96);
      };
      paint();window.__paint=setInterval(paint,100);
      return window.__stream=canvas.captureStream(10);
    };
    if(mode==='waiting'){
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
    assert.equal(await page.locator('#photoMode').textContent(),'사진');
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
    assert.equal(await page.locator('[data-capture-zoom="0.5"]').textContent(),'0,5×');
    assert(await page.evaluate(()=>window.__workerStarts>0));
    assert.equal(await page.locator('#viewfinder').getAttribute('data-tracking-frame'),'0');
    pass('Zoom labels, film, ratio and settings respond while the detector is pending');
    const pixel=await page.evaluate(()=>{
      window.__checkTap=true;
      document.querySelector('#shutter').click();
      window.__color='#1015ec';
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
    const red=await page.locator('#capturedPreview').evaluate(async image=>{
      await image.decode();const c=document.createElement('canvas').getContext('2d');
      c.drawImage(image,0,0);return c.getImageData(10,10,1,1).data[0];
    });
    assert(red>180,'Saved a later frame during the disk stall');
    pass('First shutter freezes the tap frame during gallery delay and preserves export on failure');
    await ctx.close();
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
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(out+'/instant-results.json',JSON.stringify({errors,checks},null,2));
  await browser.close();
}
