// Sweep a 9:16 window over the bundled 3:4 image. The pose model, not
// injected landmarks, must take the camera from a pan to shot readiness.
import {chromium,webkit} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {metricFixture} from '../../tests/browser/metric-fixture.mjs';
const url=process.env.FRAME_TEST_URL||'http://127.0.0.1:4182/';
const out=process.env.FRAME_TEST_OUTPUT||'artifacts/auto-guide';
const results=[];
for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try{
    const page=await browser.newPage({locale:'ko-KR',viewport:{width:393,height:852},deviceScaleFactor:3,serviceWorkers:'block'});
    const dir=out+'/'+engine.name();
    await mkdir(dir,{recursive:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.testCamera=navigator.mediaDevices;
      window.testCamera.getUserMedia=async()=>{
        const c=document.createElement('canvas'),ctx=c.getContext('2d');
        c.width=788;c.height=1400;
        const image=new Image();image.src=new URL('assets/demo-portrait.jpg',location.href);await image.decode();
        const paint=()=>ctx.drawImage(image,(.125+(window.pan||0))*image.naturalWidth,0,
          .75*image.naturalWidth,image.naturalHeight,0,0,c.width,c.height);
        paint();const timer=setInterval(paint,90);
        const stream=c.captureStream(12);
        stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));
        return stream;
      };
    });
    const shot=async name=>{
      await page.screenshot({path:dir+'/'+name+'.png'});
      await page.screenshot({path:dir+'/'+name+'-small.png',scale:'css'});
    };
    await page.goto(url);
    const el=s=>page.locator(s);
    await el('#ratioBtn').click();await el('[data-ratio=wide]').click();
    const finder=el('#viewfinder');
    const waitStep=step=>page.waitForFunction(step=>document.querySelector('#viewfinder').dataset.guideStep===step,step,{timeout:60000});
    const sample=async offset=>{
      const frame=Number(await finder.getAttribute('data-tracking-frame'));
      await page.evaluate(x=>window.pan=x,offset);
      await page.waitForFunction(n=>Number(document.querySelector('#viewfinder').dataset.trackingFrame)>=n+7,frame,{timeout:30000});
      results.push({engine:engine.name(),offset,step:await finder.getAttribute('data-guide-step'),cue:await el('#tipTitle').innerText()});
    };
    await waitStep('pan');await sample(0);
    assert.equal(await el('#tipIcon').textContent(),'→');
    assert.equal(await el('.aimMarks circle').count(),2);
    await shot('01-pan');
    for(const offset of [.025,.05,.075,.094,.1,.097])await sample(offset);
    await waitStep('ready');
    assert.equal(await el('#tipIcon').textContent(),'✓');
    assert.equal(await el('.aimMarks').count(),0);
    assert.equal(await el('#photoDialog').isVisible(),false);
    await shot('02-ready');
    await el('#shutter').click();
    await el('#photoDialog').waitFor();
    await page.waitForFunction(()=>document.querySelector('#capturedPreview').naturalWidth>0);
    await shot('03-captured');
    assert.deepEqual(errors,[]);
    await page.close();
    // Exercise the common native UI test in a browser. Real detection may
    // reject a scale. A separate known-good fixture must always succeed.
    for(const ideal of [false,true]){
      const qa=await browser.newPage({locale:'en-US',viewport:{width:393,height:852},serviceWorkers:'block'});
      await qa.addInitScript(()=>{
        window.testCamera=navigator.mediaDevices;
        window.testCamera.getUserMedia=async()=>{throw new DOMException('Denied fixture','NotAllowedError')};
      });
      if(ideal)await metricFixture(qa);
      await qa.goto(url);await qa.locator('#gateDemo').waitFor();
      await qa.addScriptTag({path:'tests/native/scenarios.js'});
      const result=await qa.evaluate(()=>window.__frameQARun('modelAndCalibration','browser'));
      if(ideal)assert.match(result,/calibrated movement/);
      console.log(engine.name(),ideal?'ideal':'demo',result);
      await qa.close();
    }
    console.log('PASS',engine.name(),'real model pan → ready → manual review');
  }finally{await browser.close();}
}
await writeFile(out+'/pan.json',JSON.stringify(results,null,2)+'\n');
