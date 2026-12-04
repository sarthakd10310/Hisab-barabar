const CACHE_NAME = "hisab-barabar-shell-v21";
const APP_SHELL = [
  "./index.html",
  "./style.css",
  "./app.js",
  "./storage.js",
  "./split.js",
  "./ca.js",
  "./grow.js",
  "./i18n.js",
  "./icons.js",
  "./icons.svg",
  "./vendor/chart.umd.js",
  "./assets/fonts/dm-sans-latin-wght-normal.woff2",
  "./assets/fonts/manrope-latin-wght-normal.woff2",
  "./assets/fonts/noto-sans-devanagari-wght-normal.woff2",
  "./manifest.json",
  "./privacy.html",
  "./icon.svg",
  "./icon-maskable.svg",
  "./icon-192.png",
  "./icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map((file) => new Request(
        new URL(file, self.registration.scope),
        { cache: "reload" },
      ))))
  );
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => (cacheName.startsWith("hisab-barabar-shell-") || cacheName.startsWith("splitease-shell-")) && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(request);
    } catch (networkError) {
      try {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request) || await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === "navigate") {
          const offlinePage = await cache.match(new URL("./index.html", self.registration.scope));
          if (offlinePage) return offlinePage;
        }
      } catch (cacheError) {
        console.error("Offline cache lookup failed.", cacheError);
      }
      throw networkError;
    }

    if (response.ok) {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      } catch (cacheError) {
        console.error("Could not update the offline cache.", cacheError);
      }
    }
    return response;
  })());
});
