// Uygulama kabuğunu önbelleğe alır: önce ağ denenir, ağ yoksa önbellekteki kopya kullanılır.
// Spor verileri (başka sitelerden gelen istekler) önbelleğe alınmaz.
const CACHE = 'bayat-spor-v2';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon-192.png',
  'src/app.js', 'src/leagues.js', 'src/util.js', 'src/tr.js', 'src/sources/espn.js', 'src/sources/euroleague.js', 'src/sources/tsdb.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))),
  );
});
