import { loadSongs, getSongPrefs, setSongPrefs, getSheetUrl, setSheetUrl, getScriptConn, setScriptConn, getHeader, upsertRow, movePrefs } from './lib/store.js';
import { renderForm, errorText } from './ui/form.js';
import { themeOptions, keyCell } from './lib/edit.js';
import { transposeCell } from './lib/cells.js';
import { createApi, isScriptUrl } from './lib/api.js';
import { hasChords, rowToSong, parseKeyCell } from './lib/song.js';
import { transposeChord, transposeKey, degreeOf, harmonicField, semitonesBetween } from './lib/chords.js';
import { layoutLines } from './lib/render.js';

const app = document.getElementById('app');
const storage = (() => { try { return window.localStorage; } catch { return null; } })() ?? { getItem: () => null, setItem() {} };
const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const state = { songs: [], updatedAt: null, source: null, query: '', theme: '', error: null, loading: true };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();
const fmtDate = (s) => { if (!s) return ''; const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };

// Tons de uma música na tela: base = tom em que os acordes estão escritos (TOM ORIGINAL ou o escolhido
// no aparelho); start = tom de tocar salvo (TOM MASCULINO, senão o original); cur = tom mostrado agora.
function keysFor(song, p) {
  const base = p.key || song.writtenKey || song.suggestedKey;
  const start = song.playKey ?? base;
  const cur = start ? transposeKey(start, p.semitones) : null;
  const shift = base && start ? semitonesBetween(base, start) + p.semitones : p.semitones;
  return { base, start, cur, shift };
}

/* ---------- dados ---------- */
const fetchFn = (...a) => fetch(...a);
const scriptApi = (conn = getScriptConn(storage)) => (conn.url && conn.codigo ? createApi({ ...conn, fetchFn }) : null);
const hasConnection = () => !!(getScriptConn(storage).url || getSheetUrl(storage));
// sem rede pedida: com script, lê só as linhas salvas no aparelho
const savedOnly = { listar: async () => { throw new Error('SEM_REDE'); } };

async function refresh(useNetwork, api) {
  try {
    const conn = scriptApi();
    const r = await loadSongs({ api: api ?? (conn ? (useNetwork ? conn : savedOnly) : null), url: useNetwork ? getSheetUrl(storage) : '', fetchFn, storage });
    Object.assign(state, r, { error: null });
  } catch (e) {
    if (!state.songs.length) state.error = e.message;
  }
  if (useNetwork) state.loading = false;
  if (!editing()) route(); // não apaga o formulário aberto
}

/* ---------- lista ---------- */
function renderList() {
  if (!hasConnection() && !state.songs.length) { renderSetup(); return; }
  if (state.error === 'SEM_DADOS' && state.loading) {
    app.innerHTML = '<p class="msg">Baixando o repertório…</p>';
    return;
  }
  if (state.error === 'SEM_DADOS') {
    app.innerHTML = `<p class="msg">Não consegui baixar o repertório. Confira a internet e a conexão com a planilha.</p><p class="msg"><button type="button" id="relink">Trocar conexão</button></p>`;
    document.getElementById('relink').onclick = renderSetup;
    return;
  }
  const themes = [...new Set(state.songs.map((s) => s.theme).filter(Boolean))].sort();
  app.innerHTML = `
    <header class="top">
      <h1>Repertório <button id="upd" type="button">Atualizar</button>${scriptApi() ? ' <button id="new" type="button">+ Nova música</button>' : ''}</h1>
      <input id="q" class="search" type="search" placeholder="Buscar música" value="${esc(state.query)}" autocomplete="off">
      <div class="chips" role="group" aria-label="Filtrar por tema">
        <button type="button" data-theme="" aria-pressed="${!state.theme}">Todas</button>
        ${themes.map((t) => `<button type="button" data-theme="${esc(t)}" aria-pressed="${state.theme === t}">${esc(t.charAt(0) + t.slice(1).toLowerCase())}</button>`).join('')}
      </div>
      <p class="updated" id="upd-info">${state.updatedAt ? `Atualizado em ${esc(fmtDate(state.updatedAt))}` : ''}</p>
    </header>
    <ul class="songs" id="list"></ul>
    <p class="msg"><button type="button" id="relink">Trocar conexão</button></p>`;
  document.getElementById('relink').onclick = renderSetup;
  document.getElementById('new')?.addEventListener('click', () => { location.hash = '#nova'; });
  const list = document.getElementById('list');
  const draw = () => {
    const q = norm(state.query.trim());
    const items = state.songs
      .filter((s) => (!state.theme || s.theme === state.theme) && (!q || norm(s.title).includes(q)))
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
    list.innerHTML = items.length
      ? items.map((s) => {
          const { cur } = keysFor(s, getSongPrefs(s.id, storage));
          const k = cur ?? (hasChords(s) ? '?' : '');
          return `<li><a href="#m-${encodeURIComponent(s.id)}"><span class="t">${esc(s.title)}</span><span class="k">${esc(k)}</span><span class="s">${esc(s.theme ? s.theme.toLowerCase() : 'sem tema')}${hasChords(s) ? '' : ' · só letra'}</span></a></li>`;
        }).join('')
      : `<li class="msg">Nenhuma música encontrada${q ? ` para “${esc(state.query)}”` : ''}.</li>`;
  };
  draw();
  document.getElementById('q').addEventListener('input', (e) => { state.query = e.target.value; draw(); });
  app.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => {
    state.theme = b.dataset.theme;
    app.querySelectorAll('[data-theme]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  }));
  document.getElementById('upd').addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = 'Atualizando…';
    await refresh(true);
    const info = document.getElementById('upd-info');
    if (info && state.source !== 'rede') info.textContent = 'Sem conexão com a planilha. Mostrando a última versão salva.';
  });
}

