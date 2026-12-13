// Guarda os arquivos do app para abrir sem internet. Troque VERSION a cada publicação.
const VERSION = 'v11';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'lib/chords.js', 'lib/csv.js', 'lib/song.js', 'lib/store.js', 'lib/render.js',
  'lib/syllables.js', 'lib/cifra.js', 'lib/cells.js', 'lib/api.js', 'lib/edit.js', 'ui/form.js', 'ui/cifra-editor.js'];

// O GitHub Pages às vezes entrega arquivos vazios. Reserva: os mesmos arquivos num commit fixo, pelo jsDelivr.
// A cada publicação: grave os arquivos do app num commit e depois aponte RESERVA para ele
// (o teste "a reserva aponta para um commit com os mesmos arquivos" confere).
const RESERVA = 'https://cdn.jsdelivr.net/gh/leonnrs/repertorio@4882365404ba32941ffe2bb76579877046905d44/';
const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  webmanifest: 'application/manifest+json', png: 'image/png' };

async function conteudo(url) {
  try {
    const res = await fetch(new Request(url, { cache: 'reload' }));
    if (!res.ok) return null;
    const body = await res.arrayBuffer();
    return body.byteLength > 0 ? body : null;
  } catch { return null; }
}

// Arquivo vazio nunca é guardado: tenta de novo, depois a reserva; se nada vier inteiro, a instalação
// falha e o aparelho fica com a versão anterior.
async function baixar(f) {
  const nome = f === './' ? 'index.html' : f;
  for (const url of [f, `${f}?r=${Date.now()}`, RESERVA + nome]) {
    const body = await conteudo(url);
    if (body) return new Response(body, { headers: { 'Content-Type': TIPOS[nome.split('.').pop()] } });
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
