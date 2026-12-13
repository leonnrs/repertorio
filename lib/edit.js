// Regras do formulário de edição (puras, testadas em tests/edit.test.js).
import { transposeKey } from './chords.js';
import { parseKeyCell } from './song.js';

export const SECTIONS = ['Música', 'Tons', 'Ritmo', 'Tema', 'Links', 'Letra', 'Cifra'];

export const FIELDS = [
  { col: 'TÍTULO DA MÚSICA', label: 'Título', section: 'Música' },
  { col: 'AUTOR', label: 'Autor', section: 'Música' },
  { col: 'VERSÃO', label: 'Versão', section: 'Música' },
  { col: 'GÊNERO', label: 'Gênero', section: 'Música' },
  { col: 'DURAÇÃO', label: 'Duração', section: 'Música' },
  { col: 'TOM ORIGINAL', label: 'Original', section: 'Tons', key: true },
  { col: 'TOM MASCULINO', label: 'Masculino', section: 'Tons', key: true },
  { col: 'TOM FEMININO', label: 'Feminino', section: 'Tons', key: true },
  { col: 'BPM', label: 'BPM', section: 'Ritmo' },
  { col: 'COMPASSO', label: 'Compasso', section: 'Ritmo' },
  { col: 'RITMO', label: 'Ritmo', section: 'Ritmo' },
  { col: 'TEMA', label: 'Tema', section: 'Tema' },
  { col: 'TEMA SUGERIDO', label: 'Tema sugerido', section: 'Tema' },
  { col: 'LINK YOUTUBE', label: 'YouTube', section: 'Links' },
  { col: 'LINK CIFRACLUB', label: 'Cifra Club', section: 'Links' },
  { col: 'LETRA', label: 'Letra', section: 'Letra', long: true },
  { col: 'CIFRA', label: 'Cifra', section: 'Cifra', long: true },
];

export const KEYS24 = [
  ...Array.from({ length: 12 }, (_, i) => transposeKey('C', i)),
  ...Array.from({ length: 12 }, (_, i) => transposeKey('Am', i - 9)),
];

export const LIMITE_CELULA = 50000;

export const keyCell = (key, capo) => (key ? `${key}${capo ? ` (Capo ${capo}ª casa)` : ''}` : '');

export function readKeyCell(cell) {
  const t = (cell ?? '').trim();
  const { key, capo } = parseKeyCell(t);
  const free = !!t && (!key || !KEYS24.includes(key) || keyCell(key, capo) !== t);
  return { key, capo, free };
}

const norm = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim();

export function changedFields(row, values) {
  const out = {};
  for (const [col, depois] of Object.entries(values)) {
    const antes = row[col] ?? '';
    if (norm(antes) !== norm(depois)) out[col] = { antes, depois };
  }
  return out;
}

export const themeOptions = (songs) => [...new Set(songs.map((s) => (s.theme ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

export function tooLong(values) {
  for (const [col, v] of Object.entries(values)) if (String(v ?? '').length > LIMITE_CELULA) return col;
  return null;
}
