/* Pulse Pulse · sw.js — opens instantly and works offline with the last copy.
   Bump VERSION whenever you upload changed files so every device picks them up. */
const VERSION = 'pp-1.0.0';
const SHELL = ['./', 'index.html', 'app.css', 'config.js', 'manifest.webmanifest',
  'js/vault.js', 'js/util.js', 'js/data.js', 'js/analytics.js', 'js/charts.js', 'js/table.js', 'js/export.js', 'js/pages.js', 'js/app.js',
  'vendor/chart.umd.js', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png',
  'assets/brand/h24-logo.png', 'assets/brand/layer-paper.webp', 'assets/brand/layer-frame.webp', 'assets/brand/layer-ink.webp', 'assets/brand/layer-fire.webp', 'assets/brand/layer-water.webp'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => null))))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Sheet data is never cached here (the app keeps its own copy) — always ask Google live.
  if (/google|googleusercontent|script\.google/.test(url.hostname) && !/fonts\.(googleapis|gstatic)/.test(url.hostname)) return;
  const fresh = url.origin === location.origin && /\/(config\.js|sw\.js)$/.test(url.pathname);
  if (fresh || req.mode === 'navigate') {
    // network first so new accounts / config changes reach users right away
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); return r; }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
    return;
  }
  // everything else: cache first, refresh in the background
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
