import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeSheet, loadScript } from './fake-sheets.js';

const HEADER = ['ID', 'TÍTULO DA MÚSICA', 'TOM ORIGINAL', 'BPM', 'COMPASSO', 'LETRA', 'CIFRA'];
const ROWS = [
  ['109f01a4', 'A TUA PROMESSA', 'D', '123', '6/8', 'Intro - Bm D G', ''],
  ['', 'COMO EXPEDITO', '', '', '', 'letra', ''],
  ['', 'REPETIDA', '', '', '', '', ''],
  ['', 'REPETIDA', '', '', '', '', ''],
];
const COD = 'c0d1g0';
function setup() {
  const sheet = fakeSheet(HEADER, ROWS);
  return { sheet, s: loadScript(sheet, { CODIGO: COD, PLANILHA_ID: 'PLANILHA1' }) };
}
const call = (s, body) => s.doPost({ codigo: COD, ...body });
const col = (name) => HEADER.indexOf(name);

test('ping por GET', () => {
  assert.deepEqual(setup().s.doGet(), { ok: true, acao: 'ping' });
});

test('código errado é recusado e nada é lido', () => {
  const { s } = setup();
  const r = s.doPost({ codigo: 'errado', acao: 'listar' });
  assert.deepEqual(r, { ok: false, erro: 'Código inválido' });
});

test('configurar gera código de 32 hex e guarda a planilha', () => {
  const sheet = fakeSheet(HEADER, ROWS);
  const s = loadScript(sheet);
  s.configurar();
  assert.match(s.props.CODIGO, /^[0-9a-f]{32}$/);
  assert.equal(s.props.PLANILHA_ID, 'PLANILHA1');
});

