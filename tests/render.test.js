import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutLines } from '../lib/render.js';

const toks = [{ text: 'D', col: 0, chord: true }, { text: 'Em', col: 12, chord: true }];

test('mantém a coluna original de cada acorde', () => {
  assert.deepEqual(layoutLines(toks, [(t) => t]), ['D           Em']);
});

test('acorde que cresce empurra o próximo, com pelo menos um espaço', () => {
  const t = [{ text: 'C', col: 0, chord: true }, { text: 'G', col: 2, chord: true }];
  assert.deepEqual(layoutLines(t, [(x) => (x === 'C' ? 'C#m7' : x)]), ['C#m7 G']);
});

test('duas linhas alinhadas (acorde e grau)', () => {
  const [a, b] = layoutLines(toks, [(t) => t, (t) => ({ D: '1', Em: '2m' }[t])]);
  assert.equal(a, 'D           Em');
  assert.equal(b, '1           2m');
});

test('texto que não é acorde fica igual', () => {
  const t = [{ text: 'D', col: 0, chord: true }, { text: '(2x)', col: 3, chord: false }];
  assert.deepEqual(layoutLines(t, [() => 'E']), ['E  (2x)']);
});
