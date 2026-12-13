// Transpõe os acordes de uma célula (LETRA ou CIFRA) sem mexer em letra, graus, espaços ou na tabela de tons.
import { transposeChord, semitonesBetween } from './chords.js';
import { lineBlocks } from './song.js';

// Troca tokens [{col, text}] (colunas na linha crua) pelos transpostos.
// keepCols: acorde mais curto mantém a coluna dos seguintes; mais longo empurra, com pelo menos um espaço.
function replaceTokens(line, toks, fn, keepCols) {
  let out = '';
  let last = 0;
  for (const t of [...toks].sort((a, b) => a.col - b.col)) {
    let gap = line.slice(last, t.col);
    if (keepCols && /^\s*$/.test(gap) && last > 0) {
      const want = Math.max(1, t.col - out.length);
      gap = ' '.repeat(want);
    } else if (keepCols && last === 0) {
      gap = gap.padEnd(Math.max(0, t.col - out.length));
    }
    out += gap + fn(t.text);
    last = t.col + t.text.length;
  }
  return out + line.slice(last);
}

export function transposeCell(text, from, to, { cifra = false } = {}) {
  const n = semitonesBetween(from, to);
  const fn = (c) => transposeChord(c, n, to);
  const parts = (text ?? '').split(/(\r?\n)/);
  const blocks = lineBlocks(text, { cifra });
  let li = 0;
  return parts.map((p, i) => {
    if (i % 2) return p; // separador de linha
    const b = blocks[li++];
    if (!b || !b.tokens?.length) return p;
    const off = b.offset ?? 0;
    const toks = b.tokens.filter((t) => t.chord).map((t) => ({ text: t.text, col: t.col + off }));
    return replaceTokens(p, toks, fn, cifra && b.type === 'chords');
  }).join('');
}
