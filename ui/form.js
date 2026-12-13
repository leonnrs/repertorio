// Formulário de edição por seções. Grava pela ponte do script (lib/api.js); rascunho no aparelho a cada alteração.
import { FIELDS, SECTIONS, KEYS24, keyCell, readKeyCell, changedFields, tooLong, LIMITE_CELULA } from '../lib/edit.js';
import { getDraft, setDraft, clearDraft } from '../lib/store.js';
import { openCifraEditor } from './cifra-editor.js';
import { transposeCell } from '../lib/cells.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDraft = (s) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ''); };
const KEEP = '__manter';

const ERRORS = {
  SEM_INTERNET: 'Sem internet — nada foi gravado. O rascunho fica guardado neste aparelho.',
  TITULO_DUPLICADO: 'Há mais de uma música com este título e sem ID na planilha. Corrija na planilha antes de salvar.',
  NAO_ENCONTRADA: 'Não achei esta música na planilha. Toque em Atualizar na lista e tente de novo.',
  CODIGO: 'Código inválido. Confira a conexão com a planilha.',
  TITULO_VAZIO: 'O título é obrigatório.',
};
export const errorText = (e) => (e.message === 'TEXTO_GRANDE' ? bigText(e.coluna) : e.message === 'COLUNA_INEXISTENTE'
  ? `A planilha não tem a coluna ${e.coluna}. Nada foi gravado.` : ERRORS[e.message] ?? `Nada foi gravado. A planilha respondeu: ${e.message}`);
const labelOf = (col) => FIELDS.find((f) => f.col === col)?.label ?? col;
const bigText = (col) => `O texto de ${labelOf(col)} passa do limite de uma célula (${LIMITE_CELULA.toLocaleString('pt-BR')} caracteres).`;

/**
 * @param {HTMLElement} app
 * @param {{song: object|null, header: string[], themes: string[], api: object, storage: Storage,
 *          onSaved: (linha: object, oldId: string|null) => object|null, onExit: (song: object|null) => void}} o
 */
