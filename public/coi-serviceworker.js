/*
 * Cross-Origin-Isolated service-worker shim
 * Adapted from gzuidhof/coi-serviceworker (MIT). Adds the COOP +
 * COEP response headers GitHub Pages can't set, so DuckDB-WASM's
 * SharedArrayBuffer-backed `eh` bundle can run.
 *
 * No external network calls — this only re-issues same-origin fetches
 * via the service worker. Privacy-first contract preserved.
 */
/* eslint-disable */
/* global self, fetch, Response, clients */

if (typeof window === 'undefined') {
  // Service worker context.
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
  });

  self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') {
      return;
    }
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 0) return response;
          const newHeaders = new Headers(response.headers);
          newHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
          newHeaders.set('Cross-Origin-Opener-Policy', 'same-origin');
          newHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');
          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers: newHeaders,
          });
        })
        .catch((err) => {
          console.error('[coi-sw] fetch failed', err);
          throw err;
        }),
    );
  });
} else {
  // Page context. Auto-register on load, then reload once so the SW
  // can intercept the initial document load with the right headers.
  (() => {
    const isCrossOriginIsolated =
      window.crossOriginIsolated || window.crossOriginIsolated === undefined
        ? window.crossOriginIsolated === true
        : false;

    if (isCrossOriginIsolated) return;

    if (!window.isSecureContext) {
      console.warn('[coi-sw] insecure context — skipping');
      return;
    }

    if (!('serviceWorker' in navigator)) {
      console.warn('[coi-sw] service worker unsupported — skipping');
      return;
    }

    // SW script lives at the GH Pages base, so its scope is the repo root.
    navigator.serviceWorker
      .register(window.document.currentScript.src)
      .then((registration) => {
        registration.addEventListener('updatefound', () =>
          window.location.reload(),
        );
        if (registration.active && !navigator.serviceWorker.controller) {
          window.location.reload();
        }
      })
      .catch((err) => {
        console.error('[coi-sw] registration failed', err);
      });
  })();
}
