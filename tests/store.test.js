import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSongs, getSongPrefs, setSongPrefs, getSheetUrl, setSheetUrl,
  getScriptConn, setScriptConn, upsertRow, getDraft, setDraft, clearDraft, movePrefs, getHeader } from '../lib/store.js';

const CSV = 'ID,TÍTULO DA MÚSICA,LETRA\n1,AMIGO,"Intro - A E D"\n,  ,\n';

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}

const ROWS = { cabecalho: ['ID', 'TÍTULO DA MÚSICA', 'LETRA'], linhas: [['1', 'AMIGO', 'Intro - A E D'], ['', 'SEM ID', '']] };
const okApi = { listar: async () => ({ ok: true, ...ROWS, lidoEm: 'x' }) };
const badApi = { listar: async () => { throw new Error('SEM_INTERNET'); } };

test('com o script: lê pela rede e guarda as linhas', async () => {
  const storage = memStorage();
  const r = await loadSongs({ api: okApi, storage });
  assert.equal(r.source, 'rede');
  assert.deepEqual(r.songs.map((s) => s.title), ['AMIGO', 'SEM ID']);
  assert.deepEqual(JSON.parse(storage.getItem('rep.rows')), ROWS);
});

test('com o script e sem rede: usa as linhas salvas, depois o CSV salvo', async () => {
  const r1 = await loadSongs({ api: badApi, storage: memStorage({ 'rep.rows': JSON.stringify(ROWS) }) });
  assert.equal(r1.source, 'salvo');
  assert.equal(r1.songs.length, 2);
  const r2 = await loadSongs({ api: badApi, storage: memStorage({ 'rep.csv': CSV }) });
  assert.deepEqual(r2.songs.map((s) => s.title), ['AMIGO']);
  await assert.rejects(loadSongs({ api: badApi, storage: memStorage() }), /SEM_DADOS/);
});

test('conexão do script fica no aparelho e é validada', () => {
  const storage = memStorage();
  assert.deepEqual(getScriptConn(storage), { url: '', codigo: '' });
  assert.equal(setScriptConn({ url: 'https://exemplo.com/exec', codigo: 'c' }, storage), false);
  assert.equal(setScriptConn({ url: 'https://script.google.com/macros/s/AK/exec', codigo: ' ' }, storage), false);
  assert.equal(setScriptConn({ url: ' https://script.google.com/macros/s/AK/exec ', codigo: ' abc ' }, storage), true);
  assert.deepEqual(getScriptConn(storage), { url: 'https://script.google.com/macros/s/AK/exec', codigo: 'abc' });
});

test('upsertRow troca pela ID, acha música sem ID pelo título e acrescenta nova', () => {
  const storage = memStorage({ 'rep.rows': JSON.stringify(ROWS) });
  upsertRow({ ID: '1', 'TÍTULO DA MÚSICA': 'AMIGO', LETRA: 'nova' }, storage);
  upsertRow({ ID: 'ab12cd34', 'TÍTULO DA MÚSICA': 'SEM ID', LETRA: 'x' }, storage);
  upsertRow({ ID: 'ffffffff', 'TÍTULO DA MÚSICA': 'NOVA', LETRA: '' }, storage);
  assert.deepEqual(JSON.parse(storage.getItem('rep.rows')).linhas,
    [['1', 'AMIGO', 'nova'], ['ab12cd34', 'SEM ID', 'x'], ['ffffffff', 'NOVA', '']]);
});

test('rascunho: grava, lê e apaga', () => {
  const storage = memStorage();
  assert.equal(getDraft('1', storage), null);
  setDraft('1', { BPM: '90' }, storage);
  const d = getDraft('1', storage);
  assert.deepEqual(d.values, { BPM: '90' });
  assert.ok(d.savedAt);
  clearDraft('1', storage);
  assert.equal(getDraft('1', storage), null);
});

test('movePrefs leva o tom salvo do slug para a ID nova', () => {
  const storage = memStorage();
  setSongPrefs('sem-id', { semitones: 2, speed: 4, mode: 'graus', key: null }, storage);
  movePrefs('sem-id', 'ab12cd34', storage);
  assert.equal(getSongPrefs('ab12cd34', storage).semitones, 2);
  assert.equal(storage.getItem('rep.pref.sem-id'), null);
});
const okFetch = async () => ({ ok: true, text: async () => CSV });
const badFetch = async () => { throw new Error('offline'); };

