const SCOPE = self.registration.scope;
const CACHE_PREFIX = `study-timer:${SCOPE}:`;
// Bump this version whenever a release changes any precached file.
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const INDEX_URL = new URL('./index.html', SCOPE).href;
const SHELL_URLS = new Set([
  './index.html',
  './manifest.webmanifest',
  './study-timer.ico',
  './assets/icons/study-timer.svg',
  './assets/icons/study-timer-16.png',
  './assets/icons/study-timer-24.png',
  './assets/icons/study-timer-32.png',
  './assets/icons/study-timer-48.png',
  './assets/icons/study-timer-64.png',
  './assets/icons/study-timer-128.png',
  './assets/icons/study-timer-192.png',
  './assets/icons/study-timer-256.png',
  './assets/icons/study-timer-512.png',
  './css/base.css',
  './css/layout.css',
  './css/timeline.css',
  './css/insights.css',
  './css/analytics-pages.css',
  './js/utils.js',
  './js/state.js',
  './js/storage.js',
  './js/sessions.js',
  './js/analytics.js',
  './js/ui.js',
  './js/subjects.js',
  './js/timer.js',
  './js/dashboard.js',
  './js/timeline.js',
  './js/charts.js',
  './js/filters.js',
  './js/activity.js',
  './js/patterns.js',
  './js/comparisons.js',
  './js/progress.js',
  './js/backup.js',
  './js/settings.js',
  './js/shortcuts.js',
  './js/app.js',
  './js/pwa.js',
].map((path) => new URL(path, SCOPE).href));

self.addEventListener('install', (event) => {
  // Fetch the whole release before activation and bypass stale HTTP cache entries.
  const requests = Array.from(SHELL_URLS, (url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const outdated = keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME);
    await Promise.all(outdated.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let cacheURL = request.url;
  if (request.mode === 'navigate') {
    const url = new URL(cacheURL);
    url.search = '';
    if (url.href !== SCOPE && url.href !== INDEX_URL) return;
    cacheURL = INDEX_URL;
  }
  if (!SHELL_URLS.has(cacheURL)) return;

  event.respondWith((async () => {
    const cached = await caches.match(cacheURL, { cacheName: CACHE_NAME });
    return cached || fetch(request);
  })());
});
