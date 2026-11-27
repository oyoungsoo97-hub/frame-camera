const scope = self.registration.scope;
const cachePrefix = `frame-shell:${scope}:`;
const cacheName = cachePrefix + 'v9-2';
const shell = [
  "./gallery-storage.js?v=9",
  "./privacy.html",
  "./support.html",
  "./unsupported.html",
  "./i18n.js?v=9",
  "./translations.js?v=9",
  "./native-bridge.js?v=9",
  "./",
  "./index.html",
  "./style.css?v=9",
  "./app.js?v=9",
  "./camera-session.js?v=9",
  "./coach.js?v=9",
  "./metric-guide.js?v=9",
  "./photo-analysis.js?v=9",
  "./manifest.webmanifest?v=9",
  "./assets/demo-portrait.jpg",
  "./assets/icon.svg?v=9",
  "./assets/icon-192.png?v=9",
  "./assets/icon-512.png?v=9"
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
  if (request.method !== 'GET' || !publicAssets.has(request.url) ||
      request.headers.has('Authorization') || request.headers.has('Range')) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      response = await fetch(request);
    } catch {
      return await cache.match(request) || Response.error();
    }
    if (canCache(response)) {
      try { await cache.put(request, response.clone()); } catch { /* Storage may be full. */ }
    } else {
      await cache.delete(request);
    }
    return response;
  })());
});
