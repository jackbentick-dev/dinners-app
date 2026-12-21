// Dinners home-screen app: keeps the screen itself on the phone so it opens instantly and without signal.
// The week's state is not cached here: the page keeps the last one it saw (localStorage) and asks the script for news.
var CACHE = 'dinners-64109799bd';
var DISHES = 'dinners-dishes';   // dinner photos: kept across updates of the app
var SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== DISHES; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {                       // the page: newest when there's signal, the kept copy when not
    e.respondWith(fetch(req).then(function (r) {
      var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put('index.html', copy); }); return r;
    }).catch(function () { return caches.match('index.html'); }));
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
