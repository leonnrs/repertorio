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

const ROWS_KEY = 'rep.rows';
const rowsToSongs = ({ cabecalho, linhas }) => linhas
  .map((l) => Object.fromEntries(cabecalho.map((h, i) => [String(h).trim(), l[i] ?? ''])))
  .map(rowToSong).filter(Boolean);
const readRows = (storage) => { try { const r = JSON.parse(read(storage, ROWS_KEY) ?? 'null'); return r?.cabecalho && r?.linhas ? r : null; } catch { return null; } };

export async function loadSongs({ url, fetchFn, storage, api }) {
  if (api) {
    try {
      const { cabecalho, linhas } = await api.listar();
      const updatedAt = localStamp();
      write(storage, ROWS_KEY, JSON.stringify({ cabecalho, linhas }));
      write(storage, DATE_KEY, updatedAt);
      return { songs: rowsToSongs({ cabecalho, linhas }), source: 'rede', updatedAt };
    } catch { /* sem internet ou erro do script: cai para o salvo */ }
    const rows = readRows(storage);
    if (rows) return { songs: rowsToSongs(rows), source: 'salvo', updatedAt: read(storage, DATE_KEY) };
  }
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

/* ---------- conexão com o script (fica só neste aparelho) ---------- */
const SCRIPT_URL_KEY = 'rep.script.url';
const SCRIPT_CODE_KEY = 'rep.script.codigo';
const SCRIPT_URL = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

export const getScriptConn = (storage) => ({ url: read(storage, SCRIPT_URL_KEY) ?? '', codigo: read(storage, SCRIPT_CODE_KEY) ?? '' });

export function setScriptConn({ url, codigo }, storage) {
  const u = (url ?? '').trim();
  const c = (codigo ?? '').trim();
  if (!SCRIPT_URL.test(u) || !c) return false;
  write(storage, SCRIPT_URL_KEY, u);
  write(storage, SCRIPT_CODE_KEY, c);
  return true;
}

export const getHeader = (storage) => (readRows(storage)?.cabecalho ?? []).map((h) => String(h).trim());

/* ---------- linha gravada: atualiza a cópia no aparelho ---------- */
export function upsertRow(linha, storage) {
  const rows = readRows(storage);
  if (!rows) return;
  const h = rows.cabecalho.map((x) => String(x).trim());
  const iId = h.indexOf('ID');
  const iTit = h.indexOf('TÍTULO DA MÚSICA');
  const arr = h.map((name) => linha[name] ?? '');
  let k = rows.linhas.findIndex((l) => linha.ID && l[iId] === linha.ID);
  if (k < 0) k = rows.linhas.findIndex((l) => !l[iId] && l[iTit] === linha['TÍTULO DA MÚSICA']);
  if (k < 0) rows.linhas.push(arr); else rows.linhas[k] = arr;
  write(storage, ROWS_KEY, JSON.stringify(rows));
}

/* ---------- rascunhos de edição ---------- */
const draftKey = (key) => `rep.draft.${key}`;

export function getDraft(key, storage) {
  try {
    const d = JSON.parse(read(storage, draftKey(key)) ?? 'null');
    return d && typeof d === 'object' && d.values ? d : null;
  } catch { return null; }
}

export const setDraft = (key, values, storage) => write(storage, draftKey(key), JSON.stringify({ savedAt: localStamp(), values }));

export function clearDraft(key, storage) {
  try { storage.removeItem(draftKey(key)); } catch { /* ignora */ }
}

/* ---------- música sem ID ganhou ID: preferências vão junto ---------- */
export function movePrefs(fromId, toId, storage) {
  const v = read(storage, `rep.pref.${fromId}`);
  if (v == null || fromId === toId) return;
  if (read(storage, `rep.pref.${toId}`) == null) write(storage, `rep.pref.${toId}`, v);
  try { storage.removeItem(`rep.pref.${fromId}`); } catch { /* ignora */ }
}

export function setSheetUrl(url, storage) {
  const u = (url ?? '').trim();
  if (!PUBLISHED_CSV.test(u)) return false;
  write(storage, URL_KEY, u);
  return true;
}
