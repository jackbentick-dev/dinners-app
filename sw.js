// Dinners home-screen app: keeps the screen itself on the phone so it opens instantly and without signal.
// The week's state is not cached here: the page keeps the last one it saw (localStorage) and asks the script for news.
var CACHE = 'dinners-78a440cfdf';
var DISHES = 'dinners-dishes';   // dinner photos: kept across updates of the app
var SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  // from the site itself: GitHub lets a phone keep a page for ten minutes, and a new version mustn't be made of the old one's (25 Dec 2026)
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== DISHES; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// "Trolley ready", from push.mjs: shown, and a tap on it opens the app
self.addEventListener('push', function (e) {
  var m = {}; try { m = e.data.json(); } catch (x) { /* shown all the same: iPhones stop a page that's sent something and shows nothing */ }
  e.waitUntil(self.registration.showNotification(m.t || 'Dinners', { body: m.b || '', icon: 'icon-192.png', tag: 'trolley', renotify: true }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (open) { return open.length ? open[0].focus() : self.clients.openWindow('./'); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {                       // the page: newest when there's signal, the kept copy when there's none or it's slow
    var net = fetch(url.origin + url.pathname, { cache: 'no-cache' }).then(function (r) {      // asked for each time it's opened, without the private part of the link
      if (!r.ok) return caches.match('index.html').then(function (hit) { return hit || r; });      // never an error page over the app
      var copy = r.clone(); return caches.open(CACHE).then(function (c) { return c.put('index.html', copy); }).then(function () { return r; }, function () { return r; });
    });
    var kept = function () { return caches.match('index.html'); };
    var slow = new Promise(function (res) { setTimeout(res, 2000); }).then(kept);
    e.waitUntil(net.catch(function () { /* offline */ }));                    // a slow one still arrives, for next time
    e.respondWith(Promise.race([net.catch(kept), slow.then(function (hit) { return hit || net; })]));
    return;
  }
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (r) { return r || fetch(req); }));
    return;
  }
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {   // the typefaces: kept after the first load
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        var net = fetch(req).then(function (r) { c.put(req, r.clone()); return r; });
        return hit || net;
      });
    }));
    return;
  }
  if (url.hostname === 'cdn.productimages.coles.com.au') {   // product photos: kept after the first load, so they show offline
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) { return hit || fetch(req).then(function (r) { c.put(req, r.clone()); return r; }); });
    }));
    return;
  }
  if (req.destination === 'image') {   // a dinner's photo, from its recipe site: downloaded once, then always from the phone
    // the app asks again with ?q=1 or &r=2 when a photo didn't show: that one skips the kept copy and replaces it
    var again = /[?&][qr]=[12]$/.test(req.url), key = req.url.replace(/[?&][qr]=[12]$/, '');
    e.respondWith(caches.open(DISHES).then(function (c) {
      return (again ? Promise.resolve() : c.match(key)).then(function (hit) {
        return hit || fetch(req).then(function (r) {
          if (r.ok || r.type === 'opaque') c.put(key, r.clone()).catch(function () { /* storage full: it just isn't kept */ });
          return r;
        });
      });
    }));
    return;
  }
  // anything else (the planner's script) goes straight to the network
});
