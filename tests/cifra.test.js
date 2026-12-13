import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromCifra, toCifra, fromLetra, lyricsText, setLyrics, paint, appendChord, removeChord, sequenceFor, chordsIn } from '../lib/cifra.js';

test('chordsIn: acordes da música, sem repetir, na ordem em que aparecem', () => {
  const d = paint(fromCifra('[A]\nD/F#       Em\nQuando a manhã chegar\n\n[Intro]\nBm  D/F#  G'), 1, 1, 'A7 E');
  assert.deepEqual(chordsIn(d), ['D/F#', 'A7', 'E', 'Em', 'Bm', 'G']);
  const comSeq = fromLetra('Refrão - C G/B Am - 1 5 6m\nTe louvarei');
  assert.deepEqual(chordsIn(comSeq), ['C', 'G/B', 'Am']);
  assert.deepEqual(chordsIn(fromCifra('Só letra')), []);
});

const chorded = (line) => line.syl.filter((s) => s.chord).map((s) => [s.text, s.chord]);
const CIFRA = '[Estrofe]\nD          Em\nQuando a manhã chegar\n\n[Intro]\nBm  D  G';

test('fromCifra ancora acordes nas sílabas pela coluna', () => {
  const d = fromCifra(CIFRA);
  const l = d.lines[1];
  assert.equal(l.type, 'lyric');
  assert.deepEqual(chorded(l), [['Quan', 'D'], ['nhã', 'Em']]);
  assert.deepEqual(d.lines.at(-1), { type: 'chords', chords: ['Bm', 'D', 'G'] });
});

test('ida e volta: o que o editor escreve volta igual', () => {
  const d = paint(paint(fromCifra('[A]\nQuando a manhã chegar'), 1, 0, 'D'), 1, 3, 'Em');
  const t = toCifra(d);
  assert.equal(toCifra(fromCifra(t)), t);
});

test('acordes colados: palavra inteira é empurrada com espaços antes dela', () => {
  const d = paint(paint(fromCifra('Teu amor'), 0, 0, 'C#m7(9)'), 0, 1, 'A');
  assert.equal(toCifra(d), 'C#m7(9) A\nTeu     amor');
});

test('pintar o mesmo acorde de novo tira; null tira', () => {
  const d = paint(fromCifra('Vem cá'), 0, 0, 'D');
  assert.equal(paint(d, 0, 0, 'D').lines[0].syl[0].chord, null);
  assert.equal(paint(d, 0, 0, null).lines[0].syl[0].chord, null);
});

test('linha de letra que começa com acorde continua letra', () => {
  assert.equal(fromCifra('E é a tua promessa').lines[0].type, 'lyric');
});

test('linha só de acordes: toCifra separa por dois espaços', () => {
  assert.equal(toCifra(appendChord(fromCifra('[Intro]\nBm'), 1, 'G')), '[Intro]\nBm  G');
});

test('fromLetra: partes viram cabeçalho com a sequência; tabela de tons some; parte sem letra vira linha de acordes', () => {
  const d = fromLetra('Tom - 1 2m\n C - C Dm\n\nIntro - Bm D G - 6m 1 4\n\nEstrofe (2x) (Dedilhado) - D Em Bm G - 1 2m 6m 4\nVem cá\n');
  assert.deepEqual(d.lines.filter((l) => l.type === 'section').map((l) => [l.name, l.seq]),
    [['Intro', ['Bm', 'D', 'G']], ['Estrofe (2x) (Dedilhado)', ['D', 'Em', 'Bm', 'G']]]);
  assert.ok(d.lines.some((l) => l.type === 'chords' && l.chords.join(' ') === 'Bm D G'));
  assert.equal(toCifra(d).includes('Tom - 1'), false);
});

test('sequenceFor pega a seção de cima', () => {
  const d = fromLetra('Refrão - G D - 4 1\nLinha um\nLinha dois');
  assert.deepEqual(sequenceFor(d, 2), ['G', 'D']);
});

test('setLyrics mantém o acorde na sílaba; sílaba apagada passa o acorde para a seguinte', () => {
  let d = paint(paint(fromCifra('Quando a manhã chegar'), 0, 0, 'D'), 0, 4, 'Em');  // Quan(0) do a ma nhã(4)
  d = setLyrics(d, 'Quando a bela manhã chegar');
  assert.deepEqual(chorded(d.lines[0]), [['Quan', 'D'], ['nhã', 'Em']]);
  d = setLyrics(d, 'Quando a bela chegar');
  assert.deepEqual(chorded(d.lines[0]), [['Quan', 'D'], ['che', 'Em']]);
});

test('setLyrics: linha removida leva os acordes; linha nova entra sem acordes', () => {
  let d = paint(fromCifra('Um dois\nTrês quatro'), 1, 0, 'G');
  d = setLyrics(d, 'Um dois\nNova linha\nTrês quatro');
  assert.deepEqual(chorded(d.lines[2]), [['Três', 'G']]);
  assert.deepEqual(chorded(d.lines[1]), []);
});

test('lyricsText: cabeçalhos e letra, sem linhas de acordes sobre a letra', () => {
  assert.equal(lyricsText(fromCifra(CIFRA)), '[Estrofe]\nQuando a manhã chegar\n\n[Intro]\nBm  D  G');
});

test('removeChord tira um acorde da linha só de acordes sem mexer no original', () => {
  const d = fromCifra('[Intro]\nBm  D  G');
  assert.equal(toCifra(removeChord(d, 1, 1)), '[Intro]\nBm  G');
  assert.equal(toCifra(d), '[Intro]\nBm  D  G');
});