test('listar devolve cabeçalho e linhas como texto', () => {
  const r = call(setup().s, { acao: 'listar' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.cabecalho, HEADER);
  assert.equal(r.linhas.length, 4);
  assert.equal(r.linhas[0][col('COMPASSO')], '6/8');
  assert.ok(r.lidoEm);
});

test('salvar acha pelo ID e grava só os campos enviados', () => {
  const { s, sheet } = setup();
  const r = call(s, { acao: 'salvar', id: '109f01a4', titulo: 'A TUA PROMESSA', campos: { BPM: { antes: '123', depois: '130' } } });
  assert.equal(r.ok, true);
  assert.equal(r.linha.BPM, '130');
  assert.equal(r.linha['TÍTULO DA MÚSICA'], 'A TUA PROMESSA');
  assert.equal(sheet.data[1][col('LETRA')], 'Intro - Bm D G');
  assert.equal(sheet.writes, 1);
});

test('salvar sem ID acha pelo título e grava ID novo de 8 hex', () => {
  const { s, sheet } = setup();
  const r = call(s, { acao: 'salvar', id: '', titulo: 'COMO EXPEDITO', campos: { 'TOM ORIGINAL': { antes: '', depois: 'G' } } });
  assert.equal(r.ok, true);
  assert.match(r.linha.ID, /^[0-9a-f]{8}$/);
  assert.notEqual(r.linha.ID, '109f01a4');
  assert.equal(sheet.data[2][col('ID')], r.linha.ID);
  assert.equal(sheet.data[2][col('TOM ORIGINAL')], 'G');
});

test('título repetido sem ID: TITULO_DUPLICADO, nada gravado', () => {
  const { s, sheet } = setup();
  const r = call(s, { acao: 'salvar', id: '', titulo: 'REPETIDA', campos: { BPM: { antes: '', depois: '90' } } });
  assert.deepEqual(r, { ok: false, erro: 'TITULO_DUPLICADO' });
  assert.equal(sheet.writes, 0);
});

test('música que não existe: NAO_ENCONTRADA', () => {
  const r = call(setup().s, { acao: 'salvar', id: 'ffffffff', titulo: 'X', campos: { BPM: { antes: '', depois: '1' } } });
  assert.equal(r.erro, 'NAO_ENCONTRADA');
});

test('antes diferente do atual: CONFLITO com atuais, nada gravado', () => {
  const { s, sheet } = setup();
  const r = call(s, { acao: 'salvar', id: '109f01a4', titulo: 'A TUA PROMESSA', campos: {
    BPM: { antes: '123', depois: '130' }, 'TOM ORIGINAL': { antes: 'E', depois: 'A' } } });
  assert.deepEqual(r, { ok: false, erro: 'CONFLITO', atuais: { 'TOM ORIGINAL': 'D' } });
  assert.equal(sheet.writes, 0);
});

test('antes compara sem \\r e sem espaços nas pontas', () => {
  const sheet = fakeSheet(HEADER, [['1', 'T', '', '', '', 'a\nb ', '']]);
  const s = loadScript(sheet, { CODIGO: COD, PLANILHA_ID: 'P' });
  const r = call(s, { acao: 'salvar', id: '1', titulo: 'T', campos: { LETRA: { antes: ' a\r\nb', depois: 'c' } } });
  assert.equal(r.ok, true);
});

test('valores voltam como escritos', () => {
  const { s } = setup();
  const vals = ['6/8', '4:30', '=SOMA(1)', 'BALADA 6/8 ⬇️ ⬆️', 'linha1\nlinha2', 'aspas "x"', 'Ação'];
  for (const v of vals) {
    const antes = call(s, { acao: 'listar' }).linhas[0][col('COMPASSO')];
    const r = call(s, { acao: 'salvar', id: '109f01a4', titulo: 'A TUA PROMESSA', campos: { COMPASSO: { antes, depois: v } } });
    assert.equal(r.ok, true, v);
    assert.equal(call(s, { acao: 'listar' }).linhas[0][col('COMPASSO')], v);
  }
});

test('BPM só com dígitos vai como número; com texto vai como texto', () => {
  const { s } = setup();
  call(s, { acao: 'salvar', id: '109f01a4', titulo: 'A TUA PROMESSA', campos: { BPM: { antes: '123', depois: '90' } } });
  assert.equal(call(s, { acao: 'listar' }).linhas[0][col('BPM')], '90');
  call(s, { acao: 'salvar', id: '109f01a4', titulo: 'A TUA PROMESSA', campos: { BPM: { antes: '90', depois: '6/8' } } });
  assert.equal(call(s, { acao: 'listar' }).linhas[0][col('BPM')], '6/8');
});

test('coluna inexistente: COLUNA_INEXISTENTE e nada gravado', () => {
  const { s, sheet } = setup();
  const r = call(s, { acao: 'salvar', id: '109f01a4', titulo: 'A TUA PROMESSA', campos: { NOVA: { antes: '', depois: 'x' } } });
  assert.deepEqual(r, { ok: false, erro: 'COLUNA_INEXISTENTE', coluna: 'NOVA' });
  assert.equal(sheet.writes, 0);
});

test('texto acima de 50000 caracteres: TEXTO_GRANDE e nada gravado', () => {
  const { s, sheet } = setup();
  const r = call(s, { acao: 'salvar', id: '109f01a4', titulo: 'A TUA PROMESSA', campos: { CIFRA: { antes: '', depois: 'x'.repeat(50001) } } });
  assert.deepEqual(r, { ok: false, erro: 'TEXTO_GRANDE', coluna: 'CIFRA' });
  assert.equal(sheet.writes, 0);
});

test('criar exige título', () => {
  const { s, sheet } = setup();
  assert.deepEqual(call(s, { acao: 'criar', campos: { 'TÍTULO DA MÚSICA': '  ' } }), { ok: false, erro: 'TITULO_VAZIO' });
  assert.equal(sheet.writes, 0);
});

test('criar gera ID e acrescenta linha com os valores como escritos', () => {
  const { s, sheet } = setup();
  const r = call(s, { acao: 'criar', campos: { 'TÍTULO DA MÚSICA': 'NOVA', COMPASSO: '6/8', BPM: '100' } });
  assert.equal(r.ok, true);
  assert.match(r.linha.ID, /^[0-9a-f]{8}$/);
  assert.equal(sheet.data.length, 6);
  assert.equal(r.linha.COMPASSO, '6/8');
  assert.equal(r.linha['TÍTULO DA MÚSICA'], 'NOVA');
});
