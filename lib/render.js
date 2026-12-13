// Monta linhas de acordes mantendo as colunas da cifra original.
// fns: uma função por linha de saída (ex.: [acorde] ou [acorde, grau]); só é aplicada a tokens de acorde.
export function layoutLines(tokens, fns) {
  const out = fns.map(() => '');
  let cursor = 0;
  for (const t of [...tokens].sort((a, b) => a.col - b.col)) {
    const texts = fns.map((f) => (t.chord ? String(f(t.text)) : t.text));
    const start = Math.max(t.col, cursor === 0 ? 0 : cursor + 1);
    const width = Math.max(...texts.map((s) => s.length));
    texts.forEach((s, i) => { out[i] = out[i].padEnd(start) + s; });
    cursor = start + width;
  }
  return out.map((s) => s.replace(/\s+$/, ''));
}
