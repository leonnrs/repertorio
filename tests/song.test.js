import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseKeyCell, parseText, rowToSong, hasChords, songChords } from '../lib/song.js';

const row = (o) => ({ ID: '', 'TÍTULO DA MÚSICA': 'X', 'TOM ORIGINAL': '', 'TOM MASCULINO': '', BPM: '', RITMO: '', 'LINK YOUTUBE': '', LETRA: '', 'TEMA SUGERIDO': '', ...o });
const chordsOf = (b) => b.tokens.filter((t) => t.chord).map((t) => t.text);

test('parseKeyCell lê tom e capo', () => {
  assert.deepEqual(parseKeyCell('E (Capo 1ª casa)'), { key: 'E', capo: 1 });
  assert.deepEqual(parseKeyCell('Am'), { key: 'Am', capo: null });
  assert.deepEqual(parseKeyCell(' C# '), { key: 'C#', capo: null });
  assert.deepEqual(parseKeyCell(''), { key: null, capo: null });
});

test('linha de acordes na CIFRA guarda a coluna de cada acorde', () => {
  const [b] = parseText('D           Em', { cifra: true });
  assert.equal(b.type, 'chords');
  assert.deepEqual(b.tokens.map((t) => [t.text, t.col]), [['D', 0], ['Em', 12]]);
});

test('na CIFRA, um acorde sozinho é linha de acordes', () => {
  assert.equal(parseText('   G', { cifra: true })[0].type, 'chords');
});

test('verso que começa com palavra igual a acorde é letra', () => {
  assert.equal(parseText('E é a tua promessa que me faz reviver')[0].type, 'lyric');
  assert.equal(parseText('Em qualquer esquina, Maria')[0].type, 'lyric');
  assert.equal(parseText('E ao ver o Teu olhar, percebi que me Amas')[0].type, 'lyric');
});

test('na LETRA, um acorde sozinho sem nome de parte é letra', () => {
  assert.equal(parseText('E')[0].type, 'lyric');
});

test('linha de parte com acordes e graus: graus descartados', () => {
  const [b] = parseText('Estrofe (2x) (Dedilhado) - D Em Bm G - 1 2m 6m 4');
  assert.equal(b.type, 'section');
  assert.equal(b.name, 'Estrofe (2x) (Dedilhado)');
  assert.deepEqual(chordsOf(b), ['D', 'Em', 'Bm', 'G']);
  assert.ok(!b.tokens.some((t) => /^[1-7]m?$/.test(t.text)));
});

test('linha de parte sem traço e com parênteses', () => {
  const [b] = parseText('Pré-R. (2x) (D.) Bm A G Em G Bm F#m - 6m 5 4 2m 4 6m 3m');
  assert.equal(b.type, 'section');
  assert.equal(b.name, 'Pré-R. (2x) (D.)');
  assert.deepEqual(chordsOf(b), ['Bm', 'A', 'G', 'Em', 'G', 'Bm', 'F#m']);
  const [c] = parseText('Refrão - A C#m E B (F#m E C#m G#m) - 4 6 1 5');
  assert.deepEqual(chordsOf(c), ['A', 'C#m', 'E', 'B', 'F#m', 'E', 'C#m', 'G#m']);
  assert.ok(c.tokens.some((t) => t.text === '('));
});

test('partes com nome curto e "Tudo"', () => {
  assert.deepEqual(chordsOf(parseText('A (2x) - Am C Am F - 6m 1 6m 4')[0]), ['Am', 'C', 'Am', 'F']);
  assert.deepEqual(chordsOf(parseText('Parte A - G#m E B F# - 6 4 1 5')[0]), ['G#m', 'E', 'B', 'F#']);
  assert.deepEqual(chordsOf(parseText('Tudo - D G A G')[0]), ['D', 'G', 'A', 'G']);
  assert.deepEqual(chordsOf(parseText('Tudo: D E C#m F#m (3x) F E')[0]), ['D', 'E', 'C#m', 'F#m', 'F', 'E']);
});

test('cabeçalho de parte sem acordes é parte; verso com "Tudo"/"Pre" é letra', () => {
  assert.deepEqual(parseText('Estrofe (Baixo - Marcando)')[0], { type: 'section', name: 'Estrofe (Baixo - Marcando)', tokens: [] });
  assert.equal(parseText('Tudo pelo tudo, tudo, tudo')[0].type, 'lyric');
  assert.equal(parseText('Precisamos de amor em nós!')[0].type, 'lyric');
  assert.equal(parseText('Pré Refrão')[0].type, 'section');
});

test('linha solta só de acordes vira linha de acordes', () => {
  const [b] = parseText('A C#m B ');
  assert.equal(b.type, 'chords');
});

