// Runs in the browser, even with no internet. It only saves and shows the offline page.
// Change the number after editing the offline page, so browsers save the new one
const cacheName = "offline-v1";

const pages = ["/ar/offline", "/en/offline"];

async function savePages() {
    // Start empty, saving a file that is already there fails
    await caches.delete(cacheName);
    const cache = await caches.open(cacheName);
    const files = new Set();

    for (const url of pages) {
        const response = await fetch(url, { cache: "reload" });
        if (!response.ok) throw new Error(`Can't save ${url}`);
        const html = await response.text();

        // The page needs its styles and fonts too. Both languages share them, so the set keeps each one once
        for (const [file] of html.matchAll(/\/_next\/static\/[^"'\s\\]+\.(css|woff2)[^"'\s\\]*/g)) {
            files.add(file);
        }

        // Without scripts, because Next.js would try to load the page the customer asked for
        const page = html.replace(/<script\b[\s\S]*?<\/script>/g, "");
        await cache.put(url, new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
    }

    await cache.addAll([...files]);
}

self.addEventListener("install", (event) => {
    self.skipWaiting();
    event.waitUntil(savePages());
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((names) => Promise.all(names.filter((name) => name !== cacheName).map((name) => caches.delete(name))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const { request } = event;

    // Opening a page: always from the internet, and the offline page only if that fails
    if (request.mode === "navigate") {
        const isEnglish = /^\/en(\/|$)/.test(new URL(request.url).pathname);
        event.respondWith(
            fetch(request).catch(() => caches.match(isEnglish ? "/en/offline" : "/ar/offline")),
        );
        return;
    }

    if (request.destination === "style" || request.destination === "font") {
        event.respondWith(caches.match(request).then((saved) => saved ?? fetch(request)));
    }
});
