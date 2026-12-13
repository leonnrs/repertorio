import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChord, isChordToken, transposeChord, transposeKey, degreeOf, harmonicField, bestKey, keyFit, semitonesBetween } from '../lib/chords.js';

test('semitonesBetween', () => {
  assert.equal(semitonesBetween('G', 'A'), 2);
  assert.equal(semitonesBetween('A', 'G'), -2);
  assert.equal(semitonesBetween('C', 'F#'), 6);
  assert.equal(semitonesBetween('Am', 'Bm'), 2);
});

test('parseChord separa raiz, sufixo e baixo', () => {
  assert.deepEqual(parseChord('F#m7'), { root: 'F#', suffix: 'm7', bass: null });
  assert.deepEqual(parseChord('D/F#'), { root: 'D', suffix: '', bass: 'F#' });
  assert.equal(parseChord('Vem'), null);
});

test('isChordToken aceita acordes variados', () => {
  for (const c of ['C', 'F#m', 'Bb', 'D/F#', 'Asus4', 'E7(9)', 'C#m7', 'G7M', 'Bm7(b5)', 'C°', 'Cdim', 'A4', 'Dadd9', 'E/G#']) {
    assert.ok(isChordToken(c), c);
  }
});

test('isChordToken recusa palavras e graus', () => {
  for (const w of ['Vem', 'Estrofe', 'é', '-', '1', '2m', 'Amas', 'Abba', 'Deus', 'Em(', 'Ele', 'As', 'Am,']) {
    assert.ok(!isChordToken(w), w);
  }
});

test('transpõe com a grafia do tom destino', () => {
  assert.equal(transposeChord('A#', 0, 'F'), 'Bb');
  assert.equal(transposeChord('D/F#', 2, 'E'), 'E/G#');
  assert.equal(transposeChord('F#m', 1, 'G'), 'Gm');
  assert.equal(transposeChord('G7M', -2, 'F'), 'F7M');
  assert.equal(transposeChord('Bb', 1, 'B'), 'B');
  assert.equal(transposeChord('E7(9)', -1, 'Eb'), 'Eb7(9)');
});

test('transposeKey dá a volta e respeita bemóis', () => {
  assert.equal(transposeKey('D', 2), 'E');
  assert.equal(transposeKey('B', 1), 'C');
  assert.equal(transposeKey('E', 6), 'Bb');
  assert.equal(transposeKey('C', -1), 'B');
  assert.equal(transposeKey('Am', 3), 'Cm');
});

test('graus em tom maior', () => {
  assert.equal(degreeOf('Bm', 'D'), '6m');
  assert.equal(degreeOf('C', 'D'), 'b7');
  assert.equal(degreeOf('F#m', 'D'), '3m');
  assert.equal(degreeOf('D/F#', 'D'), '1');
  assert.equal(degreeOf('C#°', 'D'), '7°');
  assert.equal(degreeOf('G#m', 'A'), '7m');
});

test('graus em tom menor (menor natural)', () => {
  assert.equal(degreeOf('Am', 'Am'), '1m');
  assert.equal(degreeOf('C', 'Am'), 'b3');
  assert.equal(degreeOf('G', 'Am'), 'b7');
});

test('campo harmônico de D', () => {
  assert.deepEqual(harmonicField('D').map(x => x.chord), ['D', 'Em', 'F#m', 'G', 'A', 'Bm', 'C#°']);
  assert.deepEqual(harmonicField('D').map(x => x.degree), ['1', '2m', '3m', '4', '5', '6m', '7°']);
});

test('campo harmônico de F usa bemol', () => {
  assert.deepEqual(harmonicField('F').map(x => x.chord), ['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'E°']);
});

test('campo de tom menor é o menor natural', () => {
  assert.deepEqual(harmonicField('Am').map(x => x.chord), ['Am', 'B°', 'C', 'Dm', 'Em', 'F', 'G']);
  assert.deepEqual(harmonicField('Am').map(x => x.degree), ['1m', '2°', 'b3', '4m', '5m', 'b6', 'b7']);
});

test('bestKey acha o tom pelo encaixe no campo', () => {
  assert.equal(bestKey(['Bm', 'D', 'G', 'D', 'Em', 'Bm', 'G', 'A', 'F#m']), 'D');
  assert.equal(bestKey(['C#m', 'B', 'E', 'B', 'A']), 'E');
  assert.equal(bestKey([]), null);
});

test('keyFit dá a fração de acordes que cabem no campo do tom', () => {
  assert.equal(keyFit(['D', 'Em', 'Bm', 'G'], 'D'), 1);
  assert.equal(keyFit(['C', 'G', 'Am', 'F'], 'D'), 0.25);
  assert.equal(keyFit(['Am', 'G', 'F'], 'Am'), 1);
  assert.equal(keyFit([], 'C'), 0);
});
