/* GymFlow service worker: cache-first offline, aggiornamento in background. */
const CACHE = 'gymflow-v25';
const ASSETS = [
  './', 'index.html', 'manifest.json', 'fonts/geist.woff2', 'fonts/geist-mono.woff2', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-256.png', 'icons/mark-glyph.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'css/core.css', 'css/home.css', 'css/plan.css', 'css/workout.css', 'css/progress.css', 'css/settings.css', 'css/onboarding.css', 'css/bodymap.css', 'css/update.css', 'css/plan-next.css', 'css/plan-balance.css', 'css/ranks.css', 'css/session-edit.css',
  'js/icons.js', 'js/store.js', 'js/exercises.js', 'js/app.js', 'js/theme.js', 'js/charts.js', 'js/rest-timer.js',
  'js/native.js', 'js/alarms.js', 'js/exercise-picker.js', 'js/demo.js', 'js/widgets.js', 'js/bodymap.js', 'js/update.js',
  'js/plan-next.js', 'js/plan-balance.js', 'js/views/home.js', 'js/views/plan.js', 'js/views/workout.js', 'js/views/progress.js', 'js/views/settings.js', 'js/views/onboarding.js', 'js/ranks.js', 'js/views/ranks.js', 'js/session-edit.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(a).catch(() => { })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin || new URL(e.request.url).pathname.endsWith('/version.json')) return;   // version.json: sempre dalla rete
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok) caches.open(CACHE).then(c => c.put(e.request, r.clone())); return r; }).catch(() => hit);
    return hit || net;
  }));
});
self.addEventListener('notificationclick', e => {
  const rest = e.notification.tag === 'gymflow-rest';
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    if (!rest) return cs.length ? cs[0].focus() : self.clients.openWindow('./index.html');
    // timer di recupero: pulsanti −15 s / +15 s / Salta (azione) o tocco sul testo (apre l'allenamento)
    if (!cs.length) return self.clients.openWindow('./index.html#/workout');
    const msg = { type: 'gf-rest', action: e.action || 'open' };
    cs.forEach(c => c.postMessage(msg));
    return cs[0].focus().catch(() => { });
  }));
});
