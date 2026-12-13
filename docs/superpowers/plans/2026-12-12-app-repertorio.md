# App Repertório Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PWA instalável e offline que lê a aba REPERTÓRIO (CSV publicado) e mostra cada música com transposição, modos Acordes/Graus/Ambos, campo harmônico e rolagem automática.

**Architecture:** Página estática sem build. Lógica pura em módulos ES (`lib/`) testados com `node:test`; `app.js` só cuida de tela e eventos. Service worker guarda o app; o CSV fica em `localStorage` após o primeiro download.

**Tech Stack:** HTML/CSS/JS puro (ES modules), Node 22 `node:test` para testes, Screen Wake Lock API, Service Worker.

**Spec:** `docs/superpowers/specs/2026-12-12-app-repertorio-design.md`

## Global Constraints

- Sem dependências externas em tempo de execução (nada de CDN): precisa abrir offline.
- Toda a interface em português do Brasil.
- Fonte monoespaçada em CIFRA e em linhas de acordes.
- Nunca escrever na planilha; só leitura do CSV.
- Colunas usadas (pelo cabeçalho, não pela posição): `ID`, `TÍTULO DA MÚSICA`, `TOM ORIGINAL`, `TOM MASCULINO`, `BPM`, `RITMO`, `LINK YOUTUBE`, `LETRA`, `TEMA SUGERIDO`, `CIFRA` (pode não existir ainda).
- Tons com bemol: F, Bb, Eb, Ab, Db, Gb, Dm, Gm, Cm, Fm, Bbm, Ebm. Demais usam sustenido.

## Review Focus

1. Células do CSV com quebra de linha, vírgula e aspas (as letras têm tudo isso) — devem virar uma célula só.
2. Linha de letra que começa com palavra igual a acorde ("E é a tua promessa") não pode ser tratada como linha de acordes nem transposta.
3. Acordes variados: `F#m`, `Bb`, `C#`, `D/F#`, `G7M`, `Asus4`, `E7(9)`, e trechos entre parênteses "(F#m E C#m G#m)" nas linhas de parte.
4. Abrir o app sem internet na primeira vez depois de instalado (sem CSV salvo) mostra mensagem clara, não tela em branco.
5. Música sem título (linhas vazias no fim da planilha) é ignorada; música sem tom e sem acordes abre com botões de tom desativados.

---

### Task 1: Teste de hospedagem (spike)

**Files:**
- Create: `spike/index.html`, `spike/sw.js`, `spike/manifest.webmanifest`

- [ ] **Step 1:** Página mínima que registra `sw.js`, exibe "SW: registrado/erro" e "Wake Lock: suportado/não".
- [ ] **Step 2:** Publicar como artefato; ler `guide` topic pages antes. Pedir ao Leon que abra no Chrome do celular e diga: aparece "Instalar app"? Abre sem internet depois?
- [ ] **Step 3:** Registrar resultado no design. Se falhar, a hospedagem vira GitHub Pages (Task 9 muda de destino; resto não).

### Task 2: Acordes e graus

**Files:**
- Create: `lib/chords.js`
- Test: `tests/chords.test.js`

**Interfaces:**
- Produces:
  - `parseChord(s: string) -> {root: string, suffix: string, bass: string|null} | null`
  - `isChordToken(s: string) -> boolean`
  - `transposeChord(s: string, semitones: number, key: string) -> string` (grafia pelo tom destino)
  - `transposeKey(key: string, semitones: number) -> string`
  - `degreeOf(chord: string, key: string) -> string` (ex.: `'6m'`, `'b7'`)
  - `harmonicField(key: string) -> Array<{degree: string, chord: string}>`

- [ ] **Step 1: Testes**

