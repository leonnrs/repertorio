// Teste de gravação do app Repertório (spike, 13/12/2026).
// Cole este arquivo no Apps Script de uma CÓPIA da planilha (Extensões → Apps Script).
// Ele se recusa a configurar se o nome da planilha não tiver "Cópia" ou "TESTE".
//
// O que faz:
//   doGet           → só responde "ok" e a hora (testa GET + redirecionamento, sem dados).
//   doPost "ler"    → devolve o cabeçalho da aba REPERTÓRIO, nº de músicas e o valor da célula de teste.
//   doPost "gravar" → grava um texto na coluna TESTE_APP (criada se faltar), 1ª linha de música, e lê de volta.
// Nunca apaga nada. O código secreto vai no corpo do POST, nunca na URL.

const ABA = 'REPERTÓRIO';
const COLUNA_TESTE = 'TESTE_APP';
const CABECALHO_TITULO = /T[IÍ]TULO DA M[UÚ]SICA/i;

// Rode UMA vez pelo editor (botão Executar com "configurar" selecionado).
// O código secreto aparece no Registro de execução: copie para a página de teste.
function configurar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Abra o Apps Script pela planilha (Extensões → Apps Script).');
  if (!/c[óo]pia|teste/i.test(ss.getName())) {
    throw new Error('Por segurança este teste só roda numa CÓPIA da planilha (nome com "Cópia" ou "TESTE"). Nome atual: ' + ss.getName());
  }
  if (!ss.getSheetByName(ABA)) throw new Error('Aba ' + ABA + ' não encontrada.');
  const props = PropertiesService.getScriptProperties();
  props.setProperty('PLANILHA_ID', ss.getId());
  let codigo = props.getProperty('CODIGO');
  if (!codigo) {
    codigo = Utilities.getUuid().replace(/-/g, '');
    props.setProperty('CODIGO', codigo);
  }
  Logger.log('Planilha de teste: ' + ss.getName());
  Logger.log('Código secreto (cole na página de teste): ' + codigo);
}

function doGet() {
  return json({ ok: true, acao: 'ping', hora: new Date().toISOString() });
}

function doPost(e) {
  const t0 = Date.now();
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
    let resposta;
    if (pedido.acao === 'ler') resposta = ler(aba);
    else if (pedido.acao === 'gravar') resposta = gravar(aba, pedido.valor);
    else resposta = { ok: false, erro: 'Ação desconhecida: ' + pedido.acao };
    resposta.msServidor = Date.now() - t0;
    return json(resposta);
  } catch (err) {
    return json({ ok: false, erro: String(err && err.message || err), msServidor: Date.now() - t0 });
  }
}

// Linha do cabeçalho = primeira das 5 primeiras linhas que tem "TÍTULO DA MÚSICA".
function acharCabecalho(aba) {
  const ultimaCol = aba.getLastColumn();
  const topo = aba.getRange(1, 1, Math.min(5, aba.getLastRow()), ultimaCol).getDisplayValues();
  for (let i = 0; i < topo.length; i++) {
    if (topo[i].some(function (c) { return CABECALHO_TITULO.test(c); })) {
      return { linha: i + 1, nomes: topo[i].map(function (c) { return String(c).trim(); }) };
    }
  }
  throw new Error('Cabeçalho com "TÍTULO DA MÚSICA" não encontrado nas 5 primeiras linhas.');
}

function ler(aba) {
  const cab = acharCabecalho(aba);
  const colTeste = cab.nomes.indexOf(COLUNA_TESTE) + 1;
  return {
    ok: true,
    acao: 'ler',
    cabecalho: cab.nomes.filter(String),
    musicas: Math.max(0, aba.getLastRow() - cab.linha),
    valorTeste: colTeste ? aba.getRange(cab.linha + 1, colTeste).getDisplayValue() : null
  };
}

function gravar(aba, valor) {
  let texto = String(valor == null ? '' : valor).slice(0, 200);
  if (/^[=+\-@]/.test(texto)) texto = "'" + texto; // nunca vira fórmula
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cab = acharCabecalho(aba);
    let col = cab.nomes.indexOf(COLUNA_TESTE) + 1;
    if (!col) {
      col = aba.getLastColumn() + 1;
      aba.getRange(cab.linha, col).setValue(COLUNA_TESTE);
    }
    const celula = aba.getRange(cab.linha + 1, col);
    celula.setValue(texto);
    SpreadsheetApp.flush();
    return { ok: true, acao: 'gravar', celula: celula.getA1Notation(), lidoDeVolta: celula.getDisplayValue() };
  } finally {
    lock.releaseLock();
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
