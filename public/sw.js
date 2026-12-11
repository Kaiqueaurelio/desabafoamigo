/* Desabafo Amigo — offline seguro + Web Push.
 * Cacheia apenas páginas públicas e assets estáticos da mesma origem.
 * Nunca cacheia API, autenticação, admin ou páginas privadas.
 */

const PUBLIC_HTML_CACHE = "public-html-v3";
const ASSET_CACHE = "app-assets-v3";
const PUBLIC_PAGES = new Set([
  "/",
  "/sobre",
  "/seja-voluntario",
  "/privacidade",
  "/termos",
  "/relaxar",
  "/offline",
]);
const STATIC_ASSET = /\.(?:js|css|woff2?|png|svg|webp|ico|jpg|jpeg)$/;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(ASSET_CACHE)
      .then((cache) =>
        cache.addAll([
          "/manifest.webmanifest",
          "/favicon.png",
          "/favicon-32.png",
          "/apple-touch-icon.png",
          "/icon-192.png",
          "/icon-512.png",
        ]),
      ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              /^(workbox|app-html|public-html|app-assets|app-images)/.test(key) &&
              key !== PUBLIC_HTML_CACHE &&
              key !== ASSET_CACHE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js" || url.pathname === "/push-sw.js") return;

  if (request.mode === "navigate") {
    if (!PUBLIC_PAGES.has(url.pathname)) return;
    event.respondWith(
      (async () => {
        const cache = await caches.open(PUBLIC_HTML_CACHE);
        try {
          const response = await fetch(request, { cache: "no-store" });
          if (response.ok) await cache.put(url.pathname, response.clone());
          return response;
        } catch {
          return (
            (await cache.match(url.pathname)) ||
            (await cache.match("/offline")) ||
            new Response("Você está sem conexão.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        }
      })(),
    );
    return;
  }

  if (!STATIC_ASSET.test(url.pathname) && url.pathname !== "/manifest.webmanifest") return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(ASSET_CACHE);
      const cached = await cache.match(request);
      // Assets com hash no nome são imutáveis. Ícones/manifest sem hash
      // precisam buscar a versão nova antes de usar o cache.
      if (cached && url.pathname.startsWith("/assets/")) return cached;
      try {
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })(),
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Desabafo Amigo", body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "Desabafo Amigo";
  const options = {
    body: payload.body || "",
    icon: payload.icon || "/icon-192.png",
    badge: payload.badge || "/favicon-32.png",
    tag: payload.tag || "desabafo-notify",
    renotify: !!payload.renotify,
    requireInteraction: !!payload.requireInteraction,
    data: { url: payload.url || "/", ...payload.data },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clients) {
        const url = new URL(client.url);
        if (url.origin !== self.location.origin) continue;
        await client.focus();
        if (client.navigate) {
          try {
            await client.navigate(targetUrl);
          } catch {}
        } else {
          client.postMessage({ type: "push:navigate", url: targetUrl });
        }
        return;
      }
      if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
    })(),
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clients) client.postMessage({ type: "push:resubscribe" });
    })(),
  );
});
