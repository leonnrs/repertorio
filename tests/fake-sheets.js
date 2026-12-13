// Planilha falsa para rodar apps-script/repertorio.gs no Node (node:vm).
// Imita o Planilhas: valor gravado sem o prefixo ' que pareça data, hora, fração ou fórmula é "convertido".
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const converts = (v) => typeof v === 'string' && (/^\d+\/\d+$/.test(v) || /^\d+:\d+$/.test(v) || v.startsWith('='));
const store = (v) => {
  if (typeof v === 'number') return String(v);
  const s = String(v ?? '');
  if (s.startsWith("'")) return s.slice(1);
  return converts(s) ? `CONVERTIDO(${s})` : s;
};

export function fakeSheet(header, rows) {
  const data = [[...header], ...rows.map((r) => [...r])];
  const width = () => Math.max(...data.map((r) => r.length));
  const cell = (r, c) => data[r - 1]?.[c - 1] ?? '';
  const sheet = {
    data,
    writes: 0,
    getLastRow: () => data.length,
    getLastColumn: width,
    getRange(r, c, nr = 1, nc = 1) {
      return {
        getDisplayValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => cell(r + i, c + j))),
        getDisplayValue: () => cell(r, c),
        setValue(v) {
          sheet.writes++;
          while (data.length < r) data.push([]);
          const row = data[r - 1];
          while (row.length < c) row.push('');
          row[c - 1] = store(v);
        },
        getA1Notation: () => `${String.fromCharCode(64 + c)}${r}`,
      };
    },
    appendRow(values) { sheet.writes++; data.push(values.map(store)); },
  };
  return sheet;
}

export function loadScript(sheet, props = {}) {
  const p = { ...props };
  let uuid = 0;
  const book = { getSheetByName: (n) => (n === 'REPERTÓRIO' ? sheet : null), getId: () => 'PLANILHA1' };
  const ctx = vm.createContext({
    SpreadsheetApp: { openById: () => book, getActiveSpreadsheet: () => book, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => p[k] ?? null, setProperty: (k, v) => { p[k] = String(v); } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { createTextOutput: (s) => ({ setMimeType() { return this; }, getContent: () => s }), MimeType: { JSON: 'json' } },
    Utilities: { getUuid: () => { uuid++; return `${uuid.toString(16).padStart(8, 'a')}-0000-4000-8000-000000000000`; } },
    Logger: { log() {} },
  });
  vm.runInContext(readFileSync(new URL('../apps-script/repertorio.gs', import.meta.url), 'utf8'), ctx);
  return {
    props: p,
    configurar: () => ctx.configurar(),
    doPost: (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).getContent()),
    doGet: () => JSON.parse(ctx.doGet().getContent()),
  };
}
