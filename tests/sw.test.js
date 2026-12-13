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

test('sw.js guarda todos os módulos que o app usa (para abrir sem internet)', () => {
  const sw = read('sw.js');
  const files = JSON.parse(`[${/const FILES = \[([^\]]*)\]/s.exec(sw)[1].replace(/'/g, '"')}]`);
  const missing = [...imports('app.js')].filter((f) => !files.includes(f));
  assert.deepEqual(missing, []);
});