```js
test('transpõe com grafia do tom', () => {
  assert.equal(transposeChord('A#', 0, 'F'), 'Bb');
  assert.equal(transposeChord('D/F#', 2, 'E'), 'E/G#');
  assert.equal(transposeChord('F#m', 1, 'G'), 'Gm');
  assert.equal(transposeChord('G7M', -2, 'F'), 'F7M');
});
test('isChordToken', () => {
  for (const c of ['C','F#m','Bb','D/F#','Asus4','E7(9)','C#m7']) assert.ok(isChordToken(c), c);
  for (const w of ['Vem','Estrofe','é','-','1','2m']) assert.ok(!isChordToken(w), w);
});
test('graus em tom maior', () => {
  assert.equal(degreeOf('Bm', 'D'), '6m');
  assert.equal(degreeOf('C', 'D'), 'b7');
  assert.equal(degreeOf('F#m', 'D'), '3m');
});
test('campo harmônico de D', () => {
  assert.deepEqual(harmonicField('D').map(x => x.chord), ['D','Em','F#m','G','A','Bm','C#°']);
  assert.deepEqual(harmonicField('D').map(x => x.degree), ['1','2m','3m','4','5','6m','7°']);
});
test('campo de tom menor é o menor natural', () => {
  assert.deepEqual(harmonicField('Am').map(x => x.chord), ['Am','B°','C','Dm','Em','F','G']);
});
```

- [ ] **Step 2:** `node --test tests/` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar. Notas como índices 0–11; grafia pela lista de tons com bemol das Global Constraints. Grau = intervalo da raiz ao tom (0→1, 2→2, 4→3, 5→4, 7→5, 9→6, 11→7; demais com `b`), mais `m` se sufixo menor, `°` se diminuto. Tom menor: graus do menor natural (`1m 2° b3 4m 5m b6 b7`).
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** Commit `acordes, graus e campo harmônico`.

### Task 3: CSV

**Files:**
- Create: `lib/csv.js`
- Test: `tests/csv.test.js`

**Interfaces:**
- Produces: `parseCSV(text: string) -> Array<Record<string,string>>` (chaves = cabeçalho, com `trim`)

- [ ] **Step 1: Testes** — célula com `"linha 1\nlinha 2, com vírgula e ""aspas"""` vira uma célula; linhas com menos colunas completam com `''`; `\r\n` aceito.
- [ ] **Step 2:** FAIL. **Step 3:** Parser de estado (dentro/fora de aspas). **Step 4:** PASS. **Step 5:** Commit `leitura do CSV`.

### Task 4: Música a partir da linha

**Files:**
- Create: `lib/song.js`
- Test: `tests/song.test.js`

**Interfaces:**
- Consumes: `isChordToken`, `parseChord` (Task 2)
- Produces:
  - `parseKeyCell(s: string) -> {key: string|null, capo: number|null}` (`'E (Capo 1ª casa)'` → `{key:'E', capo:1}`)
  - `rowToSong(row) -> Song | null` (null se título vazio). `Song = {id, title, theme, bpm, ritmo, youtube, originalKey, startKey, keyGuessed: boolean, capo, blocks: Block[]}`
  - `Block = {type:'chords', tokens: Token[]} | {type:'lyric', text} | {type:'section', name, tokens: Token[]} | {type:'blank'}`; `Token = {text, col, chord: boolean}`
  - `hasChords(song) -> boolean`

- [ ] **Step 1: Testes**

```js
test('CIFRA tem prioridade sobre LETRA', ...) // blocks vêm da CIFRA quando preenchida
test('linha de acordes só se todos os tokens forem acordes', () => {
  // 'D           Em' → chords com col 0 e 12; 'E é a tua promessa' → lyric
});
test('linha de parte da LETRA', () => {
  // 'Refrão - A E D F#m E D - 1 5 4 6 5 4' → section 'Refrão', tokens de acorde A..D marcados chord:true,
  // graus finais descartados (o app recalcula); '(F#m E C#m G#m)' mantém parênteses como texto e acordes como chord
});
test('tabela de graus colada é removida', () => {
  // bloco iniciado por 'Tom - 1    2m' até a linha em branco não gera blocks
});
test('tom inicial', () => {
  // TOM MASCULINO 'E (Capo 1ª casa)' → startKey 'E', capo 1; vazio → TOM ORIGINAL;
  // ambos vazios e há acordes → primeiro acorde, keyGuessed true; sem acordes → startKey null
});
test('título vazio → null', ...)
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementar; `col` = posição do caractere na linha original (mantém alinhamento). **Step 4:** PASS. **Step 5:** Commit `modelo da música`.

### Task 5: Dados e preferências no aparelho

**Files:**
- Create: `lib/store.js`, `config.js`
- Test: `tests/store.test.js` (com `localStorage` falso)

**Interfaces:**
- Produces:
  - `config.js`: `export const SHEET_CSV_URL = ''` (Leon fornece)
  - `loadSongs({fetchFn, storage}) -> Promise<{songs: Song[], source: 'rede'|'salvo', updatedAt: string|null}>` — tenta rede, salva texto; se falhar usa salvo; se não houver salvo, rejeita com `Error('SEM_DADOS')`
  - `getSongPrefs(id, storage) -> {semitones: number, speed: number, mode: 'acordes'|'graus'|'ambos'}` (padrão `{0, 3, 'acordes'}`)
  - `setSongPrefs(id, prefs, storage)`
- Toda leitura/escrita em `storage` dentro de `try/catch`.

- [ ] Steps TDD como nas tasks anteriores: rede ok; rede falha com salvo; rede falha sem salvo → `SEM_DADOS`; prefs padrão e salvas. Commit `dados offline e preferências`.

### Task 6: Lista de músicas

**Files:**
- Create: `index.html`, `styles.css`, `app.js`

**Interfaces:**
- Consumes: `loadSongs`, `rowToSong` via `loadSongs`
- Produces: rotas por hash `#/` (lista) e `#/m/<id ou índice>` (música)

