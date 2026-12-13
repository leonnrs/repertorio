// Dados no aparelho: repertório baixado e preferências por música.
import { parseCSV } from './csv.js';
import { rowToSong } from './song.js';

const CSV_KEY = 'rep.csv';
const DATE_KEY = 'rep.updatedAt';
const DEFAULT_PREFS = { semitones: 0, speed: 3, mode: 'acordes', key: null };

const read = (storage, k) => { try { return storage.getItem(k); } catch { return null; } };
const write = (storage, k, v) => { try { storage.setItem(k, v); } catch { /* sem espaço ou bloqueado */ } };

const toSongs = (text) => parseCSV(text).map(rowToSong).filter(Boolean);
const looksLikeSheet = (text) => /T[IÍ]TULO DA M[UÚ]SICA/i.test(text.slice(0, 2000)) && !/^\s*</.test(text);

function localStamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export async function loadSongs({ url, fetchFn, storage }) {
  if (url) {
    try {
      const res = await fetchFn(url, { cache: 'no-store' });
      const text = res.ok ? await res.text() : '';
      if (looksLikeSheet(text)) {
        const updatedAt = localStamp();
        write(storage, CSV_KEY, text);
        write(storage, DATE_KEY, updatedAt);
        return { songs: toSongs(text), source: 'rede', updatedAt };
      }
    } catch { /* sem internet: cai para o salvo */ }
  }
  const saved = read(storage, CSV_KEY);
  if (!saved) throw new Error('SEM_DADOS');
  return { songs: toSongs(saved), source: 'salvo', updatedAt: read(storage, DATE_KEY) };
}

export function getSongPrefs(id, storage) {
  try {
    const v = JSON.parse(read(storage, `rep.pref.${id}`) ?? 'null');
    return { ...DEFAULT_PREFS, ...(v && typeof v === 'object' ? v : {}) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function setSongPrefs(id, prefs, storage) {
  write(storage, `rep.pref.${id}`, JSON.stringify({ ...DEFAULT_PREFS, ...prefs }));
}

const URL_KEY = 'rep.url';
const PUBLISHED_CSV = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[\w-]+\/pub\?.*output=csv/;

export const getSheetUrl = (storage) => read(storage, URL_KEY) ?? '';

export function setSheetUrl(url, storage) {
  const u = (url ?? '').trim();
  if (!PUBLISHED_CSV.test(u)) return false;
  write(storage, URL_KEY, u);
  return true;
}