/* ---------- conexão com a planilha (fica só neste aparelho) ---------- */
function renderSetup() {
  const conn = getScriptConn(storage);
  app.innerHTML = `
    <div class="setup" id="setup">
      <h1>Conectar à planilha</h1>
      <form id="scriptform">
        <p>Cole o endereço do script da planilha e o código secreto. Eles ficam salvos só neste aparelho.</p>
        <label class="lbl" for="surl">Endereço do script</label>
        <input id="surl" class="search" type="url" inputmode="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(conn.url)}" autocomplete="off">
        <label class="lbl" for="scode">Código</label>
        <input id="scode" class="search" type="password" value="${esc(conn.codigo)}" autocomplete="off">
        <p class="err" id="err" role="alert"></p>
        <button type="submit" id="connect">Conectar</button>
      </form>
      <details>
        <summary>Só ler, pelo link CSV publicado</summary>
        <form id="csvform">
          <p class="hint">No Google Planilhas: Arquivo → Compartilhar → Publicar na web → aba REPERTÓRIO → CSV. O link começa com https://docs.google.com/spreadsheets/d/e/</p>
          <input id="url" class="search" type="url" inputmode="url" placeholder="https://docs.google.com/spreadsheets/d/e/…/pub?…output=csv" value="${esc(getSheetUrl(storage))}" autocomplete="off">
          <button type="submit">Salvar link</button>
        </form>
      </details>
    </div>`;
  const err = document.getElementById('err');
  document.getElementById('scriptform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = document.getElementById('surl').value.trim();
    const codigo = document.getElementById('scode').value.trim();
    if (!isScriptUrl(url)) { err.textContent = 'Esse não é o endereço do script. Ele começa com https://script.google.com/macros/s/ e termina em /exec.'; return; }
    if (!codigo) { err.textContent = 'Falta o código.'; return; }
    const btn = document.getElementById('connect');
    btn.disabled = true; btn.textContent = 'Conectando…'; err.textContent = '';
    let first;
    try {
      first = await createApi({ url, codigo, fetchFn }).listar();
    } catch (x) {
      err.textContent = x.message === 'CODIGO' ? 'Código inválido.' : x.message === 'SEM_INTERNET' ? 'Sem internet, ou o endereço não responde.' : `A planilha respondeu: ${x.message}`;
      btn.disabled = false; btn.textContent = 'Conectar';
      return;
    }
    setScriptConn({ url, codigo }, storage);
    state.loading = true; state.error = null;
    await refresh(true, { listar: async () => first });
  });
  document.getElementById('csvform').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!setSheetUrl(document.getElementById('url').value, storage)) {
      err.textContent = 'Esse não é o link CSV publicado. Ele precisa ter /d/e/ e terminar em output=csv.';
      return;
    }
    state.loading = true; state.error = null;
    app.innerHTML = '<p class="msg">Baixando o repertório…</p>';
    await refresh(true);
  });
}

