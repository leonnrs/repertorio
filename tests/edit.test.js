import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, SECTIONS, KEYS24, keyCell, readKeyCell, changedFields, themeOptions, tooLong } from '../lib/edit.js';

test('keyCell e readKeyCell', () => {
  assert.equal(keyCell('E', 1), 'E (Capo 1ª casa)'); assert.equal(keyCell(null, null), '');
  assert.equal(keyCell('Am', null), 'Am');
  assert.deepEqual(readKeyCell('E (Capo 1ª casa)'), { key: 'E', capo: 1, free: false });
  assert.deepEqual(readKeyCell(''), { key: null, capo: null, free: false });
  assert.equal(readKeyCell('E - versão acústica').free, true);
  assert.equal(readKeyCell('D#').free, true); // fora da lista de 24 tons
});

test('changedFields só leva o que mudou, com o valor antigo', () => {
  assert.deepEqual(changedFields({ BPM: '123', RITMO: 'VALSA\r\n' }, { BPM: '123', RITMO: 'VALSA', AUTOR: 'X' }),
    { AUTOR: { antes: '', depois: 'X' } });
});

test('KEYS24: 12 maiores e 12 menores na grafia de transposeKey', () => {
  assert.equal(KEYS24.length, 24);
  assert.ok(KEYS24.includes('Eb') && KEYS24.includes('G#m') && KEYS24.includes('Bbm'));
});

test('FIELDS na ordem da spec, cada um numa seção conhecida', () => {
  assert.deepEqual(SECTIONS, ['Música', 'Tons', 'Ritmo', 'Tema', 'Links', 'Letra', 'Cifra']);
  assert.deepEqual(FIELDS.map((f) => f.col), ['TÍTULO DA MÚSICA', 'AUTOR', 'VERSÃO', 'GÊNERO', 'DURAÇÃO',
    'TOM ORIGINAL', 'TOM MASCULINO', 'TOM FEMININO', 'BPM', 'COMPASSO', 'RITMO', 'TEMA', 'TEMA SUGERIDO',
    'LINK YOUTUBE', 'LINK CIFRACLUB', 'LETRA', 'CIFRA']);
  assert.ok(FIELDS.every((f) => SECTIONS.includes(f.section) && f.label));
});

test('themeOptions: temas existentes, sem repetição, em ordem', () => {
  assert.deepEqual(themeOptions([{ theme: 'LOUVOR' }, { theme: '' }, { theme: 'ADORAÇÃO' }, { theme: 'LOUVOR' }]), ['ADORAÇÃO', 'LOUVOR']);
});

test('tooLong acha a coluna que passa de 50000 caracteres', () => {
  assert.equal(tooLong({ LETRA: 'x'.repeat(50000) }), null);
  assert.equal(tooLong({ BPM: '1', LETRA: 'x'.repeat(50001) }), 'LETRA');
});
