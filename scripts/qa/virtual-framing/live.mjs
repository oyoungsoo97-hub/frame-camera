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
const manifest=JSON.parse(await fs.readFile((process.env.FRAME_QA_DIR||'artifacts/v19')+'/files.json'));
const city=['야간 반영','궁전 야경','관람차 광장','탑 근접','안개 낀 시내','도시와 타워','저녁 방송탑'];
const urban=[0,1,3,4,5,7,8].map((n,i)=>({name:city[i],id:i+28,type:'landscape',file:'artifacts/v21/stuttgart/'+n+'.jpg',cx:[.46,.5,.5,.72,.5,.47,.35][i]}));
const cases=[...urban,...inputs.map(c=>({...c,file:manifest[c.id].file}))];
const browser=await ({webkit,chromium})[engine].launch({headless:true});
try{for(const c of cases){
 if(subset&&!subset.split(',').includes(String(c.id)))continue;
 const ctx=await browser.newContext({locale:'ko-KR',viewport:{width:393,height:852},serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
 const bytes=await fs.readFile(c.file);
 await ctx.route('**/*',async r=>{
  const path=r.request().url().split('?')[0];if(!path.startsWith(url))return r.abort();
  const k=path.substring(url.length)||'index.html',file=resolve(root,k);
  if(!file.startsWith(root+sep))return r.abort();
  try{
   if(k==='local.jpg')return r.fulfill({body:bytes,contentType:types[extname(c.file)]});
   let body=await fs.readFile(file);
   if(k==='index.html'){
    // Two read-only probes for checking targets against the source crop.
    const html=body.toString().replace('function showPlan(){plan=decide();','function showPlan(){plan=decide();window.__plan=plan;')
      .replace('function renderResult(raw){','function renderResult(raw){window.__cameraState=state;');
    assert.ok(html.includes('window.__cameraState')&&html.includes('window.__plan'));body=html;
   }
   await r.fulfill({body,contentType:types[extname(k)]||'application/octet-stream'});
  }catch{await r.abort();}
 });
 await ctx.addInitScript(c=>{
  window.media=navigator.mediaDevices;window.calls=0;window.taps=0;
  addEventListener('pointerdown',()=>window.taps++);
  media.getUserMedia=async()=>{
   window.calls++;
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
 },c);
 await page.goto(url);await page.waitForSelector('body[data-camera-mode=camera] #shutter',{timeout:14000});
 await page.evaluate(()=>{
  const q=s=>document.querySelector(s),f=q('#viewfinder');
  const vis=e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility==='visible'&&getComputedStyle(e).opacity!=='0';
  const position=e=>{if(!vis(e))return null;const p=e.getBoundingClientRect(),r=f.getBoundingClientRect();return [(p.x+p.width/2-r.x)/r.width,(p.y+p.height/2-r.y)/r.height]};
  window.readings=[];window.begin=performance.now();
  const sample=()=>{
   const state=window.__cameraState??{},m=state.cueMemory?.current||{},p=window.__plan;
   const subject=p?.point;
   const person=f.dataset.phase==='portrait';
   const nose=state.projected?.[0];
   window.readings.push({t:Math.round(performance.now()-begin),frame:+f.dataset.trackingFrame,
    phase:f.dataset.phase,kind:m.kind,arrow:m.arrow,shown:!!vis(q('#tipTitle')),text:q('#tipTitle')?.innerText,off:window.offset,
    dot:position(q('[data-aim=point],.aimMarks circle:last-child')),ring:position(q('[data-aim=center],.aimMarks circle:first-of-type')),
    marks:!!vis(q('#compositionMarks [data-aligned],#sceneGuide path')),body:q('#skeleton line')?.getAttribute?.('x1')||null,
    target:state.composition?.targetX,detected:!!m.detected,
    focus:person&&nose?[nose.x,nose.y]:subject?[subject.x,subject.y]:null,subject:person?'person':subject?.type??(p?.third?'horizon':null),
    zoom:p?.zoom,light:Math.round(state.scene?.brightness??0)});
  };
  sample();window.timer=setInterval(sample,100);
 });
 await page.waitForTimeout(2600);await page.screenshot({path:output+'/'+c.id+'.png'});
 await page.waitForTimeout(2850);
 const d=await page.evaluate(()=>{clearInterval(timer);return {calls,taps,motion,readings}});
 assert.equal(d.calls,1);assert.equal(d.taps,0);assert.deepEqual(errors,[]);
 await fs.writeFile(output+'/'+c.id+'.json',JSON.stringify({name:c.name,id:c.id,type:c.type,box:c.box,...d},(k,v)=>typeof v==='number'?+v.toFixed(5):v));
 console.log(engine,c.id,c.name,[...new Set(d.readings.map(r=>r.phase+'-'+r.kind+'-'+r.subject))].join(','));
 }finally{await ctx.close()}
}}finally{await browser.close()}
