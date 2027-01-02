// Private pages, profiles, API responses and messages always come from the network.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>TogetherUs | Offline</title><style>body{margin:0;background:#4ca8ff;min-height:100dvh;display:grid;place-items:center;font:16px system-ui}' +
    'main{margin:1rem;padding:2rem;background:#fff9e6;border:4px solid;box-shadow:4px 4px}a{color:black;font-weight:bold}</style>' +
    '<main><h1>TogetherUs</h1><p>You are offline. Reconnect to check your chats or join a room.</p>' +
    '<a href="">Try again</a></main></html>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  )));
});

const alerts = {
  like: 'Someone liked your profile.',
  match: 'You have a new match!',
  message: 'You have a new message.',
  invite: 'A match invited you to a private room.',
};

function destination({ kind, peer }) {
  if (kind === 'like') return '/likes';
  if (kind === 'match') return '/likes?view=matches';
  return typeof peer === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(peer)
    ? '/chats?with=' + peer : '/chats';
}

// A per-subscription ID prevents queued alerts reaching another account on this browser.
async function currentDevice(device) {
  const cache = await caches.open('togetherus-push');
  const binding = await cache.match('/push-device');
  return Boolean(binding && device && await binding.text() === device);
}

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let data;
    try { data = event.data.json(); } catch { return; }
    if (!data || !Object.hasOwn(alerts, data.kind) || !await currentDevice(data.device)) return;
    await self.registration.showNotification('TogetherUs', {
      body: alerts[data.kind],
      icon: '/icon-192.png',
      tag: data.kind + (data.peer || ''),
      data: { kind: data.kind, peer: data.peer, device: data.device },
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const data = event.notification.data;
    if (!data || !await currentDevice(data.device)) return;
    const url = new URL(destination(data), self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => client.url === url);
    if (existing) return existing.focus();
    // Leave active rooms and unfinished drafts in other tabs alone.
    return self.clients.openWindow(url);
  })());
});
