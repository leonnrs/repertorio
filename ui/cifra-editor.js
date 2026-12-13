// Editor de cifra com pincel (abas Letra | Acordes). Guarda o texto no formato da coluna CIFRA via onChange.
import { fromCifra, fromLetra, toCifra, lyricsText, setLyrics, paint, appendChord, removeChord, sequenceFor, chordsIn } from '../lib/cifra.js';
import { harmonicField } from '../lib/chords.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const KINDS = [['', 'maior'], ['m', 'm'], ['7', '7'], ['m7', 'm7'], ['7M', '7M'], ['sus4', 'sus4'], ['dim', 'dim']];
const lyricOf = (syl) => syl.map((s) => s.text + (s.space ? ' ' : '')).join('').trimEnd();

/**
 * @param {HTMLElement} el
 * @param {{cifra: string, letra: string, key: string|null, keyGuessed: boolean, onChange: (text: string) => void}} o
 */
export function openCifraEditor(el, o) {
  let doc = (o.cifra ?? '').trim() ? fromCifra(o.cifra) : fromLetra(o.letra ?? '');
  let tab = 'acordes';
  let brush = null;          // acorde escolhido na paleta; '' = borracha
  let seqMode = true;        // pincel segue a sequência da parte
  const seqPos = new Map();  // índice da linha de seção -> próximo da sequência
  let cur = doc.lines.findIndex((l) => l.type === 'section' && l.seq.length);
  let other = { open: false, root: 'C', kind: '', bass: '' };
  const field = o.key ? harmonicField(o.key) : [];

  const sectionOf = (line) => { for (let i = line; i >= 0; i--) if (doc.lines[i].type === 'section') return i; return -1; };
  const seqInfo = () => {
    if (cur < 0) return null;
    const seq = sequenceFor(doc, cur);
    if (!seq.length) return null;
    const sec = sectionOf(cur);
    return { seq, sec, pos: (seqPos.get(sec) ?? 0) % seq.length };
  };
  const emit = () => o.onChange(toCifra(doc));
  const otherChord = () => other.root + other.kind + (other.bass ? `/${other.bass}` : '');
  const chip = (chord, small) => `<button type="button" class="chip ${!seqMode && brush === chord ? 'act' : ''}" data-chord="${esc(chord)}">${esc(chord)}${small ? `<small>${esc(small)}</small>` : ''}</button>`;
  // depois de pôr um acorde, o "Outro…" fecha (o acorde montado já virou botão)
  const placed = () => { other.open = false; emit(); draw(); };

  // acorde para o próximo toque; avança a sequência quando ela está valendo
  function takeChord() {
    const si = seqInfo();
    if (seqMode && si) { seqPos.set(si.sec, si.pos + 1); return si.seq[si.pos]; }
    return brush;
  }

  function lineHtml(l, i) {
    if (l.type === 'section') return `<div class="ce-sec">${esc(l.name)}</div>`;
    if (l.type === 'blank') return '<div class="gap"></div>';
    if (l.type === 'chords') {
      return `<div class="chline" data-l="${i}">${l.chords.map((c, k) => `<button type="button" class="chc" data-l="${i}" data-i="${k}">${esc(c)}</button>`).join('')}<button type="button" class="plus" data-l="${i}" aria-label="Pôr acorde no fim">+</button></div>`;
    }
    const words = [];
    l.syl.forEach((s, j) => {
      if (!words.length || l.syl[j - 1].space) words.push([]);
      words.at(-1).push(`<button type="button" class="sy" data-l="${i}" data-s="${j}"><span class="c">${esc(s.chord ?? '')}</span><span class="t">${esc(s.text)}</span></button>`);
    });
    return `<div class="ln" data-l="${i}" data-text="${esc(lyricOf(l.syl))}">${words.map((w) => `<span class="w">${w.join('')}</span>`).join(' ')}</div>`;
  }

  function paletteHtml() {
    const si = seqInfo();
    const legend = o.key ? `Acordes no tom ${o.keyGuessed ? 'deduzido' : 'original'}: ${o.key}` : 'Sem tom definido: use “Outro…”';
    const seq = si
      ? (seqMode ? `Sequência: ${si.seq.map(esc).join(' ')} ▸ próximo: <b>${esc(si.seq[si.pos])}</b>`
        : `Sequência: ${si.seq.map(esc).join(' ')} <button type="button" class="seqon">seguir a sequência</button>`)
      : '';
    const inField = new Set(field.map((f) => f.chord));
    const used = chordsIn(doc).filter((c) => !inField.has(c));
    return `<div class="ce-pal">
      <p class="ce-key">${esc(legend)}</p>
      <p class="ce-seq">${seq}</p>
      <div class="chips">
        ${field.map((f) => chip(f.chord, f.degree)).join('')}
        ${used.map((c) => chip(c, '')).join('')}
        <button type="button" class="chip tool ${other.open ? 'act' : ''}" data-other>Outro…</button>
        <button type="button" class="chip tool ${!seqMode && brush === '' ? 'act' : ''}" data-eraser>Borracha</button>
      </div>
      ${other.open ? `<div class="ce-other">
        <div class="roots">${ROOTS.map((r) => `<button type="button" data-root="${r}" class="${other.root === r ? 'act' : ''}">${r}</button>`).join('')}</div>
        <div class="kinds">${KINDS.map(([v, t]) => `<button type="button" data-kind="${v}" class="${other.kind === v ? 'act' : ''}">${t}</button>`).join('')}</div>
        <label>Baixo <select aria-label="Baixo"><option value="">—</option>${ROOTS.map((r) => `<option ${other.bass === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      </div>` : ''}
      ${!seqMode && brush ? `<p class="hint">Pincel: <b>${esc(brush)}</b></p>` : ''}
    </div>`;
  }

  function draw() {
    el.innerHTML = `<div class="ce">
      <div class="ce-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="${tab === 'letra'}" data-tab="letra">Letra</button>
        <button type="button" role="tab" aria-selected="${tab === 'acordes'}" data-tab="acordes">Acordes</button>
      </div>
      ${tab === 'letra'
        ? `<p class="hint">Partes entre colchetes, como [Refrão]. Os acordes ficam presos às sílabas.</p><textarea class="ce-text" rows="16">${esc(lyricsText(doc))}</textarea>`
        : `<div class="ce-sheet">${doc.lines.map(lineHtml).join('') || '<p class="hint">Escreva a letra na aba Letra.</p>'}</div>${paletteHtml()}`}
    </div>`;
    wire();
  }

  function wire() {
    el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.tab === tab) return;
      if (tab === 'letra') {
        const text = el.querySelector('.ce-text').value;
        if (text !== lyricsText(doc)) { doc = setLyrics(doc, text); emit(); }
      }
      tab = b.dataset.tab;
      draw();
    }));
    el.querySelectorAll('.sy').forEach((b) => b.addEventListener('click', () => {
      const l = Number(b.dataset.l);
      cur = l;
      const chord = takeChord();
      if (chord == null) return;
      doc = paint(doc, l, Number(b.dataset.s), chord === '' ? null : chord);
      placed();
    }));
    el.querySelectorAll('.plus').forEach((b) => b.addEventListener('click', () => {
      const l = Number(b.dataset.l);
      cur = l;
      const chord = takeChord();
      if (!chord) return;
      doc = appendChord(doc, l, chord);
      placed();
    }));
    el.querySelectorAll('.chc').forEach((b) => b.addEventListener('click', () => {
      cur = Number(b.dataset.l);
      if (!seqMode && brush === '') { doc = removeChord(doc, cur, Number(b.dataset.i)); emit(); }
      draw();
    }));
    el.querySelectorAll('[data-chord]').forEach((b) => b.addEventListener('click', () => { brush = b.dataset.chord; seqMode = false; other.open = false; draw(); }));
    el.querySelector('[data-eraser]')?.addEventListener('click', () => { brush = ''; seqMode = false; other.open = false; draw(); });
    el.querySelector('[data-other]')?.addEventListener('click', () => { other.open = !other.open; draw(); });
    el.querySelector('.seqon')?.addEventListener('click', () => { seqMode = true; draw(); });
    // montar no "Outro…" já escolhe o acorde: nota, tipo e baixo ajustam o pincel na hora
    const pick = () => { brush = otherChord(); seqMode = false; draw(); };
    el.querySelectorAll('[data-root]').forEach((b) => b.addEventListener('click', () => { other.root = b.dataset.root; pick(); }));
    el.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => { other.kind = b.dataset.kind; pick(); }));
    el.querySelector('.ce-other select')?.addEventListener('change', (e) => { other.bass = e.target.value; pick(); });
  }

  draw();
}