/* ---------- música ---------- */
let scroll = null;
let wakeLock = null;

async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen');
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* não suportado ou recusado */ }
}

function renderSong(song, status = '') {
  const p = getSongPrefs(song.id, storage);
  const save = () => setSongPrefs(song.id, p, storage);
  const withChords = hasChords(song);

  const draw = () => {
    const { base, cur, shift: by } = keysFor(song, p);
    const spellKey = cur || 'C';
    const chordOf = (t) => transposeChord(t, by, spellKey);
    const degOf = (t) => (base ? degreeOf(t, base) : '?');
    const mode = base ? p.mode : 'acordes';
    const fns = mode === 'graus' ? [degOf] : mode === 'ambos' ? [chordOf, degOf] : [chordOf];

    const askKey = withChords && !p.key && !song.writtenKey;
    const mismatch = withChords && !p.key && song.keyMismatch;
    const always = withChords && scriptApi() && cur && cur !== song.playKey;
    const notes = [];
    if (askKey) {
      const sug = song.suggestedKey;
      notes.push(`<div class="note"><strong>Em que tom esta música está escrita?</strong> A planilha não diz.${sug ? ` Pelos acordes, parece ${esc(sug)}.` : ''}
        <div class="keys">${KEYS.map((k) => `<button type="button" data-setkey="${k}" aria-pressed="${k === sug}">${k}</button>`).join('')}</div></div>`);
    } else if (mismatch && scriptApi() && song.originalKey) {
      notes.push(`<div class="note">Os acordes parecem estar em ${esc(song.keyMismatch)}, mas o tom original é ${esc(song.originalKey)}. Transpor os acordes para ${esc(song.originalKey)}?
        <div class="keys"><button type="button" id="fixchords">Transpor para ${esc(song.originalKey)}</button><button type="button" data-setkey="${esc(song.keyMismatch)}">Usar ${esc(song.keyMismatch)} só neste aparelho</button></div></div>`);
    } else if (mismatch) {
      notes.push(`<div class="note">O tom original é ${esc(song.writtenKey)}, mas os acordes parecem estar em ${esc(song.keyMismatch)}.
        <div class="keys"><button type="button" data-setkey="${esc(song.keyMismatch)}">Usar ${esc(song.keyMismatch)}</button></div></div>`);
    }

    const body = song.blocks.map((b) => {
      if (b.type === 'blank') return '<div class="gap"></div>';
      if (b.type === 'lyric') return `<p class="ly">${esc(b.text)}</p>`;
      if (b.type === 'chords') {
        const lines = layoutLines(b.tokens, fns);
        return `<pre>${lines.map((l, i) => `<span class="${fns[i] === degOf ? 'dg' : 'ch'}">${esc(l)}</span>`).join('\n')}</pre>`;
      }
      const toks = b.tokens.map((t) => {
        if (!t.chord) return `<span class="txt">${esc(t.text)}</span>`;
        if (mode === 'ambos') return `<span class="both"><span class="ch">${esc(chordOf(t.text))}</span><span class="dg">${esc(degOf(t.text))}</span></span>`;
        return `<span class="${mode === 'graus' ? 'dg' : 'ch'}">${esc(fns[0](t.text))}</span>`;
      }).join(' ');
      return `<div class="sec"><strong>${esc(b.name)}</strong>${toks}</div>`;
    }).join('');

    const orig = song.originalKey ? `Original: ${song.originalKey}${cur && cur !== song.originalKey ? ` · tocando em ${cur}` : ''}` : '';
    const meta = [orig, song.capo ? `Capo na ${song.capo}ª casa` : '', song.bpm ? `${song.bpm} BPM` : '', song.ritmo].filter(Boolean);
    app.innerHTML = `
      <header class="bar">
        <div class="row">
          <button type="button" id="back" aria-label="Voltar para a lista">‹</button>
          <h1>${esc(song.title)}</h1>
          ${scriptApi() ? '<button type="button" id="edit">Editar</button>' : ''}
        </div>
        <div class="row" style="margin-top:8px">
          <div class="key" role="group" aria-label="Tom">
            <button type="button" id="down" aria-label="Descer meio tom" ${withChords ? '' : 'disabled'}>−½</button>
            <output id="cur" aria-live="polite">${esc(cur ?? (withChords ? '?' : '—'))}</output>
            <button type="button" id="up" aria-label="Subir meio tom" ${withChords ? '' : 'disabled'}>+½</button>
            <button type="button" id="orig" ${withChords && p.semitones ? '' : 'disabled'}>Original</button>
          </div>
          <div class="modes" role="group" aria-label="Modo de leitura">
            ${['acordes', 'graus', 'ambos'].map((m) => `<button type="button" data-mode="${m}" aria-pressed="${mode === m}" ${withChords && base ? '' : 'disabled'}>${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}
          </div>
        </div>
        ${meta.length ? `<p class="meta">${esc(meta.join(' · '))}</p>` : ''}
        ${always ? `<p class="keys"><button type="button" id="always">Tocar sempre em ${esc(cur)}</button></p>` : ''}
        <p class="fstatus" id="sstatus" role="status">${esc(status)}</p>
        ${cur ? `<div class="field" aria-label="Campo harmônico de ${esc(cur)}">${harmonicField(cur).map((f) => `<div><b>${esc(f.chord)}</b><small>${esc(f.degree)}</small></div>`).join('')}</div>` : ''}
      </header>
      ${notes.join('')}
      <article class="sheet" id="sheet">${body || '<p class="msg">Esta música ainda não tem letra na planilha.</p>'}</article>
      <div class="scroller" role="group" aria-label="Rolagem automática">
        <button type="button" id="slower" aria-label="Mais devagar">−</button>
        <output id="speed" aria-label="Velocidade">${p.speed}</output>
        <button type="button" id="faster" aria-label="Mais rápido">+</button>
        <button type="button" id="play" class="play" aria-pressed="${!!scroll?.on}">${scroll?.on ? 'Pausar' : 'Rolar'}</button>
      </div>`;

    document.getElementById('back').onclick = () => { location.hash = ''; };
    document.getElementById('edit')?.addEventListener('click', () => { location.hash = `#editar-${encodeURIComponent(song.id)}`; });
    const shift = (n) => { p.semitones = ((p.semitones + n + 18) % 12) - 6; save(); draw(); };
    document.getElementById('down').onclick = () => shift(-1);
    document.getElementById('up').onclick = () => shift(1);
    document.getElementById('orig').onclick = () => { p.semitones = 0; save(); draw(); };
    app.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { p.mode = b.dataset.mode; save(); draw(); }; });
    app.querySelectorAll('[data-setkey]').forEach((b) => { b.onclick = () => { p.key = b.dataset.setkey; save(); draw(); }; });
    const setStatus = (t) => { status = t; document.getElementById('sstatus').textContent = t; };
    document.getElementById('fixchords')?.addEventListener('click', () => {
      const campos = {};
      for (const col of ['LETRA', 'CIFRA']) {
        const v = song.row[col] ?? '';
        if (!v.trim()) continue;
        const d = transposeCell(v, song.keyMismatch, song.originalKey, { cifra: col === 'CIFRA' });
        if (d !== v) campos[col] = { antes: v, depois: d };
      }
      quickSave(song, campos, setStatus);
    });
    document.getElementById('always')?.addEventListener('click', () => {
      const old = song.row['TOM MASCULINO'] ?? '';
      quickSave(song, { 'TOM MASCULINO': { antes: old, depois: keyCell(cur, parseKeyCell(old).capo) } }, setStatus, (u) => {
        setSongPrefs(u.id, { ...getSongPrefs(u.id, storage), semitones: 0 }, storage);
      });
    });
    bindScroller(p, save);
  };
  draw();
  keepAwake(true);
}

