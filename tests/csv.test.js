import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV } from '../lib/csv.js';

test('usa o cabeçalho como chave, com trim', () => {
  assert.deepEqual(parseCSV(' ID ,TÍTULO\n1,A TUA PROMESSA\n'), [{ ID: '1', 'TÍTULO': 'A TUA PROMESSA' }]);
});

test('célula com quebra de linha, vírgula e aspas é uma célula só', () => {
  const rows = parseCSV('T,LETRA\nX,"linha 1\nlinha 2, com vírgula e ""aspas"""\n');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].LETRA, 'linha 1\nlinha 2, com vírgula e "aspas"');
});

test('linha curta completa com vazio', () => {
  assert.deepEqual(parseCSV('A,B,C\n1\n'), [{ A: '1', B: '', C: '' }]);
});

test('aceita CRLF e arquivo sem quebra final', () => {
  assert.deepEqual(parseCSV('A,B\r\n1,"x\r\ny"\r\n2,z'), [{ A: '1', B: 'x\ny' }, { A: '2', B: 'z' }]);
});

test('ignora BOM e linhas totalmente vazias', () => {
  assert.deepEqual(parseCSV('﻿A\n\n1\n'), [{ A: '1' }]);
});

test('lê o export real da planilha', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const p = new URL('./fixtures/repertorio.csv', import.meta.url);
  if (!existsSync(p)) return;
  const rows = parseCSV(readFileSync(p, 'utf8'));
  assert.equal(rows.length, 132);
  assert.equal(rows[0]['TÍTULO DA MÚSICA'], 'A TUA PROMESSA');
  assert.match(rows[0].LETRA, /^Tom - 1/);
});
