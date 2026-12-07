// MessUp offline cache. Only the app's own files and Google Fonts are cached.
// Never cached: anything with a login token, API calls (Supabase, weather, menu feed), errors or redirects.
const CACHE = 'messup-e504e73ec2';   // build.py stamps a new value on every change, so phones see an update
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png'];

self.addEventListener('install', e => {
  // a new version waits until the user taps "Update now" (the app shows that popup); the very first install starts at once
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const cacheable = (req, res) =>
  res && res.ok && res.status === 200 && !res.redirected &&
  (res.type === 'basic' || res.type === 'cors') &&
  !req.headers.has('authorization') &&
  !/no-store|private/i.test(res.headers.get('cache-control') || '');

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && /\/admin(\.html)?$/.test(url.pathname)) return; // admin panel: never cached
  if (url.origin === location.origin) {
    if (url.search && !url.pathname.endsWith('/') && !url.pathname.endsWith('.html')) return; // don't cache query variants of assets
    // network first so updates show; cached copy when offline
    e.respondWith(fetch(req).then(r => {
      if (cacheable(req, r)) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      if (cacheable(req, res)) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
  }
  // everything else (Supabase, weather, CDN scripts) goes straight to the network
});
