const cacheName = "krikbuzz-shell-v1";
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName),
        html = await fetch("/", { cache: "reload" });
      if (!html.ok) throw Error("Shell unavailable");
      const text = await html.clone().text();
      const assets = [
        ...text.matchAll(/(?:src|href)="(\/assets\/[\w.-]+)"/g),
      ].map((m) => m[1]);
      for (const file of assets.filter((path) => path.endsWith(".css"))) {
        const css = await (await fetch(file)).text();
        for (const font of css.matchAll(/\/assets\/[\w.-]+\.woff2/g))
          assets.push(font[0]);
      }
      await cache.addAll([
        ...new Set([
          ...assets,
          "/mark.svg",
          "/stadium.jpg",
          "/manifest.webmanifest",
          "/icon192.png",
          "/icon512.png",
        ]),
      ]);
      await cache.put("/", html);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    url.origin !== location.origin ||
    !/^\/(?:$|assets\/|mark\.svg$|stadium\.jpg$|manifest\.webmanifest$|icon(?:192|512)\.png$)/.test(
      url.pathname,
    )
  )
    return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        const result = await fetch(e.request);
        if (result.ok) await cache.put(url.pathname, result.clone());
        return result;
      } catch {
        return (await cache.match(url.pathname)) || Response.error();
      }
    })(),
  );
});
self.addEventListener("push", (e) => {
  if (!e.data) return;
  const { body, seq } = e.data.json();
  e.waitUntil(
    self.registration.showNotification("Krikbuzz Live · Simulated wicket", {
      body,
      icon: "/icon192.png",
      tag: "wicket-" + seq,
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow("/"));
});