test('rede ok: lê, salva e diz a origem', async () => {
  const storage = memStorage();
  const r = await loadSongs({ url: 'x', fetchFn: okFetch, storage });
  assert.equal(r.source, 'rede');
  assert.deepEqual(r.songs.map((s) => s.title), ['AMIGO']);
  assert.equal(storage.getItem('rep.csv'), CSV);
  assert.ok(r.updatedAt);
});

test('rede falha com dados salvos: usa o salvo', async () => {
  const storage = memStorage({ 'rep.csv': CSV, 'rep.updatedAt': '2026-12-13T10:00:00' });
  const r = await loadSongs({ url: 'x', fetchFn: badFetch, storage });
  assert.equal(r.source, 'salvo');
  assert.equal(r.updatedAt, '2026-12-13T10:00:00');
  assert.equal(r.songs.length, 1);
});

test('resposta HTTP de erro conta como falha de rede', async () => {
  const storage = memStorage({ 'rep.csv': CSV });
  const r = await loadSongs({ url: 'x', fetchFn: async () => ({ ok: false, text: async () => '<html>' }), storage });
  assert.equal(r.source, 'salvo');
});

test('resposta que não é a planilha (HTML) não sobrescreve o salvo', async () => {
  const storage = memStorage({ 'rep.csv': CSV });
  const r = await loadSongs({ url: 'x', fetchFn: async () => ({ ok: true, text: async () => '<!DOCTYPE html><p>login</p>' }), storage });
  assert.equal(r.source, 'salvo');
  assert.equal(storage.getItem('rep.csv'), CSV);
});

test('sem link configurado usa o salvo', async () => {
  const storage = memStorage({ 'rep.csv': CSV });
  const r = await loadSongs({ url: '', fetchFn: okFetch, storage });
  assert.equal(r.source, 'salvo');
});

test('rede falha sem nada salvo: SEM_DADOS', async () => {
  await assert.rejects(loadSongs({ url: 'x', fetchFn: badFetch, storage: memStorage() }), /SEM_DADOS/);
});

test('storage que lança erro não derruba o carregamento', async () => {
  const storage = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } };
  const r = await loadSongs({ url: 'x', fetchFn: okFetch, storage });
  assert.equal(r.songs.length, 1);
});

test('preferências por música: padrão, salvar e ler', () => {
  const storage = memStorage();
  assert.deepEqual(getSongPrefs('1', storage), { semitones: 0, speed: 3, mode: 'acordes', key: null });
  setSongPrefs('1', { semitones: 2, speed: 5, mode: 'graus', key: 'D' }, storage);
  assert.deepEqual(getSongPrefs('1', storage), { semitones: 2, speed: 5, mode: 'graus', key: 'D' });
  assert.deepEqual(getSongPrefs('2', storage).semitones, 0);
});

test('preferência corrompida volta ao padrão', () => {
  const storage = memStorage({ 'rep.pref.1': '{quebrado' });
  assert.equal(getSongPrefs('1', storage).mode, 'acordes');
});

test('link da planilha fica só no aparelho, e só aceita CSV publicado do Google', () => {
  const storage = memStorage();
  assert.equal(getSheetUrl(storage), '');
  const good = 'https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?gid=0&single=true&output=csv';
  assert.equal(setSheetUrl('  ' + good + ' ', storage), true);
  assert.equal(getSheetUrl(storage), good);
  assert.equal(setSheetUrl('https://docs.google.com/spreadsheets/d/123/edit?usp=drivesdk', storage), false);
  assert.equal(setSheetUrl('https://exemplo.com/a.csv', storage), false);
  assert.equal(getSheetUrl(storage), good);
});

test('getHeader: cabeçalho salvo pelo script, ou vazio', () => {
  assert.deepEqual(getHeader(memStorage()), []);
  assert.deepEqual(getHeader(memStorage({ 'rep.rows': JSON.stringify(ROWS) })), ['ID', 'TÍTULO DA MÚSICA', 'LETRA']);
});