/* ---------- rolagem automática ---------- */
export const PX_PER_SPEED = 8;
function bindScroller(p, save) {
  const play = document.getElementById('play');
  const out = document.getElementById('speed');
  const setSpeed = (v) => { p.speed = Math.min(10, Math.max(1, v)); out.textContent = p.speed; save(); };
  document.getElementById('slower').onclick = () => setSpeed(p.speed - 1);
  document.getElementById('faster').onclick = () => setSpeed(p.speed + 1);
  const stop = () => { if (scroll) scroll.on = false; play.textContent = 'Rolar'; play.setAttribute('aria-pressed', 'false'); };
  const start = () => {
    scroll = { on: true, last: null, acc: window.scrollY };
    play.textContent = 'Pausar'; play.setAttribute('aria-pressed', 'true');
    const step = (t) => {
      if (!scroll?.on) return;
      if (scroll.last != null) {
        scroll.acc += ((t - scroll.last) / 1000) * p.speed * PX_PER_SPEED;
        window.scrollTo(0, scroll.acc);
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1) return stop();
      }
      scroll.last = t;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  play.onclick = () => (scroll?.on ? stop() : start());
  document.getElementById('sheet').onclick = stop;
}

/* ---------- edição ---------- */
const songHash = (s) => `#m-${encodeURIComponent(s.id)}`;

// Linha gravada pelo script: atualiza a cópia no aparelho e a música na memória, sem "Atualizar".
function storeSaved(linha, oldId) {
  upsertRow(linha, storage);
  const updated = rowToSong(linha, state.songs.length);
  if (!updated) return null;
  if (oldId && oldId !== updated.id) movePrefs(oldId, updated.id, storage);
  const k = state.songs.findIndex((s) => s.id === (oldId ?? updated.id));
  if (k >= 0) { updated.index = state.songs[k].index; state.songs[k] = updated; } else state.songs.push(updated);
  return updated;
}

function applySaved(linha, oldId) {
  const updated = storeSaved(linha, oldId);
  if (updated) history.replaceState(null, '', `#editar-${encodeURIComponent(updated.id)}`);
  return updated;
}

// Gravação de um toque na tela da música (corrigir acordes, tocar sempre em…).
async function quickSave(song, campos, setStatus, onOk) {
  if (!Object.keys(campos).length) { setStatus('Nada para mudar.'); return; }
  setStatus('Salvando…');
  app.querySelectorAll('#fixchords, #always').forEach((b) => { b.disabled = true; });
  try {
    const r = await scriptApi().salvar({ id: song.row.ID ?? '', titulo: song.row['TÍTULO DA MÚSICA'] ?? '', campos });
    const updated = storeSaved(r.linha, song.id);
    onOk?.(updated);
    if (updated.id !== song.id) history.replaceState(null, '', songHash(updated));
    renderSong(updated, 'Salvo');
  } catch (e) {
    setStatus(e.message === 'CONFLITO'
      ? 'A planilha mudou desde a última leitura — nada foi gravado. Toque em Atualizar na lista e tente de novo.'
      : errorText(e));
    app.querySelectorAll('#fixchords, #always').forEach((b) => { b.disabled = false; });
  }
}

function renderEdit(song) {
  keepAwake(false);
  renderForm(app, {
    song,
    header: getHeader(storage),
    themes: themeOptions(state.songs),
    api: scriptApi(),
    storage,
    onSaved: applySaved,
    onExit: (s) => { location.hash = s ? songHash(s) : ''; },
  });
}

/* ---------- rotas ---------- */
const editing = () => /^#(editar-|nova$)/.test(location.hash) && !!document.getElementById('form');

function route() {
  if (scroll) scroll.on = false;
  const e = /^#editar-(.+)$/.exec(location.hash);
  if ((e || location.hash === '#nova') && scriptApi()) {
    const s = e && state.songs.find((x) => x.id === decodeURIComponent(e[1]));
    if (e && !s) { renderList(); return; }
    renderEdit(s ?? null); window.scrollTo(0, 0); return;
  }
  const m = /^#m-(.+)$/.exec(location.hash);
  const song = m && state.songs.find((s) => s.id === decodeURIComponent(m[1]));
  if (song) { renderSong(song); window.scrollTo(0, 0); return; }
  keepAwake(false);
  renderList();
}

window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && /^#m-/.test(location.hash)) keepAwake(true); });

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  // versão nova instalada: recarrega uma vez para já usar os arquivos novos
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) location.reload(); });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
await refresh(false);
refresh(true);
