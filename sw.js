/* 8KTube service worker — caches the app shell for offline launch.
   Cross-origin requests (YouTube) go straight to the network. */
const CACHE = "yt8k-v1";
const SHELL = [
  "./", "./index.html", "./styles.css", "./app.js", "./manifest.json",
  "./icon-192.png", "./icon-512.png", "./favicon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Same-origin shell: cache-first, then network + cache.
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return resp;
        }).catch(() => cached);
      })
    );
  }
  // Cross-origin (YouTube iframe / oEmbed): network only.
});
