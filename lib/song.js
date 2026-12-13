// Transforma uma linha da planilha numa música pronta para exibir.
import { isChordToken, bestKey, keyFit, parseChord, transposeKey, harmonicField } from './chords.js';

const HEADERS = new Set(['intro', 'introducao', 'estrofe', 'verso', 'refrao', 'ponte', 'final', 'instrumental',
  'solo', 'pausa', 'interludio', 'coro', 'parte']);
const DEGREE = /^[b#]?[1-7](m|°)?$/;
const REPEAT = /^\(?\d+x\)?$/i;
const SEPARATOR = /^[-–:|]$/;

const norm = (s) => s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();

function tokenize(line) {
  const out = [];
  for (const m of line.matchAll(/\(|\)|[^\s()]+/g)) out.push({ text: m[0], col: m.index });
  return out;
}

export function parseKeyCell(s) {
  const t = (s ?? '').trim();
  const m = /^([A-G][#b]?m?)(?![a-z])/.exec(t);
  const capo = /capo\D*(\d+)/i.exec(t);
  return { key: m ? m[1] : null, capo: capo ? Number(capo[1]) : null };
}

function isHeaderStart(n) {
  const first = n.split(/[\s\-–:(.]+/)[0];
  if (HEADERS.has(first)) return true;
  if (first === 'pre' || first === 'pre-r') return /^pre[\s\-.]*r/.test(n);
  if (first === 'tudo') return /^tudo\s*[:\-–]/.test(n);
  return false;
}

// "<nome curto> - <acordes> [- graus]": devolve a posição onde o nome termina.
function shortNameEnd(s) {
  const m = /^(.+?)\s+[-–]\s+/.exec(s);
  if (!m || m[1].split(/\s+/).length > 3) return -1;
  const rest = s.slice(m[0].length).split(/\s+[-–]\s+/)[0];
  const toks = tokenize(rest).filter((t) => t.text !== '(' && t.text !== ')' && !REPEAT.test(t.text));
  return toks.length && toks.every((t) => isChordToken(t.text)) ? m[1].length : -1;
}

function sectionBlock(s) {
  const toks = tokenize(s);
  let end = shortNameEnd(s);
  if (end < 0) {
    if (!isHeaderStart(norm(s))) return null;
    const firstChord = toks.find((t) => isChordToken(t.text));
    end = firstChord ? firstChord.col : s.length;
  }
  const name = s.slice(0, end).replace(/[\s\-–:]+$/, '').trim();
  const tokens = toks
    .filter((t) => t.col >= end && !SEPARATOR.test(t.text) && !DEGREE.test(t.text))
    .map((t) => ({ text: t.text, col: t.col, chord: isChordToken(t.text) }));
  return { type: 'section', name, tokens };
}

function chordLine(line, minChords) {
  const toks = tokenize(line);
  const chords = toks.filter((t) => isChordToken(t.text));
  const ok = toks.every((t) => isChordToken(t.text) || REPEAT.test(t.text) || SEPARATOR.test(t.text) || t.text === '(' || t.text === ')');
  if (!ok || chords.length < minChords) return null;
  return { type: 'chords', tokens: toks.map((t) => ({ ...t, chord: isChordToken(t.text) })) };
}

// Um bloco por linha do texto (null = linha da tabela de tons colada). Blocos de parte trazem
// `offset`: onde o texto da linha começa (as colunas dos tokens contam a partir dele).
export function lineBlocks(text, { cifra = false } = {}) {
  const out = [];
  let inTable = false;
  for (const raw of (text ?? '').replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const s = line.trim();
    if (/^\*?\s*tom\s*-/.test(norm(s))) { inTable = true; out.push(null); continue; }
    if (inTable) { if (!s) inTable = false; out.push(null); continue; }
    if (!s) { out.push({ type: 'blank' }); continue; }
    const bracket = cifra && /^\[(.+)\]$/.exec(s);
    if (bracket) { out.push({ type: 'section', name: bracket[1].trim(), tokens: [] }); continue; }
    const sec = chordLine(line, cifra ? 1 : 2) ? null : sectionBlock(s);
    if (sec) Object.defineProperty(sec, 'offset', { value: line.length - line.trimStart().length });
    out.push(chordLine(line, cifra ? 1 : 2) ?? sec ?? { type: 'lyric', text: line });
  }
  return out;
}

export function parseText(text, opts = {}) {
  const blocks = lineBlocks(text, opts).filter(Boolean);
  while (blocks[0]?.type === 'blank') blocks.shift();
  return blocks;
}

export function songChords(song) {
  return song.blocks.flatMap((b) => (b.tokens ?? []).filter((t) => t.chord).map((t) => t.text));
}

export const hasChords = (song) => songChords(song).length > 0;

const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Tom maior de referência (o relativo maior, quando o tom é menor), na grafia de transposeKey.
const majorOf = (key) => transposeKey(parseChord(key).suffix.startsWith('m') ? harmonicField(key)[2].chord : key, 0);

export function rowToSong(row, index) {
  const title = (row['TÍTULO DA MÚSICA'] ?? '').trim();
  if (!title) return null;
  const cifra = (row.CIFRA ?? '').trim();
  const song = {
    index,
    id: (row.ID ?? '').trim() || slug(title),
    title,
    theme: (row['TEMA SUGERIDO'] ?? '').trim(),
    bpm: (row.BPM ?? '').trim(),
    ritmo: (row.RITMO ?? '').trim(),
    youtube: (row['LINK YOUTUBE'] ?? '').trim(),
    blocks: cifra ? parseText(row.CIFRA, { cifra: true }) : parseText(row.LETRA),
    row,
    writtenKey: null, originalKey: null, playKey: null, suggestedKey: null, keyMismatch: null, capo: null,
  };
  // Os acordes guardados contam como escritos no TOM ORIGINAL; a música abre no TOM MASCULINO (o tom em que o Leon toca).
  const masc = parseKeyCell(row['TOM MASCULINO']);
  const orig = parseKeyCell(row['TOM ORIGINAL']);
  song.originalKey = orig.key;
  song.writtenKey = orig.key;
  const play = masc.key ? masc : orig;
  song.playKey = play.key;
  song.capo = play.capo;
  const chords = songChords(song);
  if (!chords.length) return song;
  if (!orig.key) {
    song.suggestedKey = bestKey(chords);
    return song;
  }
  const best = bestKey(chords);
  const fitOrig = keyFit(chords, orig.key);
  if (fitOrig < 0.6 && best !== majorOf(orig.key)) song.keyMismatch = best;
  // acordes escritos no tom de tocar: encaixam melhor no masculino que no original
  else if (masc.key && masc.key !== orig.key && keyFit(chords, masc.key) > fitOrig) song.keyMismatch = masc.key;
  return song;
}
