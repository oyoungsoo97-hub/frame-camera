import {chromium,webkit} from 'playwright';
import fs from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {createServer} from 'node:http';
import cases from './cases.mjs';
import {assess} from './measure.mjs';
import assert from 'node:assert/strict';
const [name='v18',engine='chromium',subset='']=process.argv.slice(2);
assert.match(name,/^[a-zA-Z0-9_-]+$/);
assert.ok(['chromium','webkit'].includes(engine));
const work=process.env.FRAME_QA_DIR||'artifacts/v19',files=JSON.parse(await fs.readFile(work+'/files.json')),out=work+'/'+name;
const root=resolve(name.startsWith('v18')?work+'/baseline/dist':'dist');
assert.ok(subset===''||subset.split(',').every(i=>/^\d+$/.test(i)&&Number(i)<cases.length));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const srv=createServer(async(req,res)=>{
 try{
 const u=new URL(req.url,'http://localhost'),file=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!file.startsWith(root+sep)||req.method!=='GET')throw Error('invalid path');
 const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404).end()}
});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+srv.address().port+'/';
await fs.mkdir(out,{recursive:true});
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function frame(c,w,h,scale,cx,cy){
 const ratio=c.aspect*h/w;
 const width=Math.min(1,ratio)*scale,height=Math.min(1,1/ratio)*scale;
 return {x:clamp(cx-width/2,0,1-width),y:clamp(cy-height/2,0,1-height),w:width,h:height,scale};
}
function follow(c,w,h,f,r){
 let cx=f.x+f.w/2,cy=f.y+f.h/2,s=f.scale;
 // The simulated operator knows only the visible directions and dot/ring separation.
 if(r.kind==='pan'&&['←','→'].includes(r.arrow))cx+=(r.arrow==='→'?1:-1)*clamp(Math.abs(r.dx??.06),.035,.13)*f.w;
 else if(r.kind==='vertical'&&['↑','↓'].includes(r.arrow))cy+=(r.arrow==='↓'?1:-1)*clamp(Math.abs(r.dy??.055),.035,.105)*f.h;
 else if(r.kind==='distance'&&r.text.match(/back/i))s=Math.min(1,s*1.10);
 else if(r.kind==='distance'&&r.text.match(/closer/i))s=Math.max(.22,s/1.10);
 else return null;
 return frame(c,w,h,s,cx,cy);
}
const subsetIds=subset?subset.split(',').map(Number):null;
const todo=cases.filter(c=>!subsetIds||subsetIds.includes(c.id)),reports=[];
async function run(b,c){
 const {file,w,h}=files[c.id];
 assert.ok(file&&w>0&&h>0);
 let f=frame(c,w,h,c.scale,.5,.5);
 f=frame(c,w,h,c.scale,c.box.x+(.5-c.dx)*f.w,c.box.y+(.5-c.dy)*f.h);
 const page=await b.newPage({viewport:{width:393,height:852},serviceWorkers:'block',locale:'en-US',reducedMotion:'reduce'}),errors=[];
 page.setDefaultTimeout(20000);
 page.on('pageerror',e=>errors.push(e.message));
 try{
 const bytes=(await fs.readFile(file)).toString('base64');
 await page.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.protocol==='blob:'||u.protocol==='data:')return r.continue();
   if(u.origin+'/'!==url||r.request().method()!=='GET')return r.abort();
   if(u.pathname==='/'){
     const res=await r.fetch(),src=await res.text();
     // Log observations only. Never inject landmarks, set target or choose an instruction.
     const mark=src.match(/state\.cueMemory=settleCue\([^;]+;/)?.[0];
     assert.ok(mark);
     return r.fulfill({response:res,body:src.replace(mark,mark+'{const r=state.cueMemory.current;window.__qa={kind:r.kind,style:state.style,crop:state.composition?.crop,pose:state.pose,ready:r.ready,light:state.scene?.brightness,points:state.projected?.map(p=>[+p.x.toFixed(3),+p.y.toFixed(3),+p.visibility.toFixed(2)])};}')});
   }
   return r.continue();
 });
 await page.addInitScript(async ({src,f,aspect})=>{
   window.testMedia=navigator.mediaDevices;
   window.testMedia.getUserMedia=async()=>{
    const img=new Image();img.src=src;await img.decode();
    const cv=document.createElement('canvas'),ctx=cv.getContext('2d');
    cv.height=1024;cv.width=Math.round(1024*aspect);
    window.feed=cv;window.rect=f;
    window.paint=ff=>{
     if(ff)window.rect=ff;
     const a=window.rect;
     ctx.drawImage(img,a.x*img.width,a.y*img.height,a.w*img.width,a.h*img.height,0,0,cv.width,cv.height);
    };
    window.paint();const t=setInterval(()=>window.paint(),85);
    const stream=cv.captureStream(12);stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(t));
    return stream;
   };
 },{src:'data:image/'+(file.endsWith('.png')?'png':'jpeg')+';base64,'+bytes,f,aspect:c.aspect});
 await page.goto(url);await page.waitForFunction(()=>document.body.dataset.cameraMode==='camera');
 if(c.aspect!==.75){await page.locator('#ratioBtn').click();await page.locator('[data-ratio='+(c.aspect===1?'square':'wide')+']').click()}
 const key=String(c.id).padStart(2,'0'),trace=[];
 async function photo(s){
  const buf=await page.evaluate(()=>window.feed.toDataURL('image/jpeg',.965).split(',')[1]);
  await fs.writeFile(out+'/'+key+'-'+s+'.jpg',Buffer.from(buf,'base64'));
 }
 await photo('start');
 let reason='limit';
 for(let i=0;i<=10;i++){
   const before=await page.evaluate(f=>{window.paint(f);return Number(document.querySelector('#viewfinder').dataset.trackingFrame)||0},f);
   await page.waitForFunction(n=>window.__qa&&+document.querySelector('#viewfinder').dataset.trackingFrame>=n,before+(i?9:10),{timeout:50000,polling:50});
   let row=await page.evaluate(()=>{
    const fig=document.querySelector('#viewfinder').getBoundingClientRect();
    const [target,dot]=[...document.querySelectorAll('#movementGuide .aimMarks circle')].map(e=>e.getBoundingClientRect());
    return {...window.__qa,arrow:document.querySelector('#tipIcon').textContent,text:document.querySelector('#tipTitle').innerText,
      ...(target&&dot?{dx:(target.x+target.width/2-dot.x-dot.width/2)/fig.width,dy:(target.y+target.height/2-dot.y-dot.height/2)/fig.height}:{}),
      shown:document.querySelector('#viewfinder').dataset.guideStep};
   });
   trace.push({...row,f,review:assess(c,f)});
   if(!i)await page.screenshot({path:out+'/'+key+'-cue.png'});
   const g=follow(c,w,h,f,row);
   if(!g){reason=row.kind;break}
   const diff=a=>Math.hypot(g.x-a.x,g.y-a.y,g.w-a.w,g.h-a.h);
   if(diff(f)<.0005){reason='boundary';break}
   if(trace.slice(0,-1).some(t=>diff(t.f)<.004)){reason='loop';break}
   f=g;
 }
 await photo('end');
 await page.screenshot({path:out+'/'+key+'-end.png'});
 const r={id:c.id,name:c.name,type:c.type,engine,reason,errors,trace};
 if(process.env.SNAP==='1'){
   await page.locator('#shutter').click();
   await page.waitForFunction(()=>document.querySelector('#photoDialog').open&&document.querySelector('#capturedPreview').naturalWidth>0);
   const result=await page.locator('#capturedPreview').evaluate(async img=>{await img.decode();const res=await fetch(img.src),buf=await res.blob();return new Promise(done=>{const rd=new FileReader();rd.onload=()=>done(rd.result);rd.readAsDataURL(buf)})});
   const ext=result.startsWith('data:image/png')?'png':'jpg';r.shot=key+'-shot.'+ext;
   await fs.writeFile(out+'/'+r.shot,Buffer.from(result.split(',')[1],'base64'));
 }
 assert.deepEqual(errors,[]);
 await fs.writeFile(out+'/'+key+'.json',JSON.stringify(r,null,2));
 console.log(key,reason,trace.map(t=>t.kind+(t.arrow||'')).join(' '),trace[0].review.pass+'→'+trace.at(-1).review.pass,trace.at(-1).text);
 reports.push(r);
 }finally{await page.close()}
}
async function lane(){
 const b=await (engine==='webkit'?webkit:chromium).launch({headless:true});
 try{while(todo.length){const c=todo.shift();try{await run(b,c)}catch(e){console.error('FAIL',c.id,e.message.slice(0,320));process.exitCode=1}}}finally{await b.close()}
}
try{await Promise.all(Array.from({length:+process.env.LANES||2},lane))}finally{srv.close()}
