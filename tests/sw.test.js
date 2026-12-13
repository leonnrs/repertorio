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
  const tentativas = new Map();
  const cache = { put: async (k, r) => { guardado.set(String(k), await r.text()); }, addAll: async () => { throw new Error('addAll não deve ser usado'); } };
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
    URL, Promise, Date, Error, TextEncoder,
  };
  runInNewContext(read('sw.js'), ctx);
  let espera;
  handlers.install({ waitUntil: (p) => { espera = p; } });
  let erro = null;
  await espera.catch((e) => { erro = e; });
  return { guardado, erro, tentativas };
}

test('sw.js não guarda arquivo vazio: tenta de novo e guarda o conteúdo certo', async () => {
  const { guardado, erro } = await instalar((url, n) => (url === 'lib/edit.js' && n === 1 ? { body: '' } : { body: 'conteúdo de ' + url }));
  assert.equal(erro, null);
  assert.equal(guardado.get('lib/edit.js'), 'conteúdo de lib/edit.js');
  assert.ok([...guardado.values()].every((b) => b.length > 0));
});

test('sw.js desiste da instalação (fica a versão anterior) se um arquivo continua vazio', async () => {
  const { guardado, erro, tentativas } = await instalar((url) => (url === 'lib/edit.js' ? { body: '' } : { body: 'ok' }));
  assert.ok(erro, 'a instalação deve falhar');
  assert.equal(guardado.size, 0, 'nada é guardado pela metade');
  assert.ok(tentativas.get('lib/edit.js') >= 3);
});

test('sw.js guarda todos os módulos que o app usa (para abrir sem internet)', () => {
  const sw = read('sw.js');
  const files = JSON.parse(`[${/const FILES = \[([^\]]*)\]/s.exec(sw)[1].replace(/'/g, '"')}]`);
  const missing = [...imports('app.js')].filter((f) => !files.includes(f));
  assert.deepEqual(missing, []);
});
