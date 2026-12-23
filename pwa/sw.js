'use strict';
/* Hanya menyimpan halaman pembungkus (bukan data), supaya aplikasi tetap terbuka dan memberi pesan saat tidak ada internet. */
var NAMA = 'pp-5', ISI = ['./', 'app.js', 'gaya.css', 'manifest.webmanifest', 'ikon-192.png', 'ikon-512.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(NAMA).then(function (c) { return c.addAll(ISI.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n.indexOf('pp-') === 0 && n !== NAMA; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  // no-cache: tanya server dulu, supaya HP tidak memakai berkas lama yang masih tersimpan di browser
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(function (r) {
    if (r.ok) { var s = r.clone(); e.waitUntil(caches.open(NAMA).then(function (c) { return c.put(e.request, s); })); }
    return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || Response.error(); }); }));
});
// Isi pesan { j: judul, i: isi, t: tanda } sudah dibuka kuncinya oleh browser
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { console.warn(x); }
  e.waitUntil(self.registration.showNotification(String(d.j || 'Planet Production'), { body: String(d.i || 'Ada kabar jadwal. Buka aplikasi untuk melihatnya.'), tag: String(d.t || 'umum'), icon: 'ikon-192.png', lang: 'id' }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (l) { return l.length ? l[0].focus() : self.clients.openWindow('./'); }));
});
