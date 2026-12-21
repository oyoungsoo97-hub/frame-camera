// Feed only camera pixels. Log the actual rendered guide, not synthetic detections.
// Run from project root, using the local-only input manifest from run.mjs.
import {webkit,chromium} from 'playwright';
import fs from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import inputs from './cases.mjs';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
const url='http://127.0.0.1:49175/frame-camera/';
const [folder,engine='webkit',subset='']=process.argv.slice(2);
assert.ok(folder&&['webkit','chromium'].includes(engine));
const output=resolve(folder,engine),root=resolve(process.env.FRAME_LIVE_ROOT||'dist');
await fs.mkdir(output,{recursive:true});
const videos=process.env.FRAME_VIDEO_DIR;
const follow=process.env.FRAME_FOLLOW==='1';
const depth=follow&&process.env.FRAME_FOLLOW_DEPTH==='1';
if(follow)assert.ok(videos&&!process.env.FRAME_BURST_TEST,'Follow mode requires video and no shutter presses');
const manifest=JSON.parse(await fs.readFile(videos?videos+'/clips.json':(process.env.FRAME_QA_DIR||'artifacts/v19')+'/files.json'));
const city=['야간 반영','궁전 야경','관람차 광장','탑 근접','안개 낀 시내','도시와 타워','저녁 방송탑'];
const urban=[0,1,3,4,5,7,8].map((n,i)=>({name:city[i],id:i+28,type:'landscape',file:'artifacts/v21/stuttgart/'+n+'.jpg',cx:[.46,.5,.5,.72,.5,.47,.35][i]}));
const cases=videos?manifest:[...urban,...inputs.map(c=>({...c,file:manifest[c.id].file}))];
const browser=await ({webkit,chromium})[engine].launch({headless:true});
try{for(const c of cases){
 if(subset&&!subset.split(',').includes(String(c.id)))continue;
 const ctx=await browser.newContext({locale:'ko-KR',viewport:{width:393,height:852},serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
 const bytes=videos?null:await fs.readFile(c.file);
 if(videos){
  assert.match(c.id,/^[a-z0-9_-]+$/i);
  assert.ok(c.duration>=4&&c.duration<=30);
  c.fps??=16;
  assert.ok([10,16].includes(c.fps));
  c.frames=c.duration*c.fps;
 }
 await ctx.route('**/*',async r=>{
  const path=r.request().url().split('?')[0];if(!path.startsWith(url))return r.abort();
  const k=path.substring(url.length)||'index.html',file=resolve(root,k);
  if(!file.startsWith(root+sep))return r.abort();
  try{
   if(videos&&/^\d{4}\.jpg$/.test(k))return r.fulfill({body:await fs.readFile(resolve(videos,'frames',c.id,k)),contentType:'image/jpeg'});
   if(!videos&&k==='local.jpg')return r.fulfill({body:bytes,contentType:types[extname(c.file)]});
   let body=await fs.readFile(file);
   if(k==='index.html'){
    // Read-only probes for checking targets against the source crop.
    const html=body.toString().replace('plan=decide()','plan=window.__plan=decide()')
      .replace('objects=objectsInFrame(data.detections)','objects=objectsInFrame(window.__detections=data.detections)')
      .replace('function renderResult(raw){','function renderResult(raw){window.__cameraState=state;');
    assert.ok(html.includes('window.__cameraState')&&html.includes('window.__plan'));body=html;
   }
   await r.fulfill({body,contentType:types[extname(k)]||'application/octet-stream'});
  }catch(error){if(k==='index.html')console.error(error);await r.abort();}
 });
 await ctx.addInitScript(({c,follow})=>{
  window.media=navigator.mediaDevices;window.calls=0;window.taps=0;
  addEventListener('pointerdown',()=>window.taps++);
  media.getUserMedia=async()=>{
   window.calls++;
   if(c.frames){
    const pictures=[];
    for(let i=0;i<c.frames;i+=12){
     const batch=Array.from({length:Math.min(12,c.frames-i)},(_,k)=>{
      const pic=new Image();pic.src='./'+String(i+k).padStart(4,'0')+'.jpg';pictures.push(pic);return pic.decode();
     });
     await Promise.all(batch);
    }
    const cv=document.createElement('canvas'),g=cv.getContext('2d');
    cv.width=pictures[0].naturalWidth;cv.height=pictures[0].naturalHeight;
    window.motion={w:cv.width,h:cv.height};window.sourceFrame=-1;
    window.pan=[0,0];window.span=.68;
    const draw=()=>{
     const i=window.begin?Math.min(c.frames-1,Math.floor((performance.now()-window.begin)*c.fps/1000)):0;
     if(i!==window.sourceFrame||!window.begin){
      if(follow){
       const s=window.span,t=i/c.fps,w=cv.width,h=cv.height;
       const [x,y]=window.pan;
       const left=.5+s*(x+.004*Math.sin(6.7*t)-.5);
       const top=.5+s*(y+.004*Math.cos(4.3*t)-.5);
       g.drawImage(pictures[i],left*w,top*h,s*w,s*h,0,0,w,h);
      }else g.drawImage(pictures[i],0,0);
     }
     window.sourceFrame=i;
    };
    draw();const timer=setInterval(draw,12),stream=cv.captureStream(24);
    stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));return stream;
   }
   const image=new Image();image.src='./local.jpg';await image.decode();
   const cv=document.createElement('canvas'),g=cv.getContext('2d');cv.width=900;cv.height=1200;
   const clamp=(a,b,z)=>Math.max(b,Math.min(z,a)),w=image.naturalWidth,h=image.naturalHeight;
   const s=c.box&&c.type!=='landscape'?Math.min(.94,c.scale):.94;
   const fw=Math.min(w,h*.75)*s,fh=fw/.75;
   const left=clamp((c.cx??c.box.x)*w-(c.cx ? .5 : c.dx)*fw,.018*fw,w-fw- .018*fw);
   const top=clamp((c.cx ? .5 : c.box.y)*h-(c.cx ? .5 : c.dy)*fh,.018*fh,h-fh-.018*fh);
   const travel=(left>=(w-fw)/2?-1:1)*Math.min(.075,Math.max(left,w-fw-left)/fw-.013);
   window.motion={left,top,fw,fh,w,h,travel};
   const draw=()=>{
    const t=window.begin?(performance.now()-window.begin)/1000:0;
    const dx=.007*Math.sin(t*7.3)+.003*Math.cos(t*14.1)+travel*clamp((t-3.1)/.8,0,1);
    const dy=.006*Math.cos(t*9.7);
    g.drawImage(image,left+dx*fw,top+dy*fh,fw,fh,0,0,cv.width,cv.height);
    window.offset=[dx,dy];
   };
   draw();const timer=setInterval(draw,65);const stream=cv.captureStream(16);
   stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));return stream;
  };
 },{c,follow});
 await page.goto(url);await page.waitForSelector('body[data-camera-mode=camera] #shutter',{timeout:14000});
 await page.evaluate(({follow,depth})=>{
  const q=s=>document.querySelector(s),f=q('#viewfinder');
  const vis=e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility==='visible'&&getComputedStyle(e).opacity!=='0';
  const position=e=>{if(!vis(e))return null;const p=e.getBoundingClientRect(),r=f.getBoundingClientRect();return [(p.x+p.width/2-r.x)/r.width,(p.y+p.height/2-r.y)/r.height]};
  window.readings=[];window.detail=[];window.begin=performance.now();
  const check=document.createElement('canvas');check.width=16;check.height=16;
  const pixels=check.getContext('2d',{willReadFrequently:true});
  const coords=()=>({dot:position(q('[data-aim=point],.aimMarks circle:last-child')),ring:position(q('[data-aim=center],.aimMarks circle:first-of-type'))});
  if(window.sourceFrame!=null)window.fast=setInterval(()=>window.detail.push({t:Math.round(performance.now()-begin),...coords()}),33);
  const sample=()=>{
   const state=window.__cameraState??{},m=state.cueMemory?.current||{},p=window.__plan;
   const subject=p?.point;
   const person=f.dataset.phase==='portrait';
   const nose=state.projected?.[0];
   let signature;
   if(window.sourceFrame!=null){
    pixels.drawImage(q('#video'),0,0,16,16);
    signature=pixels.getImageData(0,0,16,16).data.reduce((sum,n)=>(sum*31+n)|0,0);
   }
   window.readings.push({t:Math.round(performance.now()-begin),frame:+f.dataset.trackingFrame,source:window.sourceFrame,signature,
    phase:f.dataset.phase,kind:m.kind,arrow:m.arrow,shown:!!vis(q('#tipTitle')),text:q('#tipTitle')?.innerText,off:window.offset,
    ...coords(),...(follow?{pan:[...window.pan],check:!!vis(q('#compositionMarks [data-aligned]')),
      centered:!!vis(q('[data-centered]')),ready:!!vis(q('#finderTip.matched')),
      reason:p?.point&&[!!p.point.clipped,!!p.point.uncertain,!!p.point.members?.some(m=>m.lost)],
      span:window.span,align:p?.aligned}:{}),
    marks:!!vis(q('#compositionMarks [data-aligned],#sceneGuide path')),body:q('#skeleton line')?.getAttribute?.('x1')||null,
    target:state.composition?.targetX,detected:!!m.detected,
    focus:person&&nose?[nose.x,nose.y]:subject?[subject.x,subject.y]:null,subject:person?'person':subject?.type??(p?.third?'horizon':null),
    ...(window.sourceFrame==null?{}:{
      subjects:subject?.members?.map(o=>[o.label,o.x,o.y,o.w,o.h,o.source,!!o.lost]),
      boxes:window.__detections?.map(({categories:[c],boundingBox:b,sw,sh})=>[c.categoryName,c.score,(b.originX+b.width/2)/sw,(b.originY+b.height/2)/sh,b.width/sw,b.height/sh]),
      cue:m.stage,crop:p&&[p.cx,p.cy,p.span],corners:!!vis(q('[data-corner]'))
    }),zoom:p?.zoom,light:Math.round(state.scene?.brightness??0)});
   // Closed loop: only screen coordinates drive the simulated photographer.
   // Pan at most 2% of the finder per 100 ms. Never sample outside the movie.
   if(follow&&performance.now()-begin>=800){
    const {dot,ring}=coords();
    const text=q('#tipTitle')?.innerText||'';
    const back=/뒤로 이동|물러나|더 높이 들/.test(text);
    const closer=/가까이 이동|앞으로 이동|가까이 다가/.test(text);
    if(depth&&(back&&window.span<.97||closer&&window.span>.56)){
     // Field-of-view approximation only. The original film limits travel.
     const old=window.span;
     window.span=Math.max(.56,Math.min(.97,old+(back?.025:-.025)));
     window.pan=window.pan.map(x=>x*old/window.span);
    }else if(dot&&ring&&!(depth&&text.includes('잠시 그대로'))){
     const v=dot.map((n,i)=>n-ring[i]),d=Math.hypot(...v);
     if(d>.021)window.pan=window.pan.map((x,i)=>x+v[i]*Math.min(.29,.02/d));
    }
    const limit=depth?Math.min(.22,.5/window.span-.505):.22;
    window.pan=window.pan.map(x=>Math.max(-limit,Math.min(limit,x)));
   }
  };
  sample();window.timer=setInterval(sample,100);
 },{follow,depth});
 if(videos){
  const waitUntil=async ms=>page.evaluate(ms=>new Promise(r=>setTimeout(r,Math.max(0,begin+ms-performance.now()))),ms);
  if(process.env.FRAME_BURST_TEST==='1'){
   // A separate playback with a real shutter press. No subject selection.
   // Never include it in the zero-input motion scores.
   await waitUntil(c.duration*550);
   assert.equal(await page.evaluate(()=>window.taps),0);
   await page.click('#shutter');
   await page.waitForSelector('#photoDialog[open]',{timeout:10000});
   const check=await page.evaluate(()=>{
    const state=window.__cameraState;
    return {calls:window.calls,taps:window.taps,caption:document.querySelector('#photoQuality').textContent,
      shots:state.photos.filter(p=>p.burstId===state.photo.burstId).map(p=>({
        index:p.burstIndex,best:!!p.bestPick,compared:!!p.comparedFraming,score:p.quality.framing?.score,
        size:p.blob.size,stored:p.persisted!==false
      }))};
   });
   await fs.writeFile(output+'/'+c.id+'-burst.json',JSON.stringify(check,null,2));
   await page.screenshot({path:output+'/'+c.id+'-burst.png'});
   assert.deepEqual(errors,[]);
   assert.equal(check.calls,1);
   assert.equal(check.shots.length,3);
   assert.equal(check.shots.filter(s=>s.best).length,1);
   assert.ok(check.shots.some(s=>s.best&&s.compared));
   assert.ok(check.shots.every(s=>s.stored&&s.size>0&&Number.isFinite(s.score)));
   console.log(engine,c.id,check.caption);
   continue;
  }
  for(const fraction of [.2,.5,.8]){
   await waitUntil(c.duration*1000*fraction);
   await page.screenshot({path:output+'/'+c.id+'-'+Math.round(fraction*100)+'.png'});
  }
  await waitUntil(c.duration*1000-15);
 }else{
  await page.waitForTimeout(2600);await page.screenshot({path:output+'/'+c.id+'.png'});
  await page.waitForTimeout(2850);
 }
 const d=await page.evaluate(()=>{clearInterval(timer);clearInterval(window.fast);return {calls,taps,motion,readings,detail:window.detail}});
 assert.equal(d.calls,1);assert.equal(d.taps,0);assert.deepEqual(errors,[]);
 if(videos){
  assert.ok(d.readings.at(-1).source>=c.frames-4);
  const distinct=new Set(d.readings.map(r=>r.signature)).size;
  assert.ok(distinct>=c.duration*7,'Frozen video input: '+c.id+' '+distinct+' distinct samples');
 }
 await fs.writeFile(output+'/'+c.id+'.json',JSON.stringify({name:c.name,id:c.id,type:c.type,box:c.box,follow,depth,...d},(k,v)=>typeof v==='number'?+v.toFixed(5):v));
 console.log(engine,c.id,c.name,[...new Set(d.readings.map(r=>r.phase+'-'+r.kind+'-'+r.subject))].join(','));
 }finally{await ctx.close()}
}}finally{await browser.close()}
