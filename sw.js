// Mutala'a (Ver.Kalam) — Phase 5 Offline PWA Service Worker (v2.2.0)
// Safe for GitHub Pages subpaths (uses relative paths) & iPadOS Safari PWA.
const SHELL_CACHE = "mutalaa-shell-v2-2-0";
const DATA_CACHE = "mutalaa-data-v2-indopak";
const AUDIO_CACHE = "mutalaa-audio-v1";

const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css",
  "./js/namespace.js",
  "./js/audio.js",
  "./js/urdu_reader.js",
  "./js/app.js",
  "./data/pack_manifest.js",
  "./data/surah_index.js",
  "./data/grammar_glossary.js",
  "./data/rule_cards.js",
  "./assets/logo-kufic-black.svg",
  "./assets/logo-kufic-black.png",
  "./assets/app-icon-512.png",
  "./assets/fonts/IndoPakQuran.woff2"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  const keep = new Set([SHELL_CACHE, DATA_CACHE, AUDIO_CACHE]);
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !keep.has(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // 1. EveryAyah MP3 recitation: Cache-First with background fill
  if (url.hostname.includes("everyayah.com") && url.pathname.endsWith(".mp3")) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then(async cache => {
        const cached = await cache.match(req.url);
        if (cached) return cached;
        try {
          const networkResp = await fetch(req);
          if (networkResp && (networkResp.ok || networkResp.type === "opaque")) {
            cache.put(req.url, networkResp.clone()).catch(() => {});
          }
          return networkResp;
        } catch (err) {
          throw err;
        }
      })
    );
    return;
  }

  // 1b. Google Fonts (Amiri Quran & Noto Naskh Arabic): Cache-First for offline iPad typography
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async cache => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && (resp.ok || resp.type === "opaque")) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
    return;
  }

  // 2. Local Surah JS Packs (data/surahs/surah_XXX.js): Cache-First + Network Update
  if (url.origin === self.location.origin && (url.pathname.includes("/data/surahs/") || url.pathname.endsWith("/data/root_index.js"))) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async cache => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok) {
          cache.put(req, resp.clone()).catch(() => {});
        }
        return resp;
      })
    );
    return;
  }

  // 3. Same-origin Core Shell files: Network-First falling back to Shell Cache
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then(resp => {
          if (resp && resp.ok) {
            caches.open(SHELL_CACHE).then(c => c.put(req, resp.clone())).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req))
    );
  }
});
