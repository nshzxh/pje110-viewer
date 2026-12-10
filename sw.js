/* PJE110 位置查看端 · 极简 Service Worker
 * - HTML（页面本身）走 network-first：重新部署后立刻生效，离线才回退缓存
 * - 静态资源（图标/manifest）走 cache-first
 * - Gist / 高德请求一律直连，不缓存，保证实时性 */
var CACHE = "opsec-viewer-v7";
var PRECACHE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // 逐个 add：任一资源 404 不会让整个安装失败
      return Promise.all(PRECACHE.map(function (u) {
        return c.add(u).catch(function () {});
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE; })
            .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isLiveSource(url) {
  return url.indexOf("gist.githubusercontent.com") !== -1 ||
         url.indexOf("api.github.com") !== -1 ||
         url.indexOf("webapi.amap.com") !== -1 ||
         url.indexOf("amap.com") !== -1;
}

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = e.request.url;
  if (isLiveSource(url)) return;                      // 实时数据源直连

  // 文档类请求：network-first（避免部署新版后仍长时间看到旧页面）
  var isDoc = e.request.mode === "navigate" ||
    /\.html?($|\?)/.test(url) ||
    url.replace(/\?.*$/, "").replace(/\/$/, "") ===
      self.registration.scope.replace(/\/$/, "");

  if (isDoc) {
    e.respondWith(
      fetch(e.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        return res;
      }).catch(function () {
        return caches.match(e.request).then(function (hit) {
          return hit || caches.match("./index.html");
        });
      })
    );
    return;
  }

  // 其余静态资源：cache-first
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      return hit || fetch(e.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        return res;
      });
    }).catch(function () { return caches.match("./index.html"); })
  );
});
