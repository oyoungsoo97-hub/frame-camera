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
  const conn=await read(indexedDB.open('frame-camera'));
  const rows=await read(conn.transaction('photos').objectStore('photos').getAll());conn.close();
  for(const row of rows)for(const [key,data] of Object.entries(row.binaryPhoto??{}))row[key]=new Blob([data.bytes],{type:data.type});
  async function digest(blob){return blob?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join(''):null;}
  return Promise.all(rows.sort((a,b)=>a.created-b.created).map(async p=>({
    type:p.blob.type,film:p.filmId,strength:p.filmStrength,source:await digest(p.originalBlob),hash:await digest(p.blob),
    story:p.storyId,index:p.storyIndex,print:p.print,burst:p.burstId,best:p.bestPick,fav:p.favorite,picked:!!p.pickedAt,why:p.pickReason,idx:p.burstIndex
  })));
});
async function film(id,amount=100,edit=false){
  await click(edit?'#editFilmBtn':'#filmBtn');await click('[data-film="'+id+'"]');
  if(id!=='original')await $('#filmAmount').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}));},amount);
  await click('#applyFilm');await $('#filmDialog').waitFor({state:'hidden',timeout:60000});
}
try{
  // The WebKit CPU fallback loads a WASM factory on the document. Test
  // a second instance outside the camera so the loaders cannot race.
  await page.goto(url+'support.html');
  await page.evaluate(async()=>{
    const {EyeCheck}=await import(new URL('./eye-check.js',location.href).href);
    window.testEyes=new EyeCheck();
  });
  await page.evaluate(()=>window.testEyes.init());
  // One crop repeated in four places tests multi-face inference, not
  // recognition accuracy across a population.
  await page.evaluate(async()=>{
    const image=new Image();image.src='./assets/demo-portrait.jpg';await image.decode();
    const c=document.createElement('canvas');c.width=c.height=640;
    const ctx=c.getContext('2d'),size=image.naturalWidth*.298;
    for(let i=0;i<4;i++)ctx.drawImage(image,image.naturalWidth*.414,image.naturalHeight*.12,size,size,(i%2)*320,Math.floor(i/2)*320,320,320);
    window.testGroup=c;
  });
  const detected=await page.evaluate(async()=>{
    const reading=await window.testEyes.check(window.testGroup,null,false,true);
    return {...reading,worker:!!window.testEyes.runner};
  });
  await page.evaluate(()=>window.testEyes.close());
  assert.equal(detected.faces,4);
  assert.equal(detected.open+detected.closed+detected.uncertain,4);
  pass('Bundled face model analyses all four positions of a repeated local portrait ('+(detected.worker?'worker':'document')+')');
  const recovered=await page.evaluate(async()=>{
    const {EyeCheck}=await import(new URL('./eye-check.js',location.href).href);
    const model=new EyeCheck();
    let attempts=0;
    model.runner.init=async()=>{};
    model.runner.detect=async()=>{attempts++;throw Error('Unavailable worker texture');};
    await model.init();
    try{
      const first=await model.check(window.testGroup,null,false,true);
      const next=await model.check(window.testGroup,null,false,true);
      return [attempts,first.faces,next.faces,!!model.runner];
    }finally{model.close();}
  });
  assert.deepEqual(recovered,[1,4,4,false]);
  pass('First worker frame fails, real document inference recovers the same four faces and the next frame');
  await page.goto(url);await click('#gateDemo');await visible('#skeleton line:first-child');
  await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')});
  assert.equal(await $('#passMode').textContent(),'부탁');await shot('01-camera');
  await click('#passMode');await click('[data-side="0.33"]');await shot('02-setup');await axe('pass');
  await click('#lockShot');await visible('#ghost');
  assert.equal(await $('#passMode').getAttribute('aria-pressed'),'true');
  await shot('03-pass');
  await visible('#shootStatus[data-step="2"]');
  // Distinguish the saved background from an identical live demo frame.
  const saved=await $('#ghost').evaluate(c=>{
    const g=c.getContext('2d');g.fillStyle='red';g.fillRect(0,0,3,3);return c.toDataURL();
  });
  await click('#shootStatus');await visible('#refreshPass');
  assert.equal(await $('#passImage').evaluate(c=>c.toDataURL()),saved);
  await click('#refreshPass');
  assert.notEqual(await $('#passImage').evaluate(c=>c.toDataURL()),saved);
  await page.keyboard.press('Escape');
  await click('#shootStatus');await visible('#refreshPass');
  await click('[data-side="0.67"]');await shot('adjust');await click('#lockShot');
  assert.equal(await $('#ghost').evaluate(c=>c.toDataURL()),saved);
  assert.equal(await $('#anchor').evaluate(e=>e.style.left),'67%');
  await click('#photoMode');assert.ok(!await $('#ghost').isVisible());
  await click('#photoMode');await visible('#quickPass');await shot('ask-friend');
  assert.match(await $('#quickPass').textContent(),/친구에게 촬영 부탁하기/);
  await click('#quickPass');await visible('#passFrame');
  assert.equal(await $('#refreshPass').isVisible(),false);
  await page.keyboard.press('Escape');
  pass('Handoff changes position independently, cancels replacement and opens from Auto guide');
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
  assert.ok(burst.find(p=>p.best).why);
  await shot('burst-suggestion');
  const candidate=burst.find(p=>!p.best).idx;
  const thumb='#burstFrames button:nth-child('+(candidate+1)+')';
  await click(thumb);await click('#pickFrame');await visible('#pickFrame[aria-pressed="true"]');
  await shot('my-pick');await axe('Burst choice');
  await click('#pickFrame');await visible('#pickFrame[aria-pressed="false"]');
  assert.equal((await db()).filter(p=>p.picked).length,0);
  await click('#pickFrame');await visible('#pickFrame[aria-pressed="true"]');
  await click('#photoDialog .close-dialog');await page.reload();await click('#exitFocusBtn');await click('[data-show="picks"]');
  await page.locator('.gallery-item').first().click();await visible('#pickFrame[aria-pressed="true"]');
  assert.equal(await $(thumb).getAttribute('aria-pressed'),'true');
  const current=(await db()).filter(p=>p.burst);
  assert.deepEqual(current.map(p=>[p.source,p.hash,p.best]),burst.map(p=>[p.source,p.hash,p.best]));
  assert.equal(current.filter(p=>p.picked).length,1);
  await page.setViewportSize({width:320,height:568});
  await $('#pickFrame').scrollIntoViewIfNeeded();
  await shot('compare-compact');
  for(const control of await $('#burstFrames button,#pickFrame').all()){
    assert.ok(await control.evaluate(e=>e.clientHeight>=44&&e.clientWidth>=44&&e.scrollWidth<=e.clientWidth+1));
  }
  pass('Choose, undo and reopen one burst pick without changing any source, film or suggestion');
  await click('#photoDialog .close-dialog');
  // Supply an explicit historical blink result in this isolated test database.
  // No face counts, coordinates or camera permissions are needed for replay.
  const alternative=await page.evaluate(async()=>{
    const conn=await new Promise((ok,fail)=>{
      const request=indexedDB.open('frame-camera');request.onsuccess=()=>ok(request.result);request.onerror=fail;
    });
    const transaction=conn.transaction('photos','readwrite'),photos=transaction.objectStore('photos');
    let idx;
    const done=new Promise((ok,fail)=>{transaction.oncomplete=ok;transaction.onabort=fail;});
    const all=photos.getAll();
    all.onsuccess=()=>{
      const chosen=all.result.find(p=>p.burstId&&p.pickedAt);
      const clear=all.result.find(p=>p.burstId===chosen.burstId&&p.id!==chosen.id);
      idx=clear.burstIndex;
      photos.put({...chosen,openAlternativeId:clear.id,quality:{eyes:'closed'},pickReason:'detail'});
      photos.put({...clear,quality:{eyes:'open'},marginWarning:null,retake:null});
    };
    await done;conn.close();return idx;
  });
  await page.reload();await click('#exitFocusBtn');await click('[data-show="picks"]');
  await $('.gallery-item').first().click();await visible('#reviewAction');
  assert.match(await $('#photoQuality').textContent(),/눈을 감은/);
  await $('#reviewAction').scrollIntoViewIfNeeded();await shot('blink-check');
  await click('#reviewAction');
  assert.equal(await $('#burstFrames button:nth-child('+(alternative+1)+')').getAttribute('aria-pressed'),'true');
  assert.equal(await $('#reviewAction').isVisible(),false);
  const after=(await db()).filter(p=>p.burst);
  assert.deepEqual(after.map(p=>[p.source,p.hash,p.best,p.picked]),current.map(p=>[p.source,p.hash,p.best,p.picked]));
  pass('Previewing an eyes-open alternative after reload preserves my pick and both photo versions');
  await click('#photoDialog .close-dialog');await click('#galleryView .page-heading .back-studio');
  await page.goto(url+'?video');await page.waitForFunction(()=>document.body.dataset.cameraMode==='camera');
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
