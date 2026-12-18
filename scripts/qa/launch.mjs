// Synthetic cold-start benchmark. No camera hardware or private media.
import {chromium,webkit} from 'playwright';
import {writeFile,mkdir} from 'node:fs/promises';
const out=process.env.FRAME_TEST_OUTPUT||'artifacts/launch';
await mkdir(out,{recursive:true});
const rows=[];
for(const [name,engine] of Object.entries({chromium,webkit})){
 const browser=await engine.launch();
 try{
  for(let trial=1;trial<=3;trial++){
   const context=await browser.newContext({serviceWorkers:'block',locale:'ko-KR',viewport:{width:393,height:852}});
   await context.addInitScript(()=>{
    // Measure beyond the first outline. Eye inference starts after that point.
    window.__maxGap=0;
    let previous;
    function pulse(now){
      if(previous!=null)window.__maxGap=Math.max(window.__maxGap,now-previous);
      previous=now;requestAnimationFrame(pulse);
    }
    requestAnimationFrame(pulse);
    window.__media=navigator.mediaDevices;window.__requests=0;
    navigator.mediaDevices.getUserMedia=async()=>{
      ++window.__requests;window.__requested=performance.now();
      const image=new Image();image.src=new URL('assets/demo-portrait.jpg',location.href);await image.decode();
      const canvas=document.createElement('canvas');canvas.width=768;canvas.height=1024;
      const draw=()=>canvas.getContext('2d').drawImage(image,0,0,768,1024);
      draw();window.__timer=setInterval(draw,100);return canvas.captureStream(10);
    };
    new MutationObserver(()=>{
      if(document.body?.dataset.cameraMode==='camera')window.__preview??=performance.now();
      if(document.querySelector('#skeleton line'))window.__guide??=performance.now();
    }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-camera-mode']});
   });
   const page=await context.newPage();page.on('pageerror',e=>console.error(e.message));
   await page.route('**/*',async r=>{await new Promise(resolve=>setTimeout(resolve,80));await r.continue().catch(()=>{});});
   await page.goto(process.env.FRAME_TEST_URL||'http://127.0.0.1:4182/');
   await page.waitForFunction(()=>window.__guide,null,{timeout:45000});
   await page.waitForTimeout(5000);
   const row={name,trial,...await page.evaluate(()=>({
     maxAnimationFrameGapMs:Math.round(window.__maxGap),
     eyeMode:document.querySelector('#viewfinder')?.dataset.eyeMode??null,
     language:document.documentElement.lang,requests:window.__requests,
     requestMs:Math.round(window.__requested),previewMs:Math.round(window.__preview),bodyOverlayMs:Math.round(window.__guide),
     requestsBeforeCamera:performance.getEntriesByType('resource').filter(entry=>entry.startTime<window.__requested).length
   }))};
   console.log(row);rows.push(row);await context.close();
  }
 }finally{await browser.close();}
}
await writeFile(out+'/timing.json',JSON.stringify({simulated:true,addedDelayMsPerRequest:80,rows},null,2)+'\n');
