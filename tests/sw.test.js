import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

// Todos os módulos que o app importa, a partir de app.js.
function imports(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const m of read(file).matchAll(/^\s*import\s[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm)) {
    imports(posix.normalize(posix.join(posix.dirname(file), m[1])), seen);
  }
  return seen;
}

// Roda o sw.js num contexto com caches e fetch falsos e dispara a instalação.
// respostas(url, tentativa) → { status, body } para cada pedido.
async function instalar(respostas) {
  const { runInNewContext } = await import('node:vm');
  const handlers = {};
  const guardado = new Map();
  const tipos = new Map();
  const tentativas = new Map();
  const cache = { put: async (k, r) => { guardado.set(String(k), await r.text()); tipos.set(String(k), r.headers?.get?.('Content-Type') ?? null); }, addAll: async () => { throw new Error('addAll não deve ser usado'); } };
  const ctx = {
    self: { addEventListener: (t, fn) => { handlers[t] = fn; }, skipWaiting: async () => {}, location: { origin: 'https://x' } },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true, match: async () => undefined },
    Request: class { constructor(url, opts) { this.url = url; this.opts = opts; } },
    fetch: async (req) => {
      const url = String(req.url ?? req);
      const base = url.replace(/[?&]r=[^&]*$/, '');
      const n = (tentativas.get(base) ?? 0) + 1;
      tentativas.set(base, n);
      const { status = 200, body = 'x' } = respostas(base, n);
      return { ok: status >= 200 && status < 300, status, text: async () => body, clone() { return this; }, arrayBuffer: async () => new TextEncoder().encode(body).buffer };
    },
    URL, Promise, Date, Error, TextEncoder, Response,
  };
  runInNewContext(read('sw.js'), ctx);
  let espera;
  handlers.install({ waitUntil: (p) => { espera = p; } });
  let erro = null;
  await espera.catch((e) => { erro = e; });
  return { guardado, tipos, erro, tentativas };
}

const RESERVA = /const RESERVA = '([^']+)'/.exec(read('sw.js'))?.[1] ?? '';
const naReserva = (url) => url.startsWith(RESERVA);

test('sw.js não guarda arquivo vazio: tenta de novo e guarda o conteúdo certo', async () => {
  const { guardado, erro } = await instalar((url, n) => (url === 'lib/edit.js' && n === 1 ? { body: '' } : { body: 'conteúdo de ' + url }));
  assert.equal(erro, null);
  assert.equal(guardado.get('lib/edit.js'), 'conteúdo de lib/edit.js');
  assert.ok([...guardado.values()].every((b) => b.length > 0));
});

test('sw.js busca na reserva (jsDelivr, commit fixo) o arquivo que o GitHub Pages entrega vazio', async () => {
  const { guardado, tipos, erro } = await instalar((url) => {
    if (naReserva(url)) return { body: 'reserva de ' + url.slice(RESERVA.length) };
    return url === 'lib/edit.js' || url === './' ? { body: '' } : { body: 'ok' };
  });
  assert.equal(erro, null);
  assert.match(RESERVA, /^https:\/\/cdn\.jsdelivr\.net\/gh\/leonnrs\/repertorio@[0-9a-f]{40}\/$/);
  assert.equal(guardado.get('lib/edit.js'), 'reserva de lib/edit.js');
  assert.equal(guardado.get('./'), 'reserva de index.html', 'a página inicial vem do index.html da reserva');
  assert.match(tipos.get('./'), /^text\/html/, 'jsDelivr manda html como texto puro; o app guarda como página');
  assert.match(tipos.get('lib/edit.js'), /javascript/);
});

test('sw.js desiste da instalação (fica a versão anterior) se o arquivo vem vazio também da reserva', async () => {
  const { guardado, erro } = await instalar((url) => (url.endsWith('lib/edit.js') ? { body: '' } : { body: 'ok' }));
  assert.ok(erro, 'a instalação deve falhar');
  assert.equal(guardado.size, 0, 'nada é guardado pela metade');
});

test('a reserva aponta para um commit com os mesmos arquivos desta versão', async () => {
  const { execFileSync } = await import('node:child_process');
  const sha = /@([0-9a-f]{40})\/$/.exec(RESERVA)?.[1];
  assert.ok(sha, 'RESERVA sem commit');
  const sw = read('sw.js');
  const files = JSON.parse(`[${/const FILES = \[([^\]]*)\]/s.exec(sw)[1].replace(/'/g, '"')}]`).map((f) => (f === './' ? 'index.html' : f));
  const diferentes = files.filter((f) => {
    const noCommit = execFileSync('git', ['show', `${sha}:${f}`], { cwd: new URL('.', root) });
    return !noCommit.equals(execFileSync('git', ['show', `:${f}`], { cwd: new URL('.', root) }));
  });
  assert.deepEqual(diferentes, [], 'atualize RESERVA para o commit que tem estes arquivos');
});

test('sw.js guarda todos os módulos que o app usa (para abrir sem internet)', () => {
  const sw = read('sw.js');
  const files = JSON.parse(`[${/const FILES = \[([^\]]*)\]/s.exec(sw)[1].replace(/'/g, '"')}]`);
  const missing = [...imports('app.js')].filter((f) => !files.includes(f));
  assert.deepEqual(missing, []);
});
