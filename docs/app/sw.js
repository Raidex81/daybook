// Yliop on the phone — service worker.
// Keeps the app's own files so it opens offline and fast. It never stores your diary or
// anything from the cloud (those requests always go to the network, untouched).
// A new version installs in the background and takes over the next time Yliop is opened.
'use strict';
const VERSION = "1.15.1-ed4d533c";
const CACHE = 'yliop-' + VERSION;
const SHELL = ["./","css/app.css","css/mobile.css","js/app.js","js/bills.js","js/cloud.js","js/config.js","js/data.js","js/gcal.js","js/i18n-cs.js","js/i18n-pt.js","js/i18n.js","js/lock.js","js/mail.js","js/news.js","js/recover.js","js/reminders.js","js/stickers.js","js/store.js","js/util.js","js/views-food.js","js/views-money.js","js/views-more.js","js/views-plan.js","js/widget-feed.js","js/mobile.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","manifest.webmanifest","js/bridge.js"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('yliop-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // cloud & everything else: straight to the network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
// "Update" in the app: take over now instead of at the next start
// only Yliop's own pages may ask the new version to take over
self.addEventListener('message', (e) => { if (e.origin && e.origin !== self.location.origin) return; if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.hash) || 'today';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list[0];
    if (c) { c.postMessage({ nav: hash }); return c.focus(); }
    return self.clients.openWindow('./#' + hash);
  }));
});
