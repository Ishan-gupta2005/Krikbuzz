// Runs in the browser next to the page. It keeps a copy of the app, so it also opens offline.
// The score itself is saved by the page (savedMatch.ts), because it changes with every ball.
const CACHE = 'krikbuzz-1';

// The first visit loads its files before this worker is active, so they are fetched again here.
async function saveApp() {
  const cache = await caches.open(CACHE);
  const page = await fetch('/');
  const html = await page.clone().text();
  const files = html.match(/\/assets\/[^"]+/g) ?? []; // names contain a hash, see vite build
  await cache.addAll([...files, '/icon.svg']);
  await cache.put('/', page);
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(saveApp());
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// The page: newest version from the network, the saved one only when offline.
async function openPage(request) {
  try {
    const response = await fetch(request);
    if (response.ok) await (await caches.open(CACHE)).put('/', response.clone());
    return response;
  } catch {
    return (await caches.match('/')) ?? Response.error();
  }
}

// Files with a hash in their name never change, so the saved copy is always right.
async function openFile(request) {
  const saved = await caches.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (event.request.mode === 'navigate' && !url.pathname.startsWith('/api')) event.respondWith(openPage(event.request));
  else if (url.pathname.startsWith('/assets/') || url.pathname === '/icon.svg') event.respondWith(openFile(event.request));
});

// --- Wicket alerts, sent by the server (push/wicketAlerts.ts). They arrive with the app closed too. ---

self.addEventListener('push', (event) => {
  const { title, body, url } = event.data.json();
  // The same tag for all: a new wicket replaces the last alert. `renotify` still makes a sound.
  event.waitUntil(
    self.registration.showNotification(title, { body, tag: 'wicket', renotify: true, icon: '/icon-192.png', data: url }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data));
});
