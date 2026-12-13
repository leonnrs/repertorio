// Guarda os arquivos do app para abrir sem internet. Troque VERSION a cada publicação.
const VERSION = 'v7';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'lib/chords.js', 'lib/csv.js', 'lib/song.js', 'lib/store.js', 'lib/render.js',
  'lib/syllables.js', 'lib/cifra.js', 'lib/cells.js', 'lib/api.js', 'lib/edit.js', 'ui/form.js', 'ui/cifra-editor.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // planilha vai direto para a rede
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