- [ ] **Step 1:** Lista ordenada por título; campo de busca sem acento e sem caixa; chips de TEMA SUGERIDO (valores distintos, um tema por música). Botão "Atualizar" com data da última atualização. Mensagem para `SEM_DADOS`: "Abra uma vez com internet para baixar o repertório."
- [ ] **Step 2:** Verificar com Playwright num servidor local: busca "promessa" acha "A TUA PROMESSA"; chip "NOSSA SENHORA" filtra só as do tema. Screenshot em largura 390px.
- [ ] **Step 3:** Commit `lista com busca e filtro`.

### Task 7: Tela da música

**Files:**
- Modify: `app.js`, `styles.css`

**Interfaces:**
- Consumes: `transposeChord`, `transposeKey`, `degreeOf`, `harmonicField` (Task 2); `getSongPrefs/setSongPrefs` (Task 5)

- [ ] **Step 1:** Cabeçalho: título, tom atual (com "deduzido" quando `keyGuessed`), capo, BPM. Botões `−½`, `+½`, `Original`, desativados se `!hasChords`. Alternador Acordes/Graus/Ambos. Faixa fixa do campo harmônico do tom atual.
- [ ] **Step 2:** Renderização: linhas `chords` recompostas preservando `col` (se o acorde transposto ficar mais longo, empurra o próximo com pelo menos 1 espaço); modo Graus troca o texto por `degreeOf`; Ambos mostra acorde com grau pequeno embaixo. Linhas `section` em destaque.
- [ ] **Step 3:** Wake Lock ao abrir a música, liberar ao sair; reativar em `visibilitychange`. Falha silenciosa se não suportado.
- [ ] **Step 4:** Verificar com Playwright: em A TUA PROMESSA (D), `+½` duas vezes mostra tom E e a primeira parte "E F#m C#m A"; modo Graus mostra "1 2m 6m 4"; recarregar a página mantém o tom E. Em COMO EXPEDITO os botões estão desativados.
- [ ] **Step 5:** Commit `tela da música`.

### Task 8: Rolagem automática

**Files:**
- Modify: `app.js`, `styles.css`

- [ ] **Step 1:** Botão play/pausa flutuante e controle de velocidade 1–10 (pixels por segundo = `speed * 8`), via `requestAnimationFrame`. Tocar na letra pausa. Velocidade salva por música.
- [ ] **Step 2:** Verificar com Playwright avançando o relógio: velocidade 5 por 2 s rola ~80 px; pausa mantém posição.
- [ ] **Step 3:** Commit `rolagem automática`.

### Task 9: Instalável e offline

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`
- Modify: `index.html`

- [ ] **Step 1:** Manifest (`name: "Repertório"`, `display: standalone`, `start_url: "./"`, cores do app). SW faz cache de todos os arquivos do app na instalação e responde cache-primeiro; nova versão por constante `VERSION`.
- [ ] **Step 2:** Verificar com Playwright: carregar, ficar offline (`context.setOffline(true)`), recarregar → lista aparece a partir do salvo.
- [ ] **Step 3:** Publicar no destino definido na Task 1. Leon instala no celular e confere: ícone, abre sem internet, tom, graus, rolagem, tela acesa.
- [ ] **Step 4:** Commit `pwa instalável e offline`.
