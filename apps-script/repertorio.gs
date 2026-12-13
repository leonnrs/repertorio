// Ponte entre o app Repertório e a planilha. Cole no Apps Script da planilha (Extensões → Apps Script).
// Instalação: rode `configurar` uma vez (o código secreto aparece no Registro de execução), depois
// Implantar → Nova implantação → App da Web, "Executar como: Eu", "Quem pode acessar: Qualquer pessoa".
//
// Só três ações, sempre por POST com o código no corpo (nunca na URL):
//   listar → cabeçalho e linhas da aba REPERTÓRIO, como texto exibido
//   salvar → grava campos de uma música, conferindo antes se a planilha não mudou (conflito)
//   criar  → acrescenta uma música nova, com ID novo
// Nunca apaga linhas, nunca cria colunas, só mexe na aba REPERTÓRIO.

const ABA = 'REPERTÓRIO';
const CABECALHO_TITULO = /T[IÍ]TULO DA M[UÚ]SICA/i;
const COL_ID = 'ID';
const COL_TITULO = 'TÍTULO DA MÚSICA';
const LIMITE_CELULA = 50000;

function configurar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Abra o Apps Script pela planilha (Extensões → Apps Script).');
  if (!ss.getSheetByName(ABA)) throw new Error('Aba ' + ABA + ' não encontrada.');
  const props = PropertiesService.getScriptProperties();
  props.setProperty('PLANILHA_ID', ss.getId());
  let codigo = props.getProperty('CODIGO');
  if (!codigo) {
    codigo = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('CODIGO', codigo);
  }
  Logger.log('Código secreto (cole no app): ' + codigo);
}

function doGet() {
  return json({ ok: true, acao: 'ping' });
}

function doPost(e) {
  let pedido;
  try {
    pedido = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json({ ok: false, erro: 'JSON inválido' });
  }
  const props = PropertiesService.getScriptProperties();
  const codigo = props.getProperty('CODIGO');
  if (!codigo || pedido.codigo !== codigo) return json({ ok: false, erro: 'Código inválido' });
  try {
    const aba = SpreadsheetApp.openById(props.getProperty('PLANILHA_ID')).getSheetByName(ABA);
    if (pedido.acao === 'listar') return json(listar(aba));
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      if (pedido.acao === 'salvar') return json(salvar(aba, pedido));
      if (pedido.acao === 'criar') return json(criar(aba, pedido));
    } finally {
      lock.releaseLock();
    }
    return json({ ok: false, erro: 'Ação desconhecida: ' + pedido.acao });
  } catch (err) {
    return json({ ok: false, erro: String((err && err.message) || err) });
  }
}

function acharCabecalho(aba) {
  const topo = aba.getRange(1, 1, Math.min(5, aba.getLastRow()), aba.getLastColumn()).getDisplayValues();
  for (let i = 0; i < topo.length; i++) {
    if (topo[i].some(function (c) { return CABECALHO_TITULO.test(c); })) {
      return { linha: i + 1, nomes: topo[i].map(function (c) { return String(c).trim(); }) };
    }
  }
  throw new Error('Cabeçalho com "TÍTULO DA MÚSICA" não encontrado nas 5 primeiras linhas.');
}

function linhasDeDados(aba, cab) {
  const n = aba.getLastRow() - cab.linha;
  return n > 0 ? aba.getRange(cab.linha + 1, 1, n, cab.nomes.length).getDisplayValues() : [];
}

function norm(v) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim();
}

function paraObjeto(cab, valores) {
  const o = {};
  cab.nomes.forEach(function (nome, i) { if (nome) o[nome] = valores[i] == null ? '' : valores[i]; });
  return o;
}

// Texto vai com ' na frente para o Planilhas não converter ("6/8" em data, "4:30" em hora, "=" em fórmula).
function paraGravar(coluna, valor) {
  const v = String(valor == null ? '' : valor);
  if (v === '') return '';
  if (coluna === 'BPM' && /^\d+$/.test(v)) return Number(v);
  return "'" + v;
}

function validar(cab, valores) {
  for (const coluna in valores) {
    if (cab.nomes.indexOf(coluna) < 0) return { ok: false, erro: 'COLUNA_INEXISTENTE', coluna: coluna };
    if (String(valores[coluna] == null ? '' : valores[coluna]).length > LIMITE_CELULA) return { ok: false, erro: 'TEXTO_GRANDE', coluna: coluna };
  }
  return null;
}

function novoId(linhas, iId) {
  const usados = {};
  linhas.forEach(function (l) { usados[norm(l[iId])] = true; });
  for (;;) {
    const id = Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    if (!usados[id]) return id;
  }
}

function listar(aba) {
  const cab = acharCabecalho(aba);
  return { ok: true, cabecalho: cab.nomes, linhas: linhasDeDados(aba, cab), lidoEm: new Date().toISOString() };
}

function salvar(aba, p) {
  const cab = acharCabecalho(aba);
  const campos = p.campos || {};
  const depois = {};
  for (const c in campos) depois[c] = campos[c].depois;
  const invalido = validar(cab, depois);
  if (invalido) return invalido;

  const linhas = linhasDeDados(aba, cab);
  const iId = cab.nomes.indexOf(COL_ID);
  const iTit = cab.nomes.indexOf(COL_TITULO);
  let idx = -1;
  if (norm(p.id)) {
    idx = linhas.findIndex(function (l) { return norm(l[iId]) === norm(p.id); });
  } else {
    const achadas = [];
    linhas.forEach(function (l, i) { if (!norm(l[iId]) && norm(l[iTit]) === norm(p.titulo)) achadas.push(i); });
    if (achadas.length > 1) return { ok: false, erro: 'TITULO_DUPLICADO' };
    idx = achadas.length ? achadas[0] : -1;
  }
  if (idx < 0) return { ok: false, erro: 'NAO_ENCONTRADA' };

  const atual = linhas[idx];
  const atuais = {};
  let conflito = false;
  for (const c in campos) {
    const agora = atual[cab.nomes.indexOf(c)];
    if (norm(agora) !== norm(campos[c].antes)) { atuais[c] = agora; conflito = true; }
  }
  if (conflito) return { ok: false, erro: 'CONFLITO', atuais: atuais };

  const r = cab.linha + 1 + idx;
  for (const c in campos) aba.getRange(r, cab.nomes.indexOf(c) + 1).setValue(paraGravar(c, campos[c].depois));
  if (iId >= 0 && !norm(atual[iId])) aba.getRange(r, iId + 1).setValue("'" + novoId(linhas, iId));
  SpreadsheetApp.flush();
  return { ok: true, linha: paraObjeto(cab, aba.getRange(r, 1, 1, cab.nomes.length).getDisplayValues()[0]) };
}

function criar(aba, p) {
  const cab = acharCabecalho(aba);
  const campos = p.campos || {};
  if (!norm(campos[COL_TITULO])) return { ok: false, erro: 'TITULO_VAZIO' };
  const invalido = validar(cab, campos);
  if (invalido) return invalido;
  const linhas = linhasDeDados(aba, cab);
  const iId = cab.nomes.indexOf(COL_ID);
  const valores = cab.nomes.map(function (nome) { return nome in campos ? paraGravar(nome, campos[nome]) : ''; });
  if (iId >= 0) valores[iId] = "'" + novoId(linhas, iId);
  aba.appendRow(valores);
  SpreadsheetApp.flush();
  const r = aba.getLastRow();
  return { ok: true, linha: paraObjeto(cab, aba.getRange(r, 1, 1, cab.nomes.length).getDisplayValues()[0]) };
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
