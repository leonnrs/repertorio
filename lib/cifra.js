// Modelo do editor de cifra: texto da coluna CIFRA <-> linhas com sílabas e acordes. Funções puras.
// Doc = { lines: Line[] }
// Line = {type:'section', name, seq} | {type:'lyric', syl: Syl[]} | {type:'chords', chords} | {type:'blank'}
// Syl = {text, space, chord}  (space = vem espaço depois; chord pode ter mais de um acorde separado por espaço)
import { isChordToken } from './chords.js';
import { parseText } from './song.js';
import { syllables } from './syllables.js';

const REPEAT = /^\(?\d+x\)?$/i;
const SEPARATOR = /^[-–:|]$/;
const tokens = (line) => [...line.matchAll(/\(|\)|[^\s()]+/g)].map((m) => ({ text: m[0], col: m.index }));
const bracket = (s) => /^\[(.+)\]$/.exec(s.trim());

function isChordLine(line) {
  const t = tokens(line);
  return t.some((x) => isChordToken(x.text))
    && t.every((x) => isChordToken(x.text) || REPEAT.test(x.text) || SEPARATOR.test(x.text) || x.text === '(' || x.text === ')');
}

// Letra em sílabas, cada uma com a coluna onde começa na linha crua.
function sylsOf(raw) {
  const out = [];
  const words = [...raw.matchAll(/\S+/g)];
  words.forEach((w, wi) => {
    let col = w.index;
    const parts = syllables(w[0]);
    parts.forEach((p, pi) => {
      out.push({ text: p, space: pi === parts.length - 1 && wi < words.length - 1, chord: null, col });
      col += p.length;
    });
  });
  return out;
}

const strip = (syl) => syl.map(({ text, space, chord }) => ({ text, space, chord }));

function lyricLine(raw, chordToks = []) {
  const syl = sylsOf(raw);
  if (syl.length) {
    for (const c of chordToks) {
      let k = 0;
      syl.forEach((s, i) => { if (s.col <= c.col) k = i; });
      syl[k].chord = syl[k].chord ? `${syl[k].chord} ${c.text}` : c.text;
    }
  }
  return { type: 'lyric', syl: strip(syl) };
}

