/* Service worker: cache aset statis agar aplikasi terbuka instan.
   Permintaan ke Google Apps Script (lintas domain) TIDAK disentuh.
   Naikkan VERSI setiap kali deploy perubahan frontend. */
const VERSI = 'absensi-v1.1.0';
const ASET = [
  './', 'index.html', 'css/style.css?v=1.1.0', 'js/config.js?v=1.1.0', 'js/core.js?v=1.1.0',
  'js/surat.js?v=1.1.0', 'js/pages-karyawan.js?v=1.1.0', 'js/pages-admin.js?v=1.1.0', 'js/app.js?v=1.1.0',
  'js/vendor/chart.umd.min.js', 'manifest.webmanifest', 'img/icon-192.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(ASET)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSI).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // GAS, Google Fonts, Drive: biarkan jaringan
  // Halaman: network-first (agar update cepat terlihat), fallback cache saat offline
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(VERSI).then((ca) => ca.put('index.html', c)); return r; })
      .catch(() => caches.match('index.html')));
    return;
  }
  // Aset: stale-while-revalidate (tampil instan dari cache, diperbarui di latar)
  e.respondWith(caches.open(VERSI).then((c) => c.match(req).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  })));
});
