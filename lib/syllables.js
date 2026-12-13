// Divide uma palavra em sílabas aproximadas (português), só para saber onde o dedo pode tocar.
// Não precisa ser gramaticalmente perfeita: vogais seguidas formam um núcleo só.

const VOWEL = /[aeiouáéíóúâêôãõàüy]/i;
const PAIRS = new Set(['ch', 'lh', 'nh', 'qu', 'gu', 'pr', 'br', 'tr', 'dr', 'cr', 'gr', 'fr', 'vr', 'pl', 'bl', 'cl', 'gl', 'fl']);

export function syllables(word) {
  const ch = [...word];
  const nuclei = [];
  for (let i = 0; i < ch.length; i++) {
    if (!VOWEL.test(ch[i])) continue;
    if (nuclei.length && nuclei.at(-1).end === i) nuclei.at(-1).end = i + 1;
    else nuclei.push({ start: i, end: i + 1 });
  }
  if (nuclei.length < 2) return [word];
  const cuts = [0];
  for (let k = 1; k < nuclei.length; k++) {
    const from = nuclei[k - 1].end, to = nuclei[k].start;
    const n = to - from;
    const lastTwo = ch.slice(to - 2, to).join('').toLowerCase();
    cuts.push(n <= 1 ? from : n >= 2 && PAIRS.has(lastTwo) ? to - 2 : to - 1);
  }
  cuts.push(ch.length);
  return cuts.slice(0, -1).map((c, i) => ch.slice(c, cuts[i + 1]).join(''));
}