export function fromCifra(text) {
  const raw = (text ?? '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, ''));
  const lines = [];
  for (let i = 0; i < raw.length; i++) {
    const s = raw[i];
    const b = bracket(s);
    if (b) { lines.push({ type: 'section', name: b[1].trim(), seq: [] }); continue; }
    if (!s.trim()) { lines.push({ type: 'blank' }); continue; }
    if (isChordLine(s)) {
      const next = raw[i + 1];
      if (next != null && next.trim() && !bracket(next) && !isChordLine(next)) {
        lines.push(lyricLine(next, tokens(s)));
        i++;
      } else {
        lines.push({ type: 'chords', chords: tokens(s).map((t) => t.text) });
      }
      continue;
    }
    lines.push(lyricLine(s));
  }
  return { lines };
}

function words(syl) {
  const out = [[]];
  syl.forEach((s, i) => { out.at(-1).push(s); if (s.space && i < syl.length - 1) out.push([]); });
  return out;
}

const lyricText = (syl) => syl.map((s) => s.text + (s.space ? ' ' : '')).join('').trimEnd();

function lyricToCifra(syl) {
  if (!syl.some((s) => s.chord)) return [lyricText(syl)];
  let text = '';
  let chords = '';
  for (const w of words(syl)) {
    const offsets = [];
    let o = 0;
    for (const s of w) { offsets.push(o); o += s.text.length; }
    const first = w.findIndex((s) => s.chord);
    let start = text.length;
    if (first >= 0) start = Math.max(start, chords.length - offsets[first]);
    text = text.padEnd(start);
    w.forEach((s, i) => {
      if (!s.chord) return;
      const pos = Math.max(start + offsets[i], chords.length);
      chords = chords.padEnd(pos) + s.chord + ' ';
    });
    text += w.map((s) => s.text).join('') + ' ';
  }
  return [chords.trimEnd(), text.trimEnd()];
}

function lineText(l, withChords) {
  if (l.type === 'section') return [`[${l.name}]`];
  if (l.type === 'blank') return [''];
  if (l.type === 'chords') return [l.chords.join('  ')];
  return withChords ? lyricToCifra(l.syl) : [lyricText(l.syl)];
}

export const toCifra = (doc) => doc.lines.flatMap((l) => lineText(l, true)).join('\n');
export const lyricsText = (doc) => doc.lines.flatMap((l) => lineText(l, false)).join('\n');

export function fromLetra(letra) {
  const lines = parseText(letra).map((b) => {
    if (b.type === 'section') return { type: 'section', name: b.name, seq: b.tokens.filter((t) => t.chord).map((t) => t.text) };
    if (b.type === 'chords') return { type: 'chords', chords: b.tokens.map((t) => t.text) };
    if (b.type === 'lyric') return lyricLine(b.text);
    return { type: 'blank' };
  });
  while (lines.at(-1)?.type === 'blank') lines.pop();
  const out = [];
  lines.forEach((l, i) => {
    out.push(l);
    if (l.type !== 'section' || !l.seq.length) return;
    const next = lines.slice(i + 1).find((x) => x.type !== 'blank');
    if (next?.type !== 'lyric') out.push({ type: 'chords', chords: [...l.seq] });
  });
  return { lines: out };
}

const clone = (doc) => ({ lines: doc.lines.map((l) => (l.syl ? { ...l, syl: l.syl.map((s) => ({ ...s })) } : l.chords ? { ...l, chords: [...l.chords] } : { ...l })) });

export function paint(doc, line, syl, chord) {
  const d = clone(doc);
  const s = d.lines[line].syl[syl];
  s.chord = chord == null || s.chord === chord ? null : chord;
  return d;
}

export function appendChord(doc, line, chord) {
  const d = clone(doc);
  d.lines[line].chords.push(chord);
  return d;
}

export function removeChord(doc, line, index) {
  const d = clone(doc);
  d.lines[line].chords.splice(index, 1);
  return d;
}

// Todos os acordes da música (sílabas, linhas de acordes e sequências das partes), sem repetir, na ordem em que aparecem.
export function chordsIn(doc) {
  const seen = new Set();
  const add = (c) => { for (const x of String(c ?? '').split(/\s+/)) if (x) seen.add(x); };
  for (const l of doc.lines) {
    if (l.type === 'section') l.seq.forEach(add);
    else if (l.type === 'chords') l.chords.forEach(add);
    else if (l.type === 'lyric') l.syl.forEach((s) => add(s.chord));
  }
  return [...seen];
}

export function sequenceFor(doc, line) {
  for (let i = line; i >= 0; i--) if (doc.lines[i].type === 'section') return [...doc.lines[i].seq];
  return [];
}

// Pares (i, j) de uma subsequência comum mais longa entre a e b (comparando com eq).
function lcs(a, b, eq = (x, y) => x === y) {
  const n = a.length, m = b.length;
  const t = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = eq(a[i], b[j]) ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const pairs = [];
  for (let i = 0, j = 0; i < n && j < m;) {
    if (eq(a[i], b[j])) { pairs.push([i, j]); i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  }
  return pairs;
}

function carryChords(oldSyl, newSyl) {
  const map = new Map(lcs(oldSyl.map((s) => s.text), newSyl.map((s) => s.text)));
  oldSyl.forEach((s, i) => {
    if (!s.chord || !newSyl.length) return;
    let j = map.get(i);
    for (let k = i + 1; j == null && k < oldSyl.length; k++) j = map.get(k);
    if (j == null) j = newSyl.length - 1;
    newSyl[j].chord = newSyl[j].chord ? `${newSyl[j].chord} ${s.chord}` : s.chord;
  });
}

export function setLyrics(doc, text) {
  const fresh = fromCifra(text);
  // seções mantêm a sequência da seção de mesmo nome
  const oldSections = doc.lines.filter((l) => l.type === 'section');
  for (const l of fresh.lines.filter((x) => x.type === 'section')) {
    const k = oldSections.findIndex((o) => o.name === l.name);
    if (k >= 0) { l.seq = [...oldSections[k].seq]; oldSections.splice(k, 1); }
  }
  const oldLy = doc.lines.filter((l) => l.type === 'lyric');
  const newLy = fresh.lines.filter((l) => l.type === 'lyric');
  newLy.forEach((l) => l.syl.forEach((s) => { s.chord = null; }));
  const key = (l) => lyricText(l.syl);
  const matched = lcs(oldLy, newLy, (a, b) => key(a) === key(b));
  // linhas não casadas no mesmo intervalo são pareadas em ordem (foram editadas)
  const pairs = [];
  let pi = 0, pj = 0;
  for (const [i, j] of [...matched, [oldLy.length, newLy.length]]) {
    for (let a = pi, b = pj; a < i && b < j; a++, b++) pairs.push([a, b]);
    if (i < oldLy.length) pairs.push([i, j]);
    pi = i + 1; pj = j + 1;
  }
  for (const [i, j] of pairs) carryChords(oldLy[i].syl, newLy[j].syl);
  return fresh;
}
