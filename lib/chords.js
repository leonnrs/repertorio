// Acordes, transposição, graus e campo harmônico. Sem dependências.

const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);
const MAJOR_KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_KEY_NAMES = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
const INTERVAL_NAME = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];

const FIELD = {
  major: { steps: [0, 2, 4, 5, 7, 9, 11], qual: ['', 'm', 'm', '', '', 'm', '°'] },
  minor: { steps: [0, 2, 3, 5, 7, 8, 10], qual: ['m', '°', '', 'm', 'm', '', ''] },
};

const EXT = '(?:7M|M7|maj7|sus[24]?|add\\d{1,2}|11|13|[245679]|[b#](?:5|9|11|13))*';
const PAREN = '(?:\\((?:[#b]?\\d{1,2}|7M|M)(?:[,/][#b]?\\d{1,2})*\\))?';
const CHORD_RE = new RegExp(`^([A-G][#b]?)((?:m(?!aj)|°|º|dim|aug|\\+)?${EXT}${PAREN})(?:/([A-G][#b]?))?$`);

const pitch = (name) => (NOTES[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0) + 12) % 12;
const mod12 = (n) => ((n % 12) + 12) % 12;

export function parseChord(s) {
  const m = CHORD_RE.exec(s);
  return m ? { root: m[1], suffix: m[2], bass: m[3] ?? null } : null;
}

export function isChordToken(s) {
  return CHORD_RE.test(s);
}

function quality(suffix) {
  if (/^(°|º|dim)/.test(suffix)) return 'dim';
  if (/^m(?!aj)/.test(suffix)) return 'minor';
  return 'major';
}

function keyInfo(key) {
  const c = parseChord(key);
  if (!c) throw new Error(`Tom inválido: ${key}`);
  return { root: pitch(c.root), minor: quality(c.suffix) === 'minor' };
}

function spell(p, key) {
  return (FLAT_KEYS.has(key) ? FLAT : SHARP)[mod12(p)];
}

export function transposeKey(key, semitones) {
  const { root, minor } = keyInfo(key);
  return (minor ? MINOR_KEY_NAMES : MAJOR_KEY_NAMES)[mod12(root + semitones)];
}

// Menor caminho de um tom ao outro, em semitons (−5..6).
export function semitonesBetween(from, to) {
  const d = mod12(keyInfo(to).root - keyInfo(from).root);
  return d > 6 ? d - 12 : d;
}

export function transposeChord(s, semitones, key) {
  const c = parseChord(s);
  if (!c) return s;
  const out = spell(pitch(c.root) + semitones, key) + c.suffix;
  return c.bass ? `${out}/${spell(pitch(c.bass) + semitones, key)}` : out;
}

export function degreeOf(chord, key) {
  const c = parseChord(chord);
  if (!c) return chord;
  const q = quality(c.suffix);
  return INTERVAL_NAME[mod12(pitch(c.root) - keyInfo(key).root)] + (q === 'minor' ? 'm' : q === 'dim' ? '°' : '');
}

export function harmonicField(key) {
  const { root, minor } = keyInfo(key);
  const f = minor ? FIELD.minor : FIELD.major;
  return f.steps.map((step, i) => {
    const q = f.qual[i];
    return { degree: INTERVAL_NAME[step] + q, chord: spell(root + step, key) + q };
  });
}

function fitCount(parsed, field, k) {
  const { steps, qual } = field;
  return parsed.filter(({ p, q }) => {
    const i = steps.indexOf(mod12(p - k));
    return i >= 0 && (qual[i] === 'm' ? 'minor' : qual[i] === '°' ? 'dim' : 'major') === q;
  }).length;
}

const parseAll = (chords) => chords.map(parseChord).filter(Boolean).map((c) => ({ p: pitch(c.root), q: quality(c.suffix) }));

export function keyFit(chords, key) {
  const parsed = parseAll(chords);
  if (!parsed.length) return 0;
  const { root, minor } = keyInfo(key);
  return fitCount(parsed, minor ? FIELD.minor : FIELD.major, root) / parsed.length;
}

export function bestKey(chords) {
  const parsed = parseAll(chords);
  if (!parsed.length) return null;
  let best = null;
  for (let k = 0; k < 12; k++) {
    const fit = fitCount(parsed, FIELD.major, k);
    const tonic = parsed.filter(({ p, q }) => p === k && q === 'major').length;
    if (!best || fit > best.fit || (fit === best.fit && tonic > best.tonic)) best = { k, fit, tonic };
  }
  return MAJOR_KEY_NAMES[best.k];
}
