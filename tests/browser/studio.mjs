import {chromium,webkit} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const url=process.env.FRAME_TEST_URL||'http://127.0.0.1:4182/';
const engine=process.env.FRAME_WEBKIT==='1'?'webkit':'chromium';
const out=process.env.FRAME_TEST_OUTPUT||'artifacts/browser/'+engine+'/studio';
await mkdir(out,{recursive:true});
const browser=await ({chromium,webkit})[engine].launch({headless:true});
const ctx=await browser.newContext({locale:'ko-KR',viewport:{width:393,height:852},serviceWorkers:'block'});
await ctx.addInitScript(()=>{
  window.devices=navigator.mediaDevices;
  window.devices.getUserMedia=async()=>{
    if(!location.search.includes('video'))throw new DOMException('Denied fixture','NotAllowedError');
    const c=document.createElement('canvas');c.width=480;c.height=640;
    const im=new Image();im.src=new URL('assets/demo-portrait.jpg',location.href);await im.decode();
    const draw=()=>c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    draw();window.interval=setInterval(draw,100);return c.captureStream(10);
  };
  window.sharing=[];
  Object.defineProperty(navigator,'canShare',{value:()=>true});
  Object.defineProperty(navigator,'share',{value:({files})=>{window.sharing=files.map(f=>[f.name,f.type,f.size]);}});
});
const page=await ctx.newPage(),errors=[],passes=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message));
const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
const $=q=>page.locator(q),click=q=>$(q).click(),visible=q=>$(q).waitFor({state:'visible'});
const pass=name=>{console.log('PASS',name);passes.push(name);};
async function axe(id){
  if(!await page.evaluate(()=>!!window.axe))await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
  const issues=await page.evaluate(async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]);});
  assert.deepEqual(issues,[],id+' '+JSON.stringify(issues));
}
const db=()=>page.evaluate(async()=>{
  const read=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  const conn=await read(indexedDB.open('frame-camera',1));
  const rows=await read(conn.transaction('photos').objectStore('photos').getAll());conn.close();
  for(const row of rows)for(const [key,data] of Object.entries(row.binaryPhoto??{}))row[key]=new Blob([data.bytes],{type:data.type});
  async function digest(blob){return blob?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join(''):null;}
  return Promise.all(rows.sort((a,b)=>a.created-b.created).map(async p=>({
    type:p.blob.type,film:p.filmId,strength:p.filmStrength,source:await digest(p.originalBlob),hash:await digest(p.blob),
    story:p.storyId,index:p.storyIndex,print:p.print,burst:p.burstId,best:p.bestPick,fav:p.favorite
  })));
});
async function film(id,amount=100,edit=false){
  await click(edit?'#editFilmBtn':'#filmBtn');await click('[data-film="'+id+'"]');
  if(id!=='original')await $('#filmAmount').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}));},amount);
  await click('#applyFilm');await $('#filmDialog').waitFor({state:'hidden',timeout:60000});
}
try{
  await page.goto(url);await click('#gateDemo');await visible('#skeleton line:first-child');
  await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
  assert.equal(await $('#passMode').textContent(),'부탁');await shot('01-camera');
  await click('#passMode');await click('[data-side="0.33"]');await shot('02-setup');await axe('pass');
  await click('#lockShot');await visible('#ghost');
  assert.equal(await $('#passMode').getAttribute('aria-pressed'),'true');
  await shot('03-pass');await click('#photoMode');assert.ok(!await $('#ghost').isVisible());
  pass('Korean pass setup, reference, accessible sheet and clean exit');
  await click('#filmBtn');await click('[data-film="silverdelta"]');
  await page.waitForFunction(()=>document.querySelector('[data-film="silveracros"] canvas').width===96);
  assert.equal(await $('#filmStrip button').count(),16);
  await shot('04-film');await axe('film');
  await click('#filmCompare');await page.keyboard.press('Escape');
  assert.ok(!await $('#filmPreview').isVisible());pass('15 film previews, original comparison, cancel and accessible film sheet');
  await film('silverdelta');await visible('#filmPreview');
  console.log('PREVIEW',await $('#filmPreview').getAttribute('data-renderer'));
  await shot('05-silver');
  await click('#shutter');await visible('#photoDialog');
  let [first]=await db();assert.ok(first.source&&first.source!==first.hash&&first.type==='image/png');
  await shot('06-review');await axe('review');
  await click('#pairBtn');await page.waitForFunction(()=>window.sharing.length===2);
  assert.equal(await page.evaluate(()=>window.sharing[1][1]),'image/png');
  await click('#rawBtn');await click('#sharePhotoBtn');await page.waitForFunction(()=>window.sharing.length===1);
  assert.match(await page.evaluate(()=>window.sharing[0][0]),/-original.png$/);
  pass('Captured original and film are saved atomically, each can be shared or both together');
  await film('gold200',64,true);
  let [second]=await db();assert.equal(second.source,first.source);assert.notEqual(first.hash,second.hash);assert.equal(second.strength,.64);
  await film('silverdelta',100,true);
  const [third]=await db();assert.equal(third.source,first.source);assert.equal(third.hash,first.hash);
  await click('#favoriteBtn');await page.waitForFunction(()=>document.querySelector('#favoriteBtn').disabled===false);
  await click('#photoDialog .close-dialog');await page.reload();await click('#exitFocusBtn');await click('[data-show="picks"]');
  await click('.gallery-item');await visible('#rawBtn');assert.ok((await db())[0].fav);await click('#photoDialog .close-dialog');
  pass('Non-cumulative re-edit A → B → A, favorite and pair survive reload');
  await click('#galleryView .page-heading .back-studio');await click('#gateDemo');await visible('#skeleton line:first-child');
  await click('#exitFocusBtn');await click('.gallery-item');await click('#repeatBtn');
  await visible('#passFrame');await click('[data-side="0.67"]');await click('#lockShot');
  assert.equal(await $('#passMode').getAttribute('aria-pressed'),'true');
  assert.equal(await $('#anchor').evaluate(e=>e.style.left),'67%');
  await visible('#filmPreview');await click('#photoMode');
  pass('Saved framing and film reopen as a position-adjustable reference');
  await click('#storyMode');await shot('07-stories');await axe('stories');await click('[data-plan="journey"]');
  await shot('08-story');
  for(let i=0;i<3;i++){
    await page.waitForFunction(i=>document.querySelector('#shootStatus span').textContent===(i+1)+' / 3',i);
    await click('#shutter');
  }
  await visible('#proof');await page.waitForFunction(()=>document.querySelector('#proof').naturalHeight===1920);
  await shot('09-paper');await axe('print');
  await click('[data-layout="strip"]');await page.waitForFunction(()=>!document.querySelector('#savePrint').disabled);
  await click('#savePrint');await visible('#photoDialog');
  const records=await db(),story=records.filter(r=>r.story);
  assert.deepEqual(story.map(r=>r.index),[0,1,2]);assert.equal(records.filter(r=>r.print).length,1);
  assert.ok(story.every(x=>x.source&&x.film==='gold200'));
  await click('#photoDialog .close-dialog');await click('#exitFocusBtn');await click('[data-show="stories"]');
  assert.equal(await $('.gallery-item').count(),4);await page.waitForFunction(()=>document.querySelector('.gallery-item img').naturalWidth>0);await shot('10-gallery');await axe('saved-gallery');
  pass('Guided story advances three times, switches print layouts and preserves all three originals');
  await page.goto(url);
  const fixture=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=1704;c.height=2272;
    const g=c.getContext('2d');g.fillStyle='#1537e3';g.fillRect(0,0,c.width,c.height);
    g.fillStyle='#fa3621';g.fillRect(52,12,710,1960);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.91));
    return {bytes:Array.from(new Uint8Array(await blob.arrayBuffer())),hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join('')};
  });
  await $('#fileInput').setInputFiles({name:'source.jpg',mimeType:'image/jpeg',buffer:Buffer.from(fixture.bytes)});
  await page.waitForFunction(()=>document.body.dataset.cameraMode==='upload'&&document.querySelector('#sampleImage').naturalWidth===1704);
  await film('cinema500t',80);await visible('#filmPreview');await click('#shutter');await visible('#photoDialog');
  await page.waitForFunction(()=>document.querySelector('#capturedPreview').naturalHeight>0);
  assert.deepEqual(await $('#capturedPreview').evaluate(e=>[e.naturalWidth,e.naturalHeight]),[1704,2272]);
  assert.equal((await db()).at(-1).source,fixture.hash);
  await click('#pairBtn');await page.waitForFunction(()=>window.sharing.length===2);
  assert.deepEqual(await page.evaluate(()=>window.sharing.map(f=>f[1])),['image/png','image/jpeg']);
  pass('Imported JPEG SHA-256 unchanged, full 1704 × 2272 export and correct share types');
  await page.goto(url+'?video');await page.waitForFunction(()=>document.body.dataset.cameraMode==='camera');
  await visible('#filmPreview');await click('#shutter');await visible('#photoDialog');
  const burst=(await db()).filter(x=>x.burst);
  assert.equal(burst.length,3);assert.equal(burst.filter(x=>x.best).length,1);
  assert.ok(burst.every(x=>x.source&&x.film==='cinema500t'));
  pass('Simulated live camera opens with chosen film and keeps three original/film pairs with one best pick');
  await click('#photoDialog .close-dialog');
  for(const [width,height] of [[320,568],[852,393],[393,852]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(200);
    for(const selector of ['#passMode','#storyMode','#filmBtn','#shutter','#lensQuick button:nth-child(2)']){
      const hit=await $(selector).evaluate(e=>{const b=e.getBoundingClientRect();return b.width>=44&&b.height>=44&&e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));});
      assert.ok(hit,selector+' '+width);
    }
    await shot('size-'+width);
  }
  pass('Mode, zoom, film and shutter controls work at compact, landscape and portrait sizes');
  await page.goto(url);await click('#gateDemo');await visible('#skeleton line:first-child');
  await page.evaluate(()=>{IDBObjectStore.prototype.put=function(){throw new DOMException('Full','QuotaExceededError');};});
  const count=(await db()).length;
  await click('#shutter');await visible('#photoStorageWarning');await visible('#rawBtn');
  await click('#pairBtn');await page.waitForFunction(()=>window.sharing.length===2);
  assert.equal((await db()).length,count);
  pass('Quota failure warns visibly and both files remain exportable');
  // Reload without a stored film to force a fresh renderer without a GPU.
  await page.addInitScript(()=>{
    localStorage.removeItem('frame-film');
    const context=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(this.id==='filmPreview'&&type==='webgl2')return null;
      return context.call(this,type,...args);
    };
    window.Worker=undefined;
  });
  await page.reload();await click('#gateDemo');await visible('#skeleton line:first-child');
  await film('silverdelta');await visible('#filmPreview');
  assert.equal(await $('#filmPreview').getAttribute('data-renderer'),'cpu');
  await click('#shutter');await visible('#rawBtn');
  const fallback=(await db()).at(-1);assert.equal(fallback.hash,first.hash);
  assert.equal(fallback.source,first.source);
  pass('CPU preview and worker-free export reproduce the same monochrome file');
  assert.deepEqual(errors,[]);
} catch(e){await shot('failure');console.error(e.message,errors);throw e;}
finally{await writeFile(out+'/report.json',JSON.stringify({engine,passes,errors},null,2));await browser.close();}