test('tabela de graus colada é removida', () => {
  const blocks = parseText('Tom - 1    2m    3m\n     C - C    Dm    Em\n  * D - D    Em     F#m\n\nIntro - Bm D G - 6m 1 4');
  assert.deepEqual(blocks.map((b) => b.type), ['section']);
});

test('CIFRA tem prioridade sobre LETRA', () => {
  const s = rowToSong(row({ CIFRA: '[Intro]\nG  D', LETRA: 'Intro - Bm', 'TOM ORIGINAL': 'G' }), 0);
  assert.deepEqual(songChords(s), ['G', 'D']);
  assert.equal(s.blocks[0].type, 'section');
  assert.equal(s.blocks[0].name, 'Intro');
});

test('acordes contam como escritos no TOM ORIGINAL; música abre no TOM MASCULINO', () => {
  const s = rowToSong(row({ 'TOM ORIGINAL': 'F', 'TOM MASCULINO': 'G', LETRA: 'Estrofe - F Gm Am Bb C Dm' }), 0);
  assert.equal(s.writtenKey, 'F'); assert.equal(s.originalKey, 'F'); assert.equal(s.playKey, 'G'); assert.equal(s.keyMismatch, null);
});

test('masculino com capo e acordes no tom do masculino: aviso de tom que não bate', () => {
  const s = rowToSong(row({ 'TOM ORIGINAL': 'F', 'TOM MASCULINO': 'E (Capo 1ª casa)', LETRA: 'Intro - C#m B E B A' }), 0);
  assert.equal(s.writtenKey, 'F'); assert.equal(s.playKey, 'E'); assert.equal(s.capo, 1); assert.equal(s.keyMismatch, 'E');
});

test('sem TOM ORIGINAL: writtenKey nulo, sugestão pelos acordes, playKey do masculino', () => {
  const s = rowToSong(row({ 'TOM MASCULINO': 'D', LETRA: 'Intro - Bm D G\nRefrão - Em A D F#m' }), 0);
  assert.equal(s.writtenKey, null); assert.equal(s.suggestedKey, 'D'); assert.equal(s.playKey, 'D');
});

test('acordes encaixam melhor no masculino que no original: aviso mesmo com encaixe parcial', () => {
  const s = rowToSong(row({ 'TOM ORIGINAL': 'B', 'TOM MASCULINO': 'E', LETRA: 'Intro - A E C#m B\nRefrão - A E C#m B' }), 0);
  assert.equal(s.keyMismatch, 'E');
});

test('song.row guarda a linha', () => {
  assert.equal(rowToSong(row({ ID: 'ab12cd34' }), 0).row.ID, 'ab12cd34');
});

test('sem tom: writtenKey nulo e sugestão pelo encaixe', () => {
  const s = rowToSong(row({ LETRA: 'Intro - Bm D G\nRefrão - Em A D F#m' }), 0);
  assert.equal(s.writtenKey, null);
  assert.equal(s.suggestedKey, 'D');
});

test('tom que não bate com os acordes é sinalizado', () => {
  const s = rowToSong(row({ 'TOM ORIGINAL': 'D', LETRA: 'Intro - C G Am F\nRefrão - F G C Em' }), 0);
  assert.equal(s.keyMismatch, 'C');
  const ok = rowToSong(row({ 'TOM ORIGINAL': 'C', LETRA: 'Intro - C G Am F' }), 0);
  assert.equal(ok.keyMismatch, null);
});

test('música sem acordes', () => {
  const s = rowToSong(row({ LETRA: 'Tantos homens persegui\nquestionei' }), 3);
  assert.equal(hasChords(s), false);
  assert.equal(s.writtenKey, null);
  assert.equal(s.suggestedKey, null);
});

test('id: coluna ID ou título normalizado; título vazio → null', () => {
  assert.equal(rowToSong(row({ ID: '109f01a4' }), 0).id, '109f01a4');
  assert.equal(rowToSong(row({ 'TÍTULO DA MÚSICA': 'Pão de Misericórdia' }), 0).id, 'pao-de-misericordia');
  assert.equal(rowToSong(row({ 'TÍTULO DA MÚSICA': '  ' }), 0), null);
});

test('planilha real: nenhuma música quebra e as contagens batem com a Fase 0', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { parseCSV } = await import('../lib/csv.js');
  const p = new URL('./fixtures/repertorio.csv', import.meta.url);
  if (!existsSync(p)) return;
  const songs = parseCSV(readFileSync(p, 'utf8')).map(rowToSong).filter(Boolean);
  assert.equal(songs.length, 132);
  const withChords = songs.filter(hasChords).length;
  assert.ok(withChords >= 58 && withChords <= 61, `com acordes: ${withChords}`);
  const promessa = songs.find((s) => s.title === 'A TUA PROMESSA');
  assert.equal(promessa.writtenKey, 'D');
  assert.equal(promessa.blocks.find((b) => b.type === 'section').name, 'Intro');
});
