// Guarda os arquivos do app para abrir sem internet. Troque VERSION a cada publicação.
const VERSION = 'v8';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'lib/chords.js', 'lib/csv.js', 'lib/song.js', 'lib/store.js', 'lib/render.js',
  'lib/syllables.js', 'lib/cifra.js', 'lib/cells.js', 'lib/api.js', 'lib/edit.js', 'ui/form.js', 'ui/cifra-editor.js'];

// O GitHub Pages às vezes entrega um arquivo vazio. Arquivo vazio nunca é guardado: tenta de novo e,
// se continuar vazio, a instalação falha e o aparelho fica com a versão anterior, que funciona.
async function baixar(f) {
  for (let i = 0; i < 4; i++) {
    const url = i ? `${f}${f.includes('?') ? '&' : '?'}r=${Date.now()}${i}` : f;
    try {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (res.ok && (await res.clone().arrayBuffer()).byteLength > 0) return res;
    } catch { /* tenta de novo */ }
  }
  throw new Error('Arquivo vazio ou indisponível: ' + f);
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const baixados = await Promise.all(FILES.map(async (f) => [f, await baixar(f)]));
    const c = await caches.open(VERSION);
    await Promise.all(baixados.map(([f, res]) => c.put(f, res)));
    await self.skipWaiting();
  })());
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
