import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syllables } from '../lib/syllables.js';

const cases = {
  'Quando': ['Quan', 'do'], 'manhã': ['ma', 'nhã'], 'chegar': ['che', 'gar'], 'sustenta': ['sus', 'ten', 'ta'],
  'promessa': ['pro', 'mes', 'sa'], 'amor': ['a', 'mor'], 'teu': ['teu'], 'reviver,': ['re', 'vi', 'ver,'], '(2x)': ['(2x)'],
  'filho': ['fi', 'lho'], 'Glória': ['Gló', 'ria'], 'Cristo': ['Cris', 'to'],
};
for (const [w, s] of Object.entries(cases)) test(`sílabas: ${w}`, () => assert.deepEqual(syllables(w), s));

test('sílabas: juntas formam a palavra', () => {
  for (const w of ['Vem,', 'bagunça', 'Pré-R.', '"Senhor"', 'é']) assert.equal(syllables(w).join(''), w);
});
