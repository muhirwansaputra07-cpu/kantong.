const CACHE_NAME = "kantong-v7";
const ASET = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./upgrade-v2.js",
    "./v3-analytics.js",
    "./v3-smart.js",
    "./v3-bills.js",
    "./v3-lock.js",
    "./v4-cloud.js",
    "./manifest.json",
    "./icon.svg",
    "./icon-180.png",
    "./icon-192.png",
    "./icon-512.png",
    "./icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(ASET))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") return;
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin) return;

    if (event.request.mode === "navigate") {
        event.respondWith(
            fetch(event.request)
                .then((res) => {
                    const salinan = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", salinan));
                    return res;
                })
                .catch(() => caches.match("./index.html"))
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then((cached) => {
            return cached || fetch(event.request).then((res) => {
                if (res && res.status === 200) {
                    const salinan = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, salinan));
                }
                return res;
            });
        })
    );
});