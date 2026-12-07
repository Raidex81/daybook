// Yliop on the phone — service worker.
// Keeps the app's own files so it opens offline and fast. It never stores your diary or
// anything from the cloud (those requests always go to the network, untouched).
// A new version installs in the background and takes over the next time Yliop is opened.
'use strict';
const VERSION = '__VERSION__';
const CACHE = 'yliop-' + VERSION;
const SHELL = __SHELL__;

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
