// RadioPF 2.2 — cache the self-contained HTML, not live audio or external images.
// GitHub Pages project subpath safe: scope and index are resolved relatively.
'use strict';
const SCOPE = self.registration.scope;
const PREFIX = 'radiopf-shell:' + SCOPE + ':';
const CACHE = PREFIX + '2.2.0';
const SHELL = new URL('index.html', SCOPE).href;
const PATH = new URL(SCOPE).pathname;
const INDEX_PATH = new URL(SHELL).pathname;

function validHTML(response) {
  return response.ok && (response.headers.get('content-type') || '').includes('text/html');
}
async function fetchShell(timeout = 2000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(SHELL, {cache: 'no-cache', signal: controller.signal});
    if (!validHTML(response)) throw new Error('RadioPF HTML unavailable');
    return response;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Do not activate a new worker until its offline shell is actually cached.
    const response = await fetchShell(15000);
    const cache = await caches.open(CACHE);
    await cache.put(SHELL, response);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || (url.pathname !== PATH && url.pathname !== INDEX_PATH)) return;

  // Prefer current HTML when connected; fall back after 2 seconds on cold boot.
  // A DNS or connection problem must not show Android's blank error page.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetchShell(2000);
      try { await cache.put(SHELL, response.clone()); } catch (_) {}
      return response;
    } catch (_) {
      const cached = await cache.match(SHELL);
      if (cached) return cached;
      // This is only used if the browser evicted its cached copy.
      return new Response('<!doctype html><html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="5"><title>RadioPF</title><style>body{margin:0;min-height:100vh;background:#0b1013;color:#f1f6f5;display:grid;place-items:center;font:18px system-ui,sans-serif;text-align:center}h1{color:#68e7bb}p{color:#98aaa9}</style></head><body><main><h1>RadioPF</h1><p>Menunggu internet…</p><p>Akan cuba semula secara automatik.</p></main></body></html>', {
        headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}
      });
    }
  })());
});
