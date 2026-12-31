
const CACHE = 'bflab-shell-v6';

const FILES = [
  './',
  './index.html',
  './config.js',
  './push-config.js',
  './push.js?v=6',
  './manifest.webmanifest',
  './icon-192-bflab.png',
  './icon-512-bflab.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => key !== CACHE && key.startsWith('bflab-shell-'))
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  if (
    url.origin !== self.location.origin ||
    event.request.method !== 'GET' ||
    !url.pathname.startsWith(new URL(self.registration.scope).pathname) ||
    url.pathname.includes('/push-test/')
  ) return;

  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE)
            .then(cache => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

// FCM displays background notification messages itself. Do not show a second
// notification in onBackgroundMessage, which would duplicate the alert.
try {
  importScripts('./push-config.js');
  if(self.BFLAB_PUSH_CONFIG && self.BFLAB_PUSH_CONFIG.enabled &&
     self.BFLAB_PUSH_CONFIG.firebase) {
    importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
    importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');
    firebase.initializeApp(self.BFLAB_PUSH_CONFIG.firebase);
    firebase.messaging();
  }
} catch (e) {
  // An unavailable messaging service must not break normal reception/offline shell.
  console.warn('Maintenance push unavailable');
}

self.addEventListener('message',e=>{if(e.data==='BFLAB_PUSH_VERSION'&&e.ports&&e.ports[0])e.ports[0].postMessage('v6');});
