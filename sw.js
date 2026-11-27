/* sw.js — يخلي المنيو يفتح كتطبيق وبسرعة، ويجلب دائماً أحدث نسخة عند وجود إنترنت.
   (إذا غيّرت الشعار logo.png وما ظهر فوراً: غيّر رقم النسخة هنا v1 → v2) */
const CACHE = 'cava-shell-v1';
const IMG_CACHE = 'cava-img-v1';
const SHELL = ['./', 'index.html', 'firebase-config.js', 'logo.png', 'manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== IMG_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cache, max) {
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map(k => cache.delete(k)));
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);

  // صور الأصناف (Cloudinary): من الكاش فوراً ثم تحديث بالخلفية — تخلي الزيارة الثانية فورية
  if (u.hostname === 'res.cloudinary.com') {
    e.respondWith(
      caches.open(IMG_CACHE).then(async c => {
        const hit = await c.match(r);
        const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') { c.put(r, res.clone()).then(() => trim(c, 160)); } return res; }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  if (u.origin !== location.origin || /admin\.(html|js)$/.test(u.pathname)) return;
  e.respondWith(
    fetch(r)
      .then(res => {
        if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); }
        return res;
      })
      .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('index.html')))
  );
});
