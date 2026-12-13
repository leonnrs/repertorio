import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, isScriptUrl } from '../lib/api.js';

const URL_OK = 'https://script.google.com/macros/s/AKfy-cb_1/exec';
function fakeFetch(reply) {
  const calls = [];
  const fn = async (url, opts) => { calls.push({ url, opts, body: JSON.parse(opts.body) }); return reply(calls.at(-1)); };
  fn.calls = calls;
  return fn;
}
const jsonRes = (o) => ({ ok: true, text: async () => JSON.stringify(o) });

test('isScriptUrl', () => {
  assert.equal(isScriptUrl(URL_OK), true);
  assert.equal(isScriptUrl(' ' + URL_OK + ' '), true);
  assert.equal(isScriptUrl('https://script.google.com/macros/s/x/dev'), false);
  assert.equal(isScriptUrl('https://exemplo.com/macros/s/x/exec'), false);
});

test('pedido: POST text/plain, código no corpo, nada na URL além do endereço', async () => {
  const f = fakeFetch(() => jsonRes({ ok: true, cabecalho: ['ID'], linhas: [], lidoEm: 'x' }));
  const api = createApi({ url: URL_OK, codigo: 'segredo', fetchFn: f });
  const r = await api.listar();
  assert.deepEqual(r.cabecalho, ['ID']);
  const c = f.calls[0];
  assert.equal(c.url, URL_OK);
  assert.equal(c.opts.method, 'POST');
  assert.equal(c.opts.redirect, 'follow');
  assert.match(c.opts.headers['Content-Type'], /^text\/plain/);
  assert.deepEqual(c.body, { codigo: 'segredo', acao: 'listar' });
});

test('salvar e criar mandam os campos', async () => {
  const f = fakeFetch(() => jsonRes({ ok: true, linha: { ID: '1' } }));
  const api = createApi({ url: URL_OK, codigo: 'c', fetchFn: f });
  assert.deepEqual((await api.salvar({ id: '1', titulo: 'T', campos: { BPM: { antes: '1', depois: '2' } } })).linha, { ID: '1' });
  assert.deepEqual(f.calls[0].body, { codigo: 'c', acao: 'salvar', id: '1', titulo: 'T', campos: { BPM: { antes: '1', depois: '2' } } });
  await api.criar({ campos: { 'TÍTULO DA MÚSICA': 'N' } });
  assert.deepEqual(f.calls[1].body, { codigo: 'c', acao: 'criar', campos: { 'TÍTULO DA MÚSICA': 'N' } });
});

test('erros viram mensagens do app', async () => {
  const mk = (reply) => createApi({ url: URL_OK, codigo: 'c', fetchFn: fakeFetch(reply) });
  await assert.rejects(mk(() => { throw new TypeError('Failed to fetch'); }).listar(), /SEM_INTERNET/);
  await assert.rejects(mk(() => ({ ok: true, text: async () => '<html>login</html>' })).listar(), /SEM_INTERNET/);
  await assert.rejects(mk(() => jsonRes({ ok: false, erro: 'Código inválido' })).listar(), /^Error: CODIGO$/);
  const e = await mk(() => jsonRes({ ok: false, erro: 'CONFLITO', atuais: { BPM: '9' } })).salvar({ id: '1', titulo: 'T', campos: {} }).catch((x) => x);
  assert.equal(e.message, 'CONFLITO');
  assert.deepEqual(e.atuais, { BPM: '9' });
  const g = await mk(() => jsonRes({ ok: false, erro: 'TEXTO_GRANDE', coluna: 'CIFRA' })).salvar({ id: '1', titulo: 'T', campos: {} }).catch((x) => x);
  assert.equal(g.message, 'TEXTO_GRANDE');
  assert.equal(g.coluna, 'CIFRA');
});
