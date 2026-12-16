const scope = self.registration.scope;
const cachePrefix = `frame-shell:${scope}:`;
const cacheName = cachePrefix + 'v14-studio';
const shell = [
  "./film-engine.js?v=14",
  "./film-worker.js?v=14",
  "./film-process.js?v=14",
  "./film-preview.js?v=14",
  "./director.js?v=14",
  "./shoot.js?v=14",
  "./prints.js?v=14",
  "./darkroom.js?v=14",
  "./studio.css?v=14",

  "./design-system.css?v=14",
  "./quality-engine.js?v=14",
  "./diagnostics.js?v=14",
  "./camera.css?v=14",
  "./live-coach.js?v=14",
  "./pose-runner.js?v=14",
  "./pose-worker.js?v=14",
  "./gallery-storage.js?v=14",
  "./privacy.html",
  "./support.html",
  "./unsupported.html",
  "./i18n.js?v=14",
  "./translations.js?v=14",
  "./native-bridge.js?v=14",
  "./",
  "./index.html",
  "./style.css?v=14",
  "./app.js?v=14",
  "./camera-session.js?v=14",
  "./camera-lenses.js?v=14",
  "./coach.js?v=14",
  "./metric-guide.js?v=14",
  "./photo-analysis.js?v=14",
  "./manifest.webmanifest?v=14",
  "./assets/demo-portrait.jpg",
  "./assets/icon.svg?v=14",
  "./assets/icon-192.png?v=14",
  "./assets/icon-512.png?v=14"
];
const models = [
  './vendor/vision_bundle.mjs',
  './vendor/face_landmarker.task',
  './vendor/pose_landmarker_lite.task',
  './vendor/wasm/vision_wasm_internal.js',
  './vendor/wasm/vision_wasm_internal.wasm',
  './vendor/wasm/vision_wasm_nosimd_internal.js',
  './vendor/wasm/vision_wasm_nosimd_internal.wasm'
];
const publicAssets = new Set([...shell, ...models].map(file => new URL(file, scope).href));

function canCache(response) {
  return response.status === 200 && !response.redirected &&
    !/\b(?:private|no-store|no-cache)\b/i.test(response.headers.get('Cache-Control') || '') &&
    !/(?:^|,)\s*(?:Cookie|Authorization|\*)\s*(?:,|$)/i.test(response.headers.get('Vary') || '');
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await Promise.all(shell.map(async file => {
      const url = new URL(file, scope).href;
      const response = await fetch(url, { credentials: 'omit', cache: 'reload' });
      if (!response.ok) throw new Error('Could not load ' + file);
      if (canCache(response)) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if ((name.startsWith(cachePrefix) && name !== cacheName) || /^frame-camera-v[0-9.]+$/.test(name)) {
        await caches.delete(name);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const navigation = request.mode === 'navigate' && request.url.split('?')[0] === scope && request.url !== scope;
  if (request.method !== 'GET' || (!navigation && !publicAssets.has(request.url)) ||
      request.headers.has('Authorization') || request.headers.has('Range')) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      response = await fetch(request);
    } catch {
      return await cache.match(navigation?scope:request) || Response.error();
    }
    if (canCache(response) && !navigation) {
      try { await cache.put(request, response.clone()); } catch { /* Storage may be full. */ }
    } else if (!navigation) {
      await cache.delete(request);
    }
    return response;
  })());
});