export function renderForm(app, o) {
  const { header, themes, api, storage } = o;
  let song = o.song;
  let row = { ...(song?.row ?? {}) };
  const draftKey = () => (song ? song.id : 'novo');
  const fields = FIELDS.filter((f) => header.includes(f.col));
  const missingCifra = !header.includes('CIFRA');
  const open = new Set(['Música']);
  let status = '';
  let conflict = null; // { COL: valor atual na planilha }
  let saving = false;
  let fixed = false; // acordes já transpostos neste formulário

  const valuesFromRow = () => Object.fromEntries(fields.map((f) => [f.col, row[f.col] ?? '']));
  let values = valuesFromRow();
  let pendingDraft = getDraft(draftKey(), storage);

  function keyControl(f) {
    const cell = values[f.col] ?? '';
    const rk = readKeyCell(cell);
    const keep = rk.free;
    return `<div class="keyrow"><span class="kl">${esc(f.label)}</span>
      <select data-key="${esc(f.col)}" aria-label="Tom ${esc(f.label)}">
        ${keep ? `<option value="${KEEP}" selected>${esc(cell)} (manter como está)</option>` : ''}
        <option value="" ${!keep && !rk.key ? 'selected' : ''}>—</option>
        ${KEYS24.map((k) => `<option ${!keep && rk.key === k ? 'selected' : ''}>${k}</option>`).join('')}
      </select>
      <span class="kl">Capo</span>
      <select data-capo="${esc(f.col)}" aria-label="Capo ${esc(f.label)}" ${keep ? 'disabled' : ''}>
        <option value="">—</option>
        ${Array.from({ length: 11 }, (_, i) => `<option ${!keep && rk.capo === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}
      </select></div>`;
  }

  function fieldControl(f) {
    if (f.key) return keyControl(f);
    const v = esc(values[f.col] ?? '');
    const id = `f-${FIELDS.indexOf(f)}`;
    if (f.col === 'CIFRA') {
      return `<div class="cifra-host" id="cifra-host"></div>
        <textarea id="${id}" data-col="CIFRA" hidden>${v}</textarea>`;
    }
    if (f.long) return `<label class="lbl" for="${id}">${esc(f.label)}</label><textarea id="${id}" data-col="${esc(f.col)}" rows="12">${v}</textarea>`;
    const list = f.col === 'TEMA SUGERIDO' ? ' list="temas"' : '';
    const req = f.col === 'TÍTULO DA MÚSICA' ? ' required' : '';
    return `<label class="lbl" for="${id}">${esc(f.label)}${req ? ' *' : ''}</label><input id="${id}" data-col="${esc(f.col)}" value="${v}"${list}${req} autocomplete="off">`;
  }

  function fixHtml() {
    if (fixed || !song?.keyMismatch || !song.originalKey) return '';
    return `<div class="note">Os acordes parecem estar em ${esc(song.keyMismatch)}, mas o tom original é ${esc(song.originalKey)}. Transpor os acordes para ${esc(song.originalKey)}?
      <div class="keys"><button type="button" id="fix-in-form">Transpor para ${esc(song.originalKey)}</button></div></div>`;
  }

  function fixChords() {
    values = collect();
    for (const col of ['LETRA', 'CIFRA']) {
      if (!(col in values) || !String(values[col]).trim()) continue;
      values[col] = transposeCell(values[col], song.keyMismatch, song.originalKey, { cifra: col === 'CIFRA' });
    }
    fixed = true;
    if (dirty()) setDraft(draftKey(), values, storage);
    status = `Acordes transpostos para ${song.originalKey} — toque em Salvar.`;
    draw();
  }

  function conflictHtml() {
    if (!conflict) return '';
    return `<div class="conflict note"><strong>A planilha mudou enquanto você editava.</strong> Nada desta música foi gravado. Escolha, campo a campo:
      ${Object.entries(conflict).map(([col, now]) => `<div class="cf" data-cf="${esc(col)}"><b>${esc(labelOf(col))}</b>
        <div class="cfv"><small>Na planilha agora</small><pre>${esc(now) || '(vazio)'}</pre></div>
        <div class="cfv"><small>Sua versão</small><pre>${esc(values[col]) || '(vazio)'}</pre></div>
        <button type="button" data-mine="${esc(col)}">Ficar com a minha</button>
        <button type="button" data-theirs="${esc(col)}">Ficar com a da planilha</button></div>`).join('')}</div>`;
  }

  function draw() {
    const title = song ? song.title : 'Nova música';
    app.innerHTML = `
      <form id="form" class="form" novalidate>
        <header class="bar">
          <div class="row">
            <button type="button" id="fback" aria-label="Voltar">‹</button>
            <h1>${esc(title)}</h1>
            <button type="submit" id="save" class="save" ${saving ? 'disabled' : ''}>Salvar</button>
          </div>
          <p class="fstatus" id="fstatus" role="status">${esc(status)}</p>
        </header>
        ${pendingDraft ? `<div class="draft note">Você tem um rascunho de ${esc(fmtDraft(pendingDraft.savedAt))} — continuar ou descartar?
          <div class="keys"><button type="button" id="draft-keep">Continuar</button><button type="button" id="draft-drop">Descartar</button></div></div>` : ''}
        <div id="discard-host"></div>
        ${conflictHtml()}
        <datalist id="temas">${themes.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
        ${SECTIONS.map((sec) => {
          const fs = fields.filter((f) => f.section === sec);
          if (!fs.length && !(sec === 'Cifra' && missingCifra)) return '';
          const body = (sec === 'Tons' ? fixHtml() : '') + (sec === 'Cifra' && missingCifra ? '<p class="hint">A planilha ainda não tem a coluna CIFRA.</p>' : fs.map(fieldControl).join(''));
          return `<details class="sec-form" data-sec="${esc(sec)}" ${open.has(sec) ? 'open' : ''}><summary>${esc(sec)}</summary><div class="fields">${body}</div></details>`;
        }).join('')}
      </form>`;
    wire();
  }

  function collect() {
    const v = { ...values };
    app.querySelectorAll('[data-col]').forEach((el) => { v[el.dataset.col] = el.value; });
    app.querySelectorAll('[data-key]').forEach((el) => {
      const col = el.dataset.key;
      const capoEl = app.querySelector(`[data-capo="${CSS.escape(col)}"]`);
      capoEl.disabled = el.value === KEEP;
      if (el.value === KEEP) return; // célula livre antiga fica como está
      v[col] = keyCell(el.value || null, el.value && capoEl.value ? Number(capoEl.value) : null);
    });
    return v;
  }

  const dirty = () => Object.keys(changedFields(row, values)).length > 0;

  function onChange() {
    values = collect();
    if (dirty()) setDraft(draftKey(), values, storage); else clearDraft(draftKey(), storage);
  }

  function setStatus(s) { status = s; const el = document.getElementById('fstatus'); if (el) el.textContent = s; }

  async function save() {
    if (saving) return;
    values = collect();
    if (!(values['TÍTULO DA MÚSICA'] ?? '').trim()) { setStatus(ERRORS.TITULO_VAZIO); return; }
    const campos = song ? changedFields(row, values) : Object.fromEntries(Object.entries(values).filter(([, v]) => String(v).trim()));
    if (!Object.keys(campos).length) { setStatus('Nada mudou.'); return; }
    const big = tooLong(Object.fromEntries(Object.entries(campos).map(([c, x]) => [c, song ? x.depois : x])));
    if (big) { setStatus(bigText(big)); return; }
    saving = true; conflict = null; setStatus('Salvando…');
    document.getElementById('save').disabled = true;
    app.querySelector('.conflict')?.remove();
    try {
      const r = song ? await api.salvar({ id: row.ID ?? '', titulo: row['TÍTULO DA MÚSICA'] ?? '', campos }) : await api.criar({ campos });
      const oldKey = draftKey();
      clearDraft(oldKey, storage);
      const updated = o.onSaved(r.linha, song ? song.id : null);
      song = updated ?? song;
      row = { ...r.linha };
      values = valuesFromRow();
      saving = false; status = 'Salvo';
      draw();
    } catch (e) {
      saving = false;
      if (e.message === 'CONFLITO') {
        conflict = e.atuais ?? {};
        status = 'A planilha mudou — escolha as versões abaixo.';
        draw();
        return;
      }
      setStatus(errorText(e));
      document.getElementById('save').disabled = false;
    }
  }

  function resolve(col, keepMine) {
    const now = conflict[col];
    row[col] = now; // a próxima gravação compara com o que está na planilha agora
    if (!keepMine) values[col] = now;
    delete conflict[col];
    if (dirty()) setDraft(draftKey(), values, storage); else clearDraft(draftKey(), storage);
    if (Object.keys(conflict).length) { draw(); return; }
    conflict = null;
    draw();
    save();
  }

  function exit() {
    values = collect();
    if (!dirty()) { o.onExit(song); return; }
    const host = document.getElementById('discard-host');
    host.innerHTML = `<div class="discard note">Descartar alterações?
      <div class="keys"><button type="button" id="discard-yes">Descartar</button><button type="button" id="discard-no">Continuar editando</button></div></div>`;
    document.getElementById('discard-yes').onclick = () => { clearDraft(draftKey(), storage); o.onExit(song); };
    document.getElementById('discard-no').onclick = () => { host.innerHTML = ''; };
    host.scrollIntoView({ block: 'center' });
  }

  function wire() {
    const form = document.getElementById('form');
    form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
    form.addEventListener('input', onChange);
    form.addEventListener('change', onChange);
    app.querySelectorAll('details.sec-form').forEach((d) => d.addEventListener('toggle', () => { if (d.open) open.add(d.dataset.sec); else open.delete(d.dataset.sec); }));
    document.getElementById('fback').onclick = exit;
    document.getElementById('fix-in-form')?.addEventListener('click', fixChords);
    const keep = document.getElementById('draft-keep');
    if (keep) keep.onclick = () => { values = { ...values, ...pendingDraft.values }; pendingDraft = null; draw(); };
    const drop = document.getElementById('draft-drop');
    if (drop) drop.onclick = () => { clearDraft(draftKey(), storage); pendingDraft = null; values = valuesFromRow(); draw(); };
    app.querySelectorAll('[data-mine]').forEach((b) => { b.onclick = () => resolve(b.dataset.mine, true); });
    app.querySelectorAll('[data-theirs]').forEach((b) => { b.onclick = () => resolve(b.dataset.theirs, false); });
    const host = document.getElementById('cifra-host');
    if (host) {
      const orig = readKeyCell(values['TOM ORIGINAL']).key;
      const key = orig || song?.suggestedKey || null;
      openCifraEditor(host, { cifra: values.CIFRA, letra: values.LETRA, key, keyGuessed: !orig && !!key,
        onChange: (text) => { app.querySelector('[data-col="CIFRA"]').value = text; onChange(); } });
    }
  }

  draw();
}
