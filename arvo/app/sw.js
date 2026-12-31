// Arvo — работа без интернета. Список файлов и имя кэша подставляет tools/web/build.py.
// На этом же адресе живут другие наши приложения: трогаем только свои кэши (arvo-…).
const CACHE = "arvo-1.1.0-e27fabcfe5";
const FILES = ["./", "app.css", "fonts/inter-bold.woff2", "fonts/inter-medium.woff2", "fonts/inter-regular.woff2", "fonts/inter-semibold.woff2", "icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "index.html", "js/app.js", "js/entry.js", "js/i18n.js", "js/icons.json", "js/lang-de.json", "js/lang-en.json", "js/lang-es.json", "js/lang-fr.json", "js/lang-ja.json", "js/lang-pt.json", "js/lang-ru.json", "js/lang-vi.json", "js/logic.js", "js/model.js", "js/money.js", "js/store.js", "js/ui.js", "js/whatif.js", "manifest.webmanifest"];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('arvo-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Всё своё — из кэша одной версии: страница и скрипты никогда не окажутся из разных выпусков.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => (req.mode === 'navigate' ? c.match('./') : c.match(req, { ignoreSearch: true }))).then((hit) => hit || fetch(req)));
});
