// Public, version-scoped resources only. Photos live in a separate IndexedDB.
// Shell v32 revision 2. Refresh the inline review styles on existing v32 installs.
const scope=self.registration.scope;
const prefix='frame-shell:'+scope+':';
const version=32,cacheName=prefix+'v'+version+'-live';
const url=file=>new URL(file,scope).href;
const entry=url('./?v=32');
const shell=[
  './?v=32','./subject-worker.js?v=32','./pose-worker.js?v=32','./film-worker.js?v=32','./film-engine.js?v=32',
  './help-language.js?v=32','./locale.js?v=32','./privacy.html','./support.html','./terms.html','./clear-local.js?v=32','./unsupported.html','./manifest.webmanifest?v=32',
  './assets/demo-portrait.jpg','./assets/icon.svg?v=32','./assets/icon-192.png?v=32','./assets/icon-512.png?v=32'
].map(url);
const vision=simd=>{
  const base='./vendor/wasm/vision_wasm_'+(simd?'':'nosimd_')+'internal';
  return ['./vendor/vision_bundle.mjs','./vendor/pose_landmarker_lite.task',
    './vendor/face_landmarker.task',base+'.js',base+'.wasm'].map(url);
};
const publicAssets=new Set([...shell,...vision(true),...vision(false),url('./vendor/efficientdet_lite0.tflite')]);
function canCache(response){
  return response.status===200&&!response.redirected&&
    !/\b(?:private|no-store|no-cache)\b/i.test(response.headers.get('Cache-Control')||'')&&
    !/(?:^|,)\s*(?:Cookie|Authorization|\*)\s*(?:,|$)/i.test(response.headers.get('Vary')||'');
}

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await Promise.all(shell.map(async file=>{
    const response=await fetch(file,{credentials:'omit',cache:file!==entry&&file.includes('?v=')?'default':'reload'});
    if(!response.ok)throw Error('Missing FRAME file '+file);
    if(file===entry&&!(await response.clone().text()).includes('data-frame-web="'+version+'"'))
      throw Error('Waiting for matching FRAME camera page');
    if(canCache(response))await cache.put(file,response);
  }));
  await self.skipWaiting();
})()));

self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
  }
  await self.clients.claim();
})()));

// Worker downloads may finish before the first page is controlled. Copy just
// the active WASM variant from the HTTP cache, after first usable tracking.
self.addEventListener('message',event=>{
  if(event.data?.type!=='prime-vision'||typeof event.data.simd!=='boolean')return;
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    await Promise.allSettled(vision(event.data.simd).map(async file=>{
      if(await cache.match(file))return;
      const response=await fetch(file,{credentials:'omit',cache:'force-cache'});
      if(canCache(response))await cache.put(file,response);
    }));
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('Authorization')||request.headers.has('Range'))return;
  const path=request.url.split('?')[0];
  const home=request.mode==='navigate'&&(path===scope||path===url('index.html'));
  if(!home&&!publicAssets.has(request.url))return;
  const key=home?entry:request.url;
  const newer=home&&Number(new URL(request.url).searchParams.get('v'))>version;
  const task=(async()=>{
    const cache=await caches.open(cacheName).catch(()=>null);
    const hit=cache&&await cache.match(key).catch(()=>null);
    // A link to a newer deployment must be able to escape an older shell.
    if(hit&&!newer)return {response:hit};
    let response;
    try{response=await fetch(request);}catch(error){if(hit)return {response:hit};throw error;}
    if(!cache||newer||!canCache(response)||(home&&request.url!==entry))return {response};
    return {response,write:cache.put(key,response.clone()).catch(()=>{})};
  })();
  event.respondWith(task.then(result=>result.response));
  event.waitUntil(task.then(result=>result.write,()=>{}));
});
