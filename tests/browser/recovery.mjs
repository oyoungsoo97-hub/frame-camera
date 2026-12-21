import {uprightFixture} from './metric-fixture.mjs';
import {chromium,webkit} from 'playwright';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const url=process.env.FRAME_TEST_URL,output=process.env.FRAME_TEST_OUTPUT;
assert.equal(new URL(url).hostname,'127.0.0.1');
const name=process.env.FRAME_WEBKIT==='1'?'WebKit':'Chromium';
const browser=await (name==='WebKit'?webkit:chromium).launch({headless:true});
const ctx=await browser.newContext({locale:'en-US',viewport:{width:393,height:852},serviceWorkers:'block'});
const page=await ctx.newPage(),errors=[],passes=[];
page.setDefaultTimeout(18000);
// Navigations share this page. Preserve every error (including errors from
// the previous navigation), and identify its phase without logging content.
page.on('pageerror',e=>{
  errors.push(e.message);
  if(process.env.GITHUB_ACTIONS!=='true')return;
  const known=['AbortError','TypeError','InvalidStateError','ReferenceError','Error','QuotaExceededError','NotFoundError','SecurityError','RangeError','NotAllowedError','EncodingError'];
  const kind=known.includes(e.name)?e.name:'PageError';
  const source=String(e.stack).match(/127\.0\.0\.1:\d+\/frame-camera\/(?:[a-z-]+\.(?:html|js))?(?:\?[^:\s]*)?:(\d+):(\d+)/);
  const where=source?' at '+source[1]+'.'+source[2]:'';
  console.error(`::error file=tests/browser/recovery.mjs,title=${name} page error::${kind} during recovery step ${passes.length+1}${where}`);
});
const pass=s=>{passes.push(s);console.log('PASS',s);};
const $=q=>page.locator(q),click=q=>$(q).click(),visible=q=>$(q).waitFor({state:'visible'});
await ctx.addInitScript(()=>{
  window.devices=navigator.mediaDevices;
  window.devices.getUserMedia=async()=>{
    if(!location.search.includes('live'))throw new DOMException('Denied fixture','NotAllowedError');
    const canvas=document.createElement('canvas');canvas.width=480;canvas.height=640;
    const draw=()=>{const c=canvas.getContext('2d');c.fillStyle='#705840';c.fillRect(0,0,480,640);};
    draw();window.interval=setInterval(draw,100);return canvas.captureStream(10);
  };
  window.ImageCapture=class{takePhoto(){
    const c=document.createElement('canvas');c.width=960;c.height=1280;
    c.getContext('2d').fillRect(0,0,c.width,c.height);
    return new Promise(resolve=>c.toBlob(resolve,'image/jpeg'));
  }};
  window.sharing=[];
  Object.defineProperty(navigator,'canShare',{value:()=>true});
  Object.defineProperty(navigator,'share',{value:async({files})=>{window.sharing=await Promise.all(files.map(async f=>({name:f.name,data:[...new Uint8Array(await f.arrayBuffer())]})));}});
  window.observed=[];
  const old=IDBObjectStore.prototype.getAll;
  IDBObjectStore.prototype.getAll=function(...args){window.observed.push(this.name);return old.apply(this,args);};
  window.read=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  window.inspectDB=async()=>{
    const db=await window.read(indexedDB.open('frame-camera'));
    const stores=['catalog','photos','previews'],tx=db.transaction(stores);
    const [rows,count,thumbs]=await Promise.all([window.read(tx.objectStore('catalog').getAll()),window.read(tx.objectStore('photos').count()),window.read(tx.objectStore('previews').count())]);
    db.close();return {rows,count,thumbs};
  };
});
try{
  await page.goto(url+'unsupported.html');
  await page.evaluate(async()=>{
    const req=indexedDB.open('frame-camera',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('photos',{keyPath:'id'});
    const db=await window.read(req);
    const canvas=document.createElement('canvas');canvas.width=120;canvas.height=160;
    const bytes=await (await new Promise(r=>canvas.toBlob(r))).arrayBuffer();
    const tx=db.transaction('photos','readwrite');
    for(let i=0;i<53;i++)tx.objectStore('photos').put({id:'legacy-'+i,created:i,style:'full',mode:'camera',persisted:true,
      binaryPhoto:{blob:{bytes,type:'image/png'}},favorite:i===0});
    await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=fail;});db.close();
  });
  await page.goto(url);await page.waitForFunction(()=>document.querySelector('#galleryCount')?.textContent==='53');
  await click('#exitFocusBtn');await visible('#galleryNext');
  assert.equal(await $('.gallery-item').count(),24);
  await click('#galleryNext');await click('#galleryNext');assert.equal(await $('.gallery-item').count(),5);
  await click('[data-show=picks]');assert.equal(await $('.gallery-item').count(),1);
  await click('.gallery-item');await visible('#photoDialog');
  await page.waitForFunction(()=>document.querySelector('#capturedPreview').naturalWidth===120);
  assert.deepEqual(await page.evaluate(()=>window.observed),['catalog']);
  const before=await page.evaluate(()=>window.inspectDB());
  assert.equal(before.count,53);assert.ok(before.rows.every(p=>!p.blob&&!p.originalBlob&&!p.binaryPhoto&&!p.thumb));
  pass('Migrate 53 v1 WebKit-style records without binary getAll, paginate 24/24/5, filter and reopen an old favorite');
  await click('#deletePhotoBtn');await $('#photoDialog').waitFor({state:'hidden'});
  const after=await page.evaluate(()=>window.inspectDB());
  assert.equal(after.rows.length,52);assert.equal(after.count,52);
  assert.equal(await page.evaluate(async()=>{const db=await window.read(indexedDB.open('frame-camera'));const v=await window.read(db.transaction('previews').objectStore('previews').get('legacy-0'));db.close();return v;}),undefined);
  pass('Delete removes image, metadata and preview together');
  await page.goto(url+'?live');await visible('#video');
  await page.waitForFunction(()=>document.querySelector('#video').videoWidth===480);
  await page.evaluate(()=>{
    const encode=HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob=function(cb,type,...rest){
      return encode.call(this,blob=>{
        if(type==='image/png'&&!window.interrupted){window.interrupted=true;window.dispatchEvent(new Event('pagehide'));}
        cb(blob);
      },type,...rest);
    };
  });
  await click('#shutter');
  await page.waitForFunction(()=>window.interrupted&&document.querySelector('#galleryCount').textContent==='53');
  await page.reload();await visible('#video');await page.waitForFunction(()=>document.querySelector('#galleryCount').textContent==='53');
  const recovered=await page.evaluate(()=>window.inspectDB());
  assert.equal(recovered.count,53);assert.equal(recovered.rows.filter(p=>p.burstId).length,1);
  pass('Page hide during the first PNG encoding stops a burst but keeps one durable image through reload');
  await click('#optionsBtn');await click('[data-settings-tab=coach]');await click('#guidedPortrait');await visible('#scaleDialog');
  assert.equal(await $('#autoBtn').getAttribute('aria-checked'),'false');
  assert.equal(await $('#poseGuideBtn').getAttribute('aria-pressed'),'true');
  await click('#scaleDialog .close-dialog');
  pass('Guided portrait requests calibration and an outline without enabling automatic shutter');
  await click('#optionsBtn');await click('[data-settings-tab=camera]');await click('#stillBtn');
  assert.equal(await $('#bestShotBtn').getAttribute('aria-checked'),'false');
  await click('#controlsDialog .close-dialog');await click('#shutter');await visible('#photoDialog');
  const saved=await page.evaluate(()=>window.inspectDB());
  const shot=saved.rows.find(p=>p.sourceKind==='still');
  assert.equal(saved.count,54);assert.ok(shot&&shot.height>640);
  await visible('#rawBtn');
  assert.match(await $('#photoOutput').textContent(),/High-resolution still/);
  pass('Opt-in mock 960×1280 still replaces the same 480×640 checkpoint and retains its source');
  await click('#photoDialog .close-dialog');
  await page.route('**/*',async route=>{
    if(!route.request().isNavigationRequest())return route.continue();
    const response=await route.fetch(),html=await response.text();
    const anchor='function updateAnalysis(){';
    assert.ok(html.includes(anchor));
    await route.fulfill({response,body:html.replace(anchor,anchor+' if(window.subject){ state.raw=window.subject; }')});
  });
  await page.goto(url+'?live&pose');await visible('#video');
  await page.waitForFunction(()=>Number(document.querySelector('#viewfinder')?.dataset.trackingFrame)>0);
  await click('#optionsBtn');await click('[data-settings-tab=coach]');await click('#guidedPortrait');await visible('#scaleDialog');
  await click('#scaleDialog .close-dialog');
  await click('#optionsBtn');await click('[data-settings-tab=camera]');
  assert.equal(await $('#holdTime').inputValue(),'2000');
  await $('#holdTime').selectOption('800');await click('#bestShotBtn');await click('#autoBtn');
  await click('#controlsDialog .close-dialog');
  const body=uprightFixture();
  for(const pt of body)pt.x-=.14;
  body[8]={x:.54,y:.25,visibility:1};body[14]={x:.67,y:.39,visibility:1};
  body[16]={x:.85,y:.28,visibility:1};
  await page.evaluate(p=>window.subject=p,body);
  await page.waitForFunction(()=>document.querySelector('#tipWho').textContent.includes('Tilt the camera'));
  for(const point of body)point.y-=.04;
  await page.evaluate(p=>window.subject=p,body);
  await page.waitForFunction(()=>document.querySelector('#tipWho').textContent.includes('Adjust the pose'));
  await page.waitForTimeout(1000);
  assert.equal((await page.evaluate(()=>window.inspectDB())).count,54);
  body[16].x=.58;
  const start=await page.evaluate(p=>{window.subject=p;return performance.now();},body);
  await visible('#shutter.holding');
  await page.waitForFunction(()=>document.querySelector('#galleryCount').textContent==='55');
  assert.ok(await page.evaluate(()=>performance.now())-start>=800);
  await page.waitForTimeout(1100);
  assert.equal((await page.evaluate(()=>window.inspectDB())).count,55);
  pass('Guided wave rejects a distant wrist, shows hold progress and triggers exactly one opted-in shot after 800 ms');
  await page.goto(url);await visible('#gateDemo');
  const bytes=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=128;c.height=128;
    c.getContext('2d').fillRect(0,0,124,80);
    return [...new Uint8Array(await (await new Promise(r=>c.toBlob(r))).arrayBuffer())];
  });
  await $('#fileInput').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(bytes)});
  await page.waitForFunction(()=>document.querySelector('#sampleImage').naturalWidth===128);
  await click('#shutter');await visible('#photoDialog');await click('#pairBtn');
  await page.waitForFunction(()=>window.sharing.length===2);
  const pair=await page.evaluate(()=>window.sharing);
  assert.match(pair[0].name,/-framed.png$/);assert.match(pair[1].name,/-original.png$/);
  assert.deepEqual(pair[1].data,bytes);assert.notDeepEqual(pair[0].data,bytes);
  pass('PNG import with no film shares distinct framed and byte-identical original files');
  await click('#photoDialog .close-dialog');
  await click('#filmBtn');await click('[data-film="silverdelta"]');await click('#applyFilm');
  await $('#filmDialog').waitFor({state:'hidden'});
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(p,...args){
      if(this.name==='photos'&&p.filmId)throw new DOMException('Second write failed','QuotaExceededError');
      return put.call(this,p,...args);
    };
  });
  await click('#shutter');await visible('#photoStorageWarning');await visible('#rawBtn');
  const last=await page.evaluate(async()=>(await window.inspectDB()).rows.sort((a,b)=>b.created-a.created)[0]);
  assert.ok(!last.filmId);
  await page.reload();await click('#exitFocusBtn');await $('.gallery-item').first().click();await visible('#rawBtn');
  await click('#pairBtn');await page.waitForFunction(()=>window.sharing.length===2);
  assert.deepEqual(await page.evaluate(()=>window.sharing[1].data),bytes);
  pass('Quota error while saving a film edit keeps the previously committed import intact through reload');
  assert.deepEqual(errors,[]);
}catch(error){
  console.log('Last cue',await $('#tipWho').textContent(),await $('#tipTitle').textContent(),errors);
  throw error;
}finally{
  await writeFile(output+'/report.json',JSON.stringify({name,simulated:true,passes,errors},null,2));
  await browser.close();
}
