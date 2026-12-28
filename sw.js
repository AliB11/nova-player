/* نُوا پلیر — Service Worker: کش آفلاین پوسته اپ */
const CACHE = 'nova-v13';
const PRECACHE = ['./index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './static/fonts/Vazirmatn-Variable.woff2', './static/nova-mark.svg', './static/nova-icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // ناوبری: اول شبکه، در صورت خطا کش (آفلاین)
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        // فقط پاسخ سالم کش می‌شود؛ ۴۰۴/۵۰۰ موقت نباید جای پوستهٔ آفلاین را بگیرد
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html').then(hit => hit || new Response('', {
        status: 503, statusText: 'Offline'
      })))
    );
    return;
  }
  // دارایی‌ها: اول کش، بعد شبکه (فونت وزیری از CDN هم کش می‌شود)
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && (res.status === 200 || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => new Response('', { status: 503, statusText: 'Offline' })))
  );
});
