import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
for(const engine of [chromium,webkit]){
 const b=await engine.launch({headless:true});
 const c=await b.newContext({locale:'en-GB',viewport:{width:393,height:852},serviceWorkers:'block'});
 await c.addInitScript(()=>{
   window.devices=navigator.mediaDevices;window.devices.getUserMedia=async()=>{
     const source=document.createElement('canvas');source.width=768;source.height=1024;
     const img=new Image();img.src=new URL('assets/demo-portrait.jpg',location.href);await img.decode();
     window.shift=[0,0];const ctx=source.getContext('2d');
     const render=()=>{
       ctx.fillStyle='#777';ctx.fillRect(0,0,768,1024);
       if(window.shift)ctx.drawImage(img,window.shift[0]*12,window.shift[1]*16,768,1024);
     };
     render();window.task=setInterval(render,80);
     return source.captureStream(12);
   };
 });
 const page=await c.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
   await page.goto(process.env.FRAME_TEST_URL||'http://127.0.0.1:4182/?v=18');
   const click=q=>page.locator(q).click();
   await page.waitForFunction(()=>document.querySelectorAll('#skeleton line').length>0,null,{timeout:60000});
   await click('#passMode');await click('[data-side="0.33"]');await click('#lockShot');
   for(const [shift,message] of [[[4,0],'Pan right'],[[-4,0],'Pan left'],[[0,-5],'Tilt up'],[[0,4],'Tilt down'],[null,'Match the faded'],[[0,0],'Move the person']]){
     await page.evaluate(x=>window.shift=x,shift);
     await page.waitForFunction(m=>document.querySelector('#tipTitle').textContent.includes(m),message,{timeout:5500});
     console.log(engine.name(),shift,await page.locator('#tipTitle').textContent());
   }
   await click('#photoMode');await click('#filmBtn');await click('[data-film="silverhp5"]');await click('#applyFilm');
   await page.locator('#filmPreview').waitFor();
   await click('#shutter');await page.locator('#rawBtn').waitFor();
   console.log(engine.name(),'pair reviewed',await page.locator('#gradedBtn').textContent());
   assert.deepEqual(errors,[]);
 }catch(e){console.error(engine.name(),await page.locator('#tipTitle').textContent(),errors,e.message);process.exitCode=1;}
 finally{await b.close();}
}
