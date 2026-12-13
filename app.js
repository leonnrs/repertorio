import { loadSongs, getSongPrefs, setSongPrefs, getSheetUrl, setSheetUrl } from './lib/store.js';
import { hasChords } from './lib/song.js';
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
async function refresh(useNetwork) {
  try {
    const r = await loadSongs({ url: useNetwork ? getSheetUrl(storage) : '', fetchFn: (...a) => fetch(...a), storage });
    Object.assign(state, r, { error: null });
  } catch (e) {
    if (!state.songs.length) state.error = e.message;
  }
  if (useNetwork) state.loading = false;
  route();
}

/* ---------- lista ---------- */
function renderList() {
  if (!getSheetUrl(storage) && !state.songs.length) { renderSetup(); return; }
  if (state.error === 'SEM_DADOS' && state.loading) {
    app.innerHTML = '<p class="msg">Baixando o repertório…</p>';
    return;
  }
  if (state.error === 'SEM_DADOS') {
    app.innerHTML = `<p class="msg">Não consegui baixar o repertório. Confira a internet e o link da planilha.</p><p class="msg"><button type="button" id="relink">Trocar link da planilha</button></p>`;
    document.getElementById('relink').onclick = renderSetup;
    return;
  }
  const themes = [...new Set(state.songs.map((s) => s.theme).filter(Boolean))].sort();
  app.innerHTML = `
    <header class="top">
      <h1>Repertório <button id="upd" type="button">Atualizar</button></h1>
      <input id="q" class="search" type="search" placeholder="Buscar música" value="${esc(state.query)}" autocomplete="off">
      <div class="chips" role="group" aria-label="Filtrar por tema">
        <button type="button" data-theme="" aria-pressed="${!state.theme}">Todas</button>
        ${themes.map((t) => `<button type="button" data-theme="${esc(t)}" aria-pressed="${state.theme === t}">${esc(t.charAt(0) + t.slice(1).toLowerCase())}</button>`).join('')}
      </div>
      <p class="updated" id="upd-info">${state.updatedAt ? `Atualizado em ${esc(fmtDate(state.updatedAt))}` : ''}</p>
    </header>
    <ul class="songs" id="list"></ul>
    <p class="msg"><button type="button" id="relink">Trocar link da planilha</button></p>`;
  document.getElementById('relink').onclick = renderSetup;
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

/* ---------- link da planilha (fica só neste aparelho) ---------- */
function renderSetup() {
  app.innerHTML = `
    <form class="setup" id="setup">
      <h1>Repertório</h1>
      <p>Cole o link CSV da planilha publicada. Ele fica salvo só neste aparelho.</p>
      <p class="hint">No Google Planilhas: Arquivo → Compartilhar → Publicar na web → aba REPERTÓRIO → CSV. O link começa com https://docs.google.com/spreadsheets/d/e/</p>
      <input id="url" class="search" type="url" inputmode="url" placeholder="https://docs.google.com/spreadsheets/d/e/…/pub?…output=csv" value="${esc(getSheetUrl(storage))}" autocomplete="off">
      <p class="err" id="err" role="alert"></p>
      <button type="submit">Salvar link</button>
    </form>`;
  document.getElementById('setup').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!setSheetUrl(document.getElementById('url').value, storage)) {
      document.getElementById('err').textContent = 'Esse não é o link CSV publicado. Ele precisa ter /d/e/ e terminar em output=csv.';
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

function renderSong(song) {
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
    const notes = [];
    if (askKey) {
      const sug = song.suggestedKey;
      notes.push(`<div class="note"><strong>Em que tom esta música está escrita?</strong> A planilha não diz.${sug ? ` Pelos acordes, parece ${esc(sug)}.` : ''}
        <div class="keys">${KEYS.map((k) => `<button type="button" data-setkey="${k}" aria-pressed="${k === sug}">${k}</button>`).join('')}</div></div>`);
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
    const shift = (n) => { p.semitones = ((p.semitones + n + 18) % 12) - 6; save(); draw(); };
    document.getElementById('down').onclick = () => shift(-1);
    document.getElementById('up').onclick = () => shift(1);
    document.getElementById('orig').onclick = () => { p.semitones = 0; save(); draw(); };
    app.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { p.mode = b.dataset.mode; save(); draw(); }; });
    app.querySelectorAll('[data-setkey]').forEach((b) => { b.onclick = () => { p.key = b.dataset.setkey; save(); draw(); }; });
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

/* ---------- rotas ---------- */
function route() {
  if (scroll) scroll.on = false;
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
