import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transposeCell } from '../lib/cells.js';

test('LETRA: só acordes das linhas de parte e de acordes; tabela, graus e letra intactos', () => {
  const letra = 'Tom - 1 2m\n  G - G Am\n\nIntro - C Em G D ( Am G Em Bm) - 4 6m 1 5\nE é a tua promessa';
  assert.equal(transposeCell(letra, 'G', 'A', { cifra: false }),
    'Tom - 1 2m\n  G - G Am\n\nIntro - D F#m A E ( Bm A F#m C#m) - 4 6m 1 5\nE é a tua promessa');
});

test('CIFRA: só linhas de acordes; colunas mantidas quando cabe', () => {
  assert.equal(transposeCell('[A]\nG     D/F#\nVem, pode entrar', 'G', 'A', { cifra: true }), '[A]\nA     E/G#\nVem, pode entrar');
});

test('CIFRA: acorde mais curto mantém as colunas dos seguintes', () => {
  assert.equal(transposeCell('C#m   A\nletra', 'E', 'D', { cifra: true }), 'Bm    G\nletra');
});

test('mesmo tom: texto igual, inclusive \\r\\n', () => {
  assert.equal(transposeCell('Intro - C G\r\nlinha', 'C', 'C', { cifra: false }), 'Intro - C G\r\nlinha');
});
