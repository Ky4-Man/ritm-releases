// Покерный тренажёр — офлайн-режим веб-версии. Файл собирается из этого шаблона (vite.config.ts → dist/sw.js).
const CACHE = "poker-1.0.26121814-65c319b7";
const FILES = ["./","./assets/index-BbUtqhEd.css","./assets/index-DvLHgcjZ.js","./assets/rubik-cyrillic-400-normal-C5G8_8ug.woff2","./assets/rubik-cyrillic-400-normal-D5R8xuhl.woff","./assets/rubik-cyrillic-500-normal-BH_pkKR0.woff","./assets/rubik-cyrillic-500-normal-Didq2w9O.woff2","./assets/rubik-cyrillic-700-normal-C_jxLOfU.woff","./assets/rubik-cyrillic-700-normal-DFnztZBh.woff2","./assets/rubik-cyrillic-800-normal-DocVmW4N.woff","./assets/rubik-cyrillic-800-normal-wonQiwhm.woff2","./assets/rubik-latin-400-normal-BV1Ho3GG.woff","./assets/rubik-latin-400-normal-j0pmKyiQ.woff2","./assets/rubik-latin-500-normal-1os41rQk.woff2","./assets/rubik-latin-500-normal-LZYVHeqz.woff","./assets/rubik-latin-700-normal-D-tMm-eS.woff2","./assets/rubik-latin-700-normal-KHOtubUA.woff","./assets/rubik-latin-800-normal-BtaGuVpR.woff2","./assets/rubik-latin-800-normal-Dq1miTTj.woff","./assets/web-BOSJduWO.js","./assets/web-CVNfcuzk.js","./assets/web-CgNAyb-T.js","./assets/web-D3ozudVZ.js","./assets/web-DBJmusFU.js","./assets/web-hu0ztLUT.js","./icons/apple-touch-icon.png","./icons/favicon-32.png","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png","./index.html","./manifest.webmanifest"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('poker-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // страница: сначала из сети (свежая версия), без сети — из кэша
    e.respondWith(fetch(req).catch(() => caches.match('./index.html', { ignoreSearch: true }).then((r) => r || caches.match('./'))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
