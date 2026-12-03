const CACHE = "registro-hit-v5";
const FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-180.png",
  "./icon-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Una pagina è un documento HTML? Le navigazioni non sempre dichiarano il mode. */
function isPage(req) {
  return req.mode === "navigate" ||
         (req.headers.get("accept") || "").indexOf("text/html") >= 0;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;

  /* La PAGINA va presa dalla rete per prima: con cache-first un aggiornamento
     arrivava sempre con un giro di ritardo, e se il service worker non cambiava
     non arrivava mai. La cache resta come riserva per l'uso offline. */
  if (isPage(req)) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => {
              c.put(req, copy);
              c.put("./index.html", copy.clone());
            });
          }
          return res;
        })
        .catch(() => caches.match(req).then(hit => hit || caches.match("./index.html")))
    );
    return;
  }

  /* Tutto il resto (icone, manifest) cambia di rado: cache-first, con
     aggiornamento in background per la volta successiva. */
  e.respondWith(
    caches.match(req).then(hit => {
      if (hit) {
        fetch(req).then(res => {
          if (res && res.ok) caches.open(CACHE).then(c => c.put(req, res.clone()));
        }).catch(() => {});
        return hit;
      }
      return fetch(req).then(res => {
        if (res && res.ok && req.url.startsWith(self.location.origin)) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match("./index.html"));
    })
  );
});
