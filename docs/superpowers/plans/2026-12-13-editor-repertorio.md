# Editor do Repertório Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O app passa a ler e gravar a planilha por um Apps Script e ganha cadastro/edição de músicas por seções, editor de cifra com pincel, correção de acordes no tom errado e "tocar sempre neste tom" gravado em TOM MASCULINO.

**Architecture:** Página estática sem build, como hoje. Lógica pura nova em `lib/` (testada com `node:test`); telas novas em `ui/` (ES modules), `app.js` só roteia. O Apps Script (`apps-script/repertorio.gs`) é uma ponte fina com três ações (`listar`, `salvar`, `criar`), testado em Node com `node:vm` e uma planilha falsa.

**Tech Stack:** HTML/CSS/JS puro (ES modules), Node 22+ `node:test`, Google Apps Script (V8), Playwright (Python) para tela.

**Spec:** `docs/superpowers/specs/2026-12-13-editor-repertorio-design.md` (ler inteira antes de começar; as seções "O que o Leon vai ver" e "O script" fixam textos e regras).

## Global Constraints

- Sem dependências em tempo de execução (nada de CDN); o app abre offline.
- Interface toda em português do Brasil.
- Colunas sempre pelo cabeçalho, nunca pela posição. Nomes exatos: `ID`, `TÍTULO DA MÚSICA`, `TOM ORIGINAL`, `TOM MASCULINO`, `TOM FEMININO`, `BPM`, `COMPASSO`, `GÊNERO`, `RITMO`, `AUTOR`, `VERSÃO`, `DURAÇÃO`, `LINK YOUTUBE`, `LINK CIFRACLUB`, `TEMA`, `LETRA`, `TEMA SUGERIDO`, `CIFRA`.
- Endereço do script e código só no aparelho (`localStorage`), nunca no código, nunca na URL; o código vai no corpo do POST.
- **Nunca alterar a planilha real sem permissão do Leon.** Todo teste com script de verdade usa a cópia "Cópia de REPERTÓRIO CRISTO ALEGRIA MUSIC GYN (TESTE APP)" (id `11Qst23zQgUDaYe0RnO0tLObHgj-NYc-Ib6eLoPvNU3o`).
- O script nunca apaga linha, nunca cria coluna, só age na aba `REPERTÓRIO`.
- Valores gravados sem conversão do Planilhas: texto com prefixo `'`; só `BPM` só com dígitos vai como número.
- A cada publicação: subir `VERSION` em `sw.js` e listar arquivos novos em `FILES`.
- Fixture `tests/fixtures/repertorio.csv` não vai para o git (letras).

## Review Focus

1. Linha de letra que começa com palavra igual a acorde ("E é a tua promessa") dentro da CIFRA continua letra ao abrir no editor e ao salvar — teste na Task 3.
2. Valores com acento, emoji, aspas, quebra de linha, "6/8", "4:30" e "=" voltam do script exatamente como foram escritos — teste na Task 5.
3. App fechado ou recarregado no meio da edição não perde o texto: o rascunho é salvo a cada alteração, não só quando o salvar falha — teste na Task 8.
4. Duas músicas com o mesmo título e sem ID: salvar recusa com mensagem clara em vez de gravar na linha errada — testes nas Tasks 5 e 8.
5. Cifra ou letra acima do limite de célula do Planilhas (50.000 caracteres): recusada antes de gravar, com mensagem, sem perder o rascunho — testes nas Tasks 5 e 8.

---

### Task 0: Ambiente neste computador (Windows)

Este computador não tinha Node nem Python de verdade; o `e2e.py` foi escrito para Linux.

**Files:**
- Modify: `tests/e2e.py`

- [ ] **Step 1:** Instalar Node LTS (≥ 22) e Python 3.12 com `winget` (`OpenJS.NodeJS.LTS`, `Python.Python.3.12`); `python -m pip install playwright` e `python -m playwright install chromium`.
- [ ] **Step 2:** `npm test` → 51 testes passam (o glob `tests/*.test.js` é expandido pelo próprio Node 22).
- [ ] **Step 3:** Fixture: exportar a aba REPERTÓRIO da planilha **real** como CSV (só leitura) para `tests/fixtures/repertorio.csv` — pelo conector do Google Drive (`download_file_content`, exportando `text/csv` da aba) ou pedindo ao Leon "Arquivo → Fazer download → CSV". Nunca commitar.
- [ ] **Step 4:** Em `tests/e2e.py`: usar o Chromium do Playwright (só passar `executable_path` se a variável `CHROME` existir) e pasta de screenshots padrão `tempfile.gettempdir()/shots`. Rodar `python -I tests/e2e.py . tests/fixtures/repertorio.csv` → `FALHAS: 0`.
- [ ] **Step 5:** Commit `testes de tela rodam no Windows`.

### Task 1: Tom original × tom de tocar

**Files:**
- Modify: `lib/chords.js`, `lib/song.js`, `app.js`
- Test: `tests/chords.test.js`, `tests/song.test.js`, `tests/e2e.py`

**Interfaces:**
- Produces:
  - `semitonesBetween(from: string, to: string) -> number` em `lib/chords.js` (resultado em −5..6)
  - `Song` ganha `originalKey: string|null`, `playKey: string|null`, `row: Record<string,string>` (a linha original, para edição). `writtenKey` passa a ser sempre o `TOM ORIGINAL`. `capo` vem da célula de onde saiu `playKey`.

- [ ] **Step 1: Testes**

```js
test('semitonesBetween', () => {
  assert.equal(semitonesBetween('G', 'A'), 2);
  assert.equal(semitonesBetween('A', 'G'), -2);
  assert.equal(semitonesBetween('C', 'F#'), 6);
  assert.equal(semitonesBetween('Am', 'Bm'), 2);
});
// song.test.js — substituem os testes 'tom escrito: …' atuais
test('acordes contam como escritos no TOM ORIGINAL; música abre no TOM MASCULINO', () => {
  const s = rowToSong(row({ 'TOM ORIGINAL': 'F', 'TOM MASCULINO': 'G', LETRA: 'Estrofe - F Gm Am Bb C Dm' }), 0);
  assert.equal(s.writtenKey, 'F'); assert.equal(s.originalKey, 'F'); assert.equal(s.playKey, 'G'); assert.equal(s.keyMismatch, null);
});
test('masculino com capo e acordes no tom do masculino: aviso de tom que não bate', () => {
  const s = rowToSong(row({ 'TOM ORIGINAL': 'F', 'TOM MASCULINO': 'E (Capo 1ª casa)', LETRA: 'Intro - C#m B E B A' }), 0);
  assert.equal(s.writtenKey, 'F'); assert.equal(s.playKey, 'E'); assert.equal(s.capo, 1); assert.equal(s.keyMismatch, 'E');
});
test('sem TOM ORIGINAL: writtenKey nulo, sugestão pelos acordes, playKey do masculino', () => {
  const s = rowToSong(row({ 'TOM MASCULINO': 'D', LETRA: 'Intro - Bm D G\nRefrão - Em A D F#m' }), 0);
  assert.equal(s.writtenKey, null); assert.equal(s.suggestedKey, 'D'); assert.equal(s.playKey, 'D');
});
test('song.row guarda a linha', () => {
  assert.equal(rowToSong(row({ ID: 'ab12cd34' }), 0).row.ID, 'ab12cd34');
});
```
Manter os testes atuais de `keyMismatch`, sem tom e sem acordes.

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. `playKey = masculino.key ?? original.key ?? null`. `keyMismatch` compara os acordes com `originalKey` (mesma regra de hoje: `keyFit < 0.6` e `bestKey ≠ majorOf(original)`).
- [ ] **Step 4:** Tela da música (`renderSong`): `base = p.key || song.writtenKey || song.suggestedKey`; `start = song.playKey ?? base`; tom na tela `cur = transposeKey(start, p.semitones)`; acordes transpostos por `semitonesBetween(base, start) + p.semitones`; faixa do campo harmônico = `harmonicField(cur)`. Linha nova abaixo do título quando há tom original: `Original: A · tocando em C` (só `Original: A` quando iguais). Lista: o tom mostrado é `cur` com o mesmo cálculo.
- [ ] **Step 5:** `npm test` → PASS. e2e: acrescentar (montando uma linha de teste no `rep.csv` do contexto, ou numa música da fixture com TOM MASCULINO diferente do original) que a música abre no masculino, que a faixa `.field b` é o campo do masculino, que após `+½` a faixa é a do novo tom e que aparece `Original: X · tocando em Y`. `python -I tests/e2e.py …` → `FALHAS: 0` (os testes antigos de A TUA PROMESSA, LÁZARO e PODE MORAR AQUI continuam passando).
- [ ] **Step 6: Relatório para o Leon.** Script descartável (fora do repo, no scratchpad) que lê a fixture com a regra antiga (`git show HEAD~:lib/song.js`) e a nova e lista as músicas cujo tom de abertura ou aviso de tom mudou. Mostrar a lista ao Leon e esperar o ok antes de seguir para a Task 2.
- [ ] **Step 7:** Commit `tom original e tom de tocar`.

### Task 2: Sílabas

**Files:**
- Create: `lib/syllables.js`
- Test: `tests/syllables.test.js`

**Interfaces:**
- Produces: `syllables(word: string) -> string[]` (concatenação = `word`; palavra sem vogal = um elemento só)

- [ ] **Step 1: Testes**

```js
const cases = { 'Quando': ['Quan','do'], 'manhã': ['ma','nhã'], 'chegar': ['che','gar'], 'sustenta': ['sus','ten','ta'],
  'promessa': ['pro','mes','sa'], 'amor': ['a','mor'], 'teu': ['teu'], 'reviver,': ['re','vi','ver,'], '(2x)': ['(2x)'],
  'filho': ['fi','lho'], 'Glória': ['Gló','ria'], 'Cristo': ['Cris','to'] };
for (const [w, s] of Object.entries(cases)) test(`sílabas: ${w}`, () => assert.deepEqual(syllables(w), s));
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementar: vogais `aeiouáéíóúâêôãõàüy` (maiúsculas também); sequência de vogais é um núcleo só (inclui `u` depois de `q`/`g`); entre dois núcleos, 1 consoante vai para a sílaba seguinte; 2+ consoantes: os pares `ch lh nh qu gu` e consoante+`l`/`r` (`pr br tr dr cr gr fr vr pl bl cl gl fl`) vão juntos para a seguinte, senão só a última consoante vai; pontuação fica grudada na sílaba vizinha. **Step 4:** PASS. **Step 5:** Commit `divisão em sílabas`.

### Task 3: Modelo da cifra (ler, escrever, pintar, editar letra)

**Files:**
- Create: `lib/cifra.js`
- Test: `tests/cifra.test.js`

**Interfaces:**
- Consumes: `syllables` (Task 2); `parseText`, e o reconhecimento de acorde de `lib/chords.js`
- Produces (todas puras, devolvem `Doc` novo):
  - `Doc = { lines: Line[] }`; `Line = {type:'section', name, seq: string[]} | {type:'lyric', syl: Syl[]} | {type:'chords', chords: string[]} | {type:'blank'}`; `Syl = {text, space: boolean, chord: string|null}` (`space` = vem espaço depois; `chord` pode ter mais de um acorde separado por espaço)
  - `fromCifra(text) -> Doc`, `toCifra(doc) -> string`
  - `fromLetra(letra) -> Doc`
  - `lyricsText(doc) -> string`, `setLyrics(doc, text) -> Doc`
  - `paint(doc, line, syl, chord|null) -> Doc` (null = borracha; pintar o mesmo acorde que já está = tira)
  - `appendChord(doc, line, chord) -> Doc` (linha só de acordes)
  - `sequenceFor(doc, line) -> string[]` (seq da seção anterior mais próxima)

- [ ] **Step 1: Testes**

```js
const CIFRA = '[Estrofe]\nD          Em\nQuando a manhã chegar\n\n[Intro]\nBm  D  G';
test('fromCifra ancora acordes nas sílabas pela coluna', () => {
  const d = fromCifra(CIFRA);
  const l = d.lines[1];
  assert.equal(l.type, 'lyric');
  assert.deepEqual(l.syl.filter((s) => s.chord).map((s) => [s.text, s.chord]), [['Quan','D'], ['nhã','Em']]);
  assert.deepEqual(d.lines.at(-1), { type: 'chords', chords: ['Bm','D','G'] });
});
test('ida e volta: o que o editor escreve volta igual', () => {
  const d = paint(paint(fromCifra('[A]\nQuando a manhã chegar'), 1, 0, 'D'), 1, 3, 'Em');
  const t = toCifra(d);
  assert.equal(toCifra(fromCifra(t)), t);
});
test('acordes colados: palavra inteira é empurrada com espaços antes dela', () => {
  const d = paint(paint(fromCifra('Teu amor'), 0, 0, 'C#m7(9)'), 0, 1, 'A');  // "Teu" e "a" de "amor"
  assert.equal(toCifra(d), 'C#m7(9) A\nTeu     amor');
});
test('pintar o mesmo acorde de novo tira; null tira', () => {
  const d = paint(fromCifra('Vem cá'), 0, 0, 'D');
  assert.equal(paint(d, 0, 0, 'D').lines[0].syl[0].chord, null);
  assert.equal(paint(d, 0, 0, null).lines[0].syl[0].chord, null);
});
test('linha de letra que começa com acorde continua letra', () => {
  assert.equal(fromCifra('E é a tua promessa').lines[0].type, 'lyric');
});
test('linha só de acordes: toCifra separa por dois espaços', () => {
  assert.equal(toCifra(appendChord(fromCifra('[Intro]\nBm'), 1, 'G')), '[Intro]\nBm  G');
});
test('fromLetra: partes viram cabeçalho com a sequência; tabela de tons some; parte sem letra vira linha de acordes', () => {
  const d = fromLetra('Tom - 1 2m\n C - C Dm\n\nIntro - Bm D G - 6m 1 4\n\nEstrofe (2x) (Dedilhado) - D Em Bm G - 1 2m 6m 4\nVem cá\n');
  assert.deepEqual(d.lines.filter((l) => l.type === 'section').map((l) => [l.name, l.seq]),
    [['Intro', ['Bm','D','G']], ['Estrofe (2x) (Dedilhado)', ['D','Em','Bm','G']]]);
  assert.ok(d.lines.some((l) => l.type === 'chords' && l.chords.join(' ') === 'Bm D G'));
  assert.equal(toCifra(d).includes('Tom - 1'), false);
});
test('sequenceFor pega a seção de cima', () => {
  const d = fromLetra('Refrão - G D - 4 1\nLinha um\nLinha dois');
  assert.deepEqual(sequenceFor(d, 2), ['G','D']);
});
test('setLyrics mantém o acorde na sílaba; sílaba apagada passa o acorde para a seguinte', () => {
  let d = paint(paint(fromCifra('Quando a manhã chegar'), 0, 0, 'D'), 0, 4, 'Em');  // Quan(0) do a ma nhã(4)
  d = setLyrics(d, 'Quando a bela manhã chegar');
  assert.deepEqual(d.lines[0].syl.filter((s) => s.chord).map((s) => [s.text, s.chord]), [['Quan','D'], ['nhã','Em']]);
  d = setLyrics(d, 'Quando a bela chegar');
  assert.deepEqual(d.lines[0].syl.filter((s) => s.chord).map((s) => [s.text, s.chord]), [['Quan','D'], ['che','Em']]);
});
test('lyricsText: cabeçalhos e letra, sem linhas de acordes sobre a letra', () => {
  assert.equal(lyricsText(fromCifra(CIFRA)), '[Estrofe]\nQuando a manhã chegar\n\n[Intro]\nBm  D  G');
});
```

- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar.
  - `fromCifra`: `[X]` → section (`seq: []`); linha em que todos os tokens são acordes (ou `(`, `)`, repetição `2x`, separador) seguida de linha de letra → acordes ancorados na sílaba cuja coluna inicial é a maior ≤ coluna do acorde (dois acordes na mesma sílaba: juntam com espaço); a mesma linha sem letra embaixo → `chords`; demais → `lyric`. As colunas usam a linha crua; **depois** de ancorar, espaços repetidos da letra viram um só.
  - `toCifra`: para cada sílaba com acorde, se a linha de acordes já passou da posição da sílaba, inserir os espaços que faltam **antes da palavra** que contém a sílaba (no início da linha, se for a primeira palavra); acorde seguinte sempre com pelo menos um espaço. Sem espaços sobrando no fim das linhas.
  - `fromLetra`: usa `parseText(letra)` de `lib/song.js` (já descarta a tabela de tons); section → `{name, seq: tokens de acorde}`; se a próxima linha não-vazia não for letra e `seq` não estiver vazia, acrescenta linha `chords` com a sequência; `lyric` → sílabas sem acordes; `chords` → `chords`.
  - `setLyrics`: casar linhas antigas e novas por LCS do texto normalizado; linhas não casadas no mesmo intervalo são pareadas em ordem (editadas); dentro de um par, LCS das sílabas; acorde de sílaba que sumiu vai para a próxima sílaba casada depois dela, ou para a última sílaba da linha nova; linha que sumiu leva os acordes junto. Linhas só de acordes aparecem no texto da aba Letra como estão e são reconhecidas de volta como `chords`.
- [ ] **Step 4:** PASS. **Step 5:** Commit `modelo da cifra`.

### Task 4: Transpor acordes de uma célula

**Files:**
- Create: `lib/cells.js`
- Test: `tests/cells.test.js`

**Interfaces:**
- Consumes: `transposeChord`, `semitonesBetween`, `isChordToken`
- Produces: `transposeCell(text: string, from: string, to: string, {cifra: boolean}) -> string`

- [ ] **Step 1: Testes**

```js
test('LETRA: só acordes das linhas de parte e de acordes; tabela, graus e letra intactos', () => {
  const letra = 'Tom - 1 2m\n  G - G Am\n\nIntro - C Em G D ( Am G Em Bm) - 4 6m 1 5\nE é a tua promessa';
  assert.equal(transposeCell(letra, 'G', 'A', { cifra: false }),
    'Tom - 1 2m\n  G - G Am\n\nIntro - D F#m A E ( Bm A F#m C#m) - 4 6m 1 5\nE é a tua promessa');
});
test('CIFRA: só linhas de acordes; colunas mantidas quando cabe', () => {
  assert.equal(transposeCell('[A]\nG     D/F#\nVem, pode entrar', 'G', 'A', { cifra: true }), '[A]\nA     E/G#\nVem, pode entrar');
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementar reaproveitando a detecção de linhas de `parseText` (mesmas regras de linha de parte/acordes e de tabela); trocar só os tokens de acorde, na mesma coluna; se o acorde novo for mais longo, empurrar o resto da linha mantendo pelo menos um espaço. **Step 4:** PASS. **Step 5:** Commit `transpor célula`.

### Task 5: Apps Script

**Files:**
- Create: `apps-script/repertorio.gs`, `tests/fake-sheets.js`
- Test: `tests/script.test.js`

**Interfaces:**
- Produces (protocolo, POST `text/plain` com JSON, sempre com `codigo`):
  - `{acao:'listar'}` → `{ok:true, cabecalho: string[], linhas: string[][], lidoEm: string}`
  - `{acao:'salvar', id, titulo, campos: {COL: {antes, depois}}}` → `{ok:true, linha: Record<string,string>}`
  - `{acao:'criar', campos: {COL: valor}}` → `{ok:true, linha}`
  - Erros: `{ok:false, erro}` com `erro` ∈ `'Código inválido' | 'CONFLITO' (+ atuais: {COL: valor}) | 'TITULO_DUPLICADO' | 'NAO_ENCONTRADA' | 'COLUNA_INEXISTENTE' (+ coluna) | 'TITULO_VAZIO' | 'TEXTO_GRANDE' (+ coluna)`
  - `doGet` → `{ok:true, acao:'ping'}`; `configurar()` grava `PLANILHA_ID` e gera `CODIGO` (32 hex) se faltar, e mostra no registro.
- `tests/fake-sheets.js`: `fakeSheet(header: string[], rows: string[][])` que imita `getLastRow`, `getLastColumn`, `getRange(r,c[,nr,nc])` com `getDisplayValues`, `getDisplayValue`, `setValue`, `getA1Notation`, e `appendRow`; `setValue("'x")` guarda `x` (texto); `loadScript(sheet, props)` roda o `.gs` com `node:vm` e devolve `{doPost(body) -> object, configurar()}`.

- [ ] **Step 1: Testes** (planilha falsa com cabeçalho na linha 1 e 3 músicas, uma sem ID)

```js
test('código errado é recusado e nada é lido', ...)            // erro 'Código inválido'
test('listar devolve cabeçalho e linhas como texto', ...)
test('salvar acha pelo ID e grava só os campos enviados', ...)
test('salvar sem ID acha pelo título e grava ID novo de 8 hex', ...)   // /^[0-9a-f]{8}$/, diferente dos existentes
test('título repetido sem ID: TITULO_DUPLICADO, nada gravado', ...)
test('antes diferente do atual: CONFLITO com atuais, nada gravado', ...)  // inclusive quando só um de dois campos conflita
test('antes compara sem \\r e sem espaços nas pontas', ...)
test('valores voltam como escritos', ...)  // '6/8', '4:30', '=SOMA(1)', 'BALADA 6/8 ⬇️ ⬆️', 'linha1\nlinha2', 'aspas "x"' → listar devolve igual
test('BPM só com dígitos vai como número; com texto vai como texto', ...)
test('coluna inexistente: COLUNA_INEXISTENTE e nada gravado', ...)
test('texto acima de 50000 caracteres: TEXTO_GRANDE e nada gravado', ...)
test('criar exige título, gera ID e acrescenta linha', ...)
```

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar a partir de `spike/gravacao.gs` (mesmo `acharCabecalho`, `json`, `LockService`). `configurar` sem a trava de nome da planilha. Normalização para comparar: `String(v).replace(/\r\n?/g,'\n').trim()`. Toda a validação acontece antes de qualquer `setValue`. Linha nova com `appendRow`.
- [ ] **Step 4:** PASS. **Step 5:** Commit `apps script do repertório`.

### Task 6: Cliente do script e dados no aparelho

**Files:**
- Create: `lib/api.js`
- Modify: `lib/store.js`
- Test: `tests/api.test.js`, `tests/store.test.js`

**Interfaces:**
- Consumes: protocolo da Task 5; `rowToSong`
- Produces:
  - `isScriptUrl(s) -> boolean` (`^https://script\.google\.com/macros/s/[\w-]+/exec$`)
  - `createApi({url, codigo, fetchFn}) -> {listar(), salvar({id, titulo, campos}), criar({campos})}`; rejeita com `Error` cuja `message` é `'SEM_INTERNET'` (fetch lançou ou resposta não-JSON), `'CODIGO'`, `'CONFLITO'` (com `.atuais`), ou o `erro` do script (com `.coluna` quando houver).
  - store: `getScriptConn(storage) -> {url, codigo}`, `setScriptConn({url, codigo}, storage) -> boolean`; `loadSongs({url, fetchFn, storage, api})` — com `api`, lê por `listar`, guarda `rep.rows` (`{cabecalho, linhas}`) e `rep.updatedAt`; sem rede usa `rep.rows`, depois `rep.csv`; sem `api`, comportamento de hoje.
  - `upsertRow(linha, storage)` (troca no `rep.rows` a linha com o mesmo ID, ou acrescenta), `getDraft(key, storage) -> {savedAt, values}|null`, `setDraft(key, values, storage)`, `clearDraft(key, storage)` (chave `rep.draft.<id>` ou `rep.draft.novo`), `movePrefs(fromId, toId, storage)`.

- [ ] **Step 1: Testes** (`fetch` falso como em `store.test.js`): corpo enviado tem `codigo` e `acao` e nada na URL além do endereço; `redirect: 'follow'`; erros viram as mensagens acima; `loadSongs` com `api` usa rede, depois `rep.rows`, depois `rep.csv`; `upsertRow` troca pela ID; rascunho grava, lê e apaga; `movePrefs` move `rep.pref.<slug>` para `rep.pref.<id>`; `setScriptConn` recusa endereço fora do formato e código vazio.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `cliente do script e dados no aparelho`.

### Task 7: Conectar à planilha pelo script

**Files:**
- Modify: `app.js`, `styles.css`
- Test: `tests/e2e.py`

**Interfaces:**
- Consumes: `isScriptUrl`, `createApi`, `getScriptConn`, `setScriptConn`, `loadSongs({api})`

- [ ] **Step 1:** Tela "Conectar à planilha" no lugar de `renderSetup`: campos **Endereço do script** e **Código** (`type=password`), botão "Conectar" que chama `listar` antes de salvar; erros em texto: endereço fora do formato, "Código inválido", "Sem internet". Mostrada quando não há conexão de script **nem** link CSV salvo. "Trocar link da planilha" vira "Trocar conexão". Com conexão de script, `refresh` usa `api`; com só o link CSV, como hoje.
- [ ] **Step 2:** e2e: helper `fake_script(page, csv)` que intercepta `https://script.google.com/macros/s/FAKE/exec` com `page.route`, implementa `listar`/`salvar`/`criar`/conflito em Python sobre as linhas da fixture e registra os pedidos. Checagens: contexto novo sem nada salvo pede endereço e código; código errado mostra "Código inválido"; certo mostra a lista com 132 músicas; nenhum pedido tem o código na URL.
- [ ] **Step 3:** `npm test` e e2e → PASS. **Step 4:** Commit `conectar pelo script`.

### Task 8: Formulário por seções, salvar, conflito, rascunho, música nova

**Files:**
- Create: `lib/edit.js`, `ui/form.js`
- Modify: `app.js`, `styles.css`
- Test: `tests/edit.test.js`, `tests/e2e.py`

**Interfaces:**
- Consumes: `createApi`, `upsertRow`, drafts, `movePrefs` (Task 6); `rowToSong`
- Produces:
  - `FIELDS: {col, label, section}[]` na ordem da spec; `SECTIONS = ['Música','Tons','Ritmo','Tema','Links','Letra','Cifra']`
  - `KEYS24` (os 12 maiores e 12 menores na grafia de `transposeKey`)
  - `keyCell(key|null, capo|null) -> string` (`''`, `'E'`, `'E (Capo 1ª casa)'`); `readKeyCell(cell) -> {key, capo, free: boolean}` (`free` = célula não vazia que não é exatamente `keyCell` do que foi lido)
  - `changedFields(row, values) -> {COL: {antes, depois}}` (só os que mudaram; compara sem `\r` e sem espaços nas pontas)
  - `themeOptions(songs) -> string[]`
  - `renderForm(app, {song|null, api, storage, onSaved(linha)})` em `ui/form.js`; rotas `#editar-<id>` e `#nova`

- [ ] **Step 1: Testes de `lib/edit.js`**

```js
test('keyCell e readKeyCell', () => {
  assert.equal(keyCell('E', 1), 'E (Capo 1ª casa)'); assert.equal(keyCell(null, null), '');
  assert.deepEqual(readKeyCell('E (Capo 1ª casa)'), { key: 'E', capo: 1, free: false });
  assert.equal(readKeyCell('E - versão acústica').free, true);
});
test('changedFields só leva o que mudou, com o valor antigo', () => {
  assert.deepEqual(changedFields({ BPM: '123', RITMO: 'VALSA\r\n' }, { BPM: '123', RITMO: 'VALSA', AUTOR: 'X' }),
    { AUTOR: { antes: '', depois: 'X' } });
});
```

- [ ] **Step 2:** FAIL → implementar `lib/edit.js` → PASS.
- [ ] **Step 3: Tela** (textos exatos da spec): botão **Editar** na barra da música e **+ Nova música** na lista; seções recolhíveis; tom = `<select>` com "—" + `KEYS24` e capo "—"/1–11; célula `free` mostra o texto atual com opção "manter como está"; Tema sugerido com `<datalist>` de `themeOptions`; seção Cifra abre o editor (Task 9). Rascunho salvo **a cada alteração**; ao abrir com rascunho: "Você tem um rascunho de dd/mm hh:mm — continuar ou descartar?". Salvar: "Salvando…" → "Salvo"; atualiza `rep.rows` com `upsertRow`, a lista e a música sem "Atualizar"; se a linha ganhou ID, `movePrefs(slug, id)`. Erros: `SEM_INTERNET` → "Sem internet — nada foi gravado. O rascunho fica guardado neste aparelho."; `CONFLITO` → por campo "Na planilha agora" × "Sua versão" com "Ficar com a minha"/"Ficar com a da planilha" e salvar de novo; `TITULO_DUPLICADO` → "Há mais de uma música com este título e sem ID na planilha. Corrija na planilha antes de salvar."; `TEXTO_GRANDE` → "O texto de <coluna> passa do limite de uma célula (50.000 caracteres)." (o app também confere antes de enviar). Sair com alterações: "Descartar alterações?". Título vazio impede salvar.
- [ ] **Step 4: e2e** (com `fake_script`): editar BPM de A TUA PROMESSA e salvar → pedido `salvar` só com `BPM` e `antes: '123'`, e a música mostra o BPM novo; conflito simulado (fake muda a célula antes) mostra as duas versões e "Ficar com a minha" grava; offline ao salvar mostra a mensagem, e recarregar a página e abrir Editar oferece o rascunho; digitar e recarregar sem salvar também oferece o rascunho; nova música com título cria linha e aparece na lista; título duplicado sem ID mostra a mensagem; letra com 50.001 caracteres é recusada sem pedido ao script.
- [ ] **Step 5:** `npm test` e e2e → PASS. **Step 6:** Commit `formulário de edição`.

### Task 9: Editor de cifra (abas Letra | Acordes, pincel)

**Files:**
- Create: `ui/cifra-editor.js`
- Modify: `ui/form.js`, `styles.css`
- Test: `tests/e2e.py`

**Interfaces:**
- Consumes: `fromCifra`, `fromLetra`, `toCifra`, `lyricsText`, `setLyrics`, `paint`, `appendChord`, `sequenceFor` (Task 3); `harmonicField`, `degreeOf`
- Produces: `openCifraEditor(container, {cifra, letra, key, keyGuessed, onChange(text)})` — `onChange` recebe o texto da CIFRA a cada mudança (vira o valor do campo `CIFRA` no formulário e no rascunho)

- [ ] **Step 1:** Implementar conforme o esboço aprovado (`.superpowers/brainstorm/editor-cifra-v1.html`, variante B) e a spec: começa por `fromCifra` se houver CIFRA, senão `fromLetra`; paleta fixa com `harmonicField(key)` (acorde + grau), "Outro…" (12 notas + maior, m, 7, m7, 7M, sus4, dim, e baixo), "Borracha"; legenda "Acordes no tom original: A" (ou "tom deduzido" quando `keyGuessed`); "Sequência: … ▸ próximo: X" quando `sequenceFor` não está vazia, avançando a cada toque e saindo do modo sequência ao escolher na paleta; "+" no fim das linhas só de acordes; aba Letra com `<textarea>` de `lyricsText`, aplicando `setLyrics` ao sair da aba.
- [ ] **Step 2: e2e:** abrir Editar → Cifra de A TUA PROMESSA (sem CIFRA) mostra as partes da LETRA e a sequência "D Em Bm G" na estrofe; três toques nas sílabas aplicam D, Em, Bm; salvar envia `CIFRA` começando com `[Intro]` e com os acordes nas colunas certas (comparar com `toCifra` esperado), sem mexer em `LETRA`; reabrir a música mostra a cifra pela coluna CIFRA; borracha tira um acorde; "Outro…" aplica `D/F#`. Screenshot `cifra.png` em 390px.
- [ ] **Step 3:** e2e → PASS. **Step 4:** Commit `editor de cifra com pincel`.

### Task 10: Corrigir acordes e "Tocar sempre em"

**Files:**
- Modify: `app.js`, `ui/form.js`
- Test: `tests/e2e.py`

**Interfaces:**
- Consumes: `transposeCell` (Task 4), `keyCell`, `readKeyCell`, `changedFields` (Task 8), `createApi`, `upsertRow`

- [ ] **Step 1:** Na tela da música e na seção Tons, quando `song.keyMismatch && song.originalKey`: "Os acordes parecem estar em G, mas o tom original é A. Transpor os acordes para A?" → `salvar` com `LETRA` e/ou `CIFRA` passados por `transposeCell(…, keyMismatch, originalKey, …)`; `TOM ORIGINAL` não muda. Substitui o aviso atual "A planilha diz…" quando há conexão de script; sem conexão, o aviso atual continua.
- [ ] **Step 2:** Quando `cur !== song.playKey` (e a música tem acordes e há conexão): botão "Tocar sempre em <cur>" → `salvar` `TOM MASCULINO` = `keyCell(cur, capo que já estava em TOM MASCULINO)`; sucesso zera `p.semitones`. Conflito e sem internet com as mesmas mensagens da Task 8.
- [ ] **Step 3: e2e:** PODE MORAR AQUI (aviso D→C) com `fake_script`: botão envia `LETRA` com acordes em D e sem `TOM ORIGINAL`; depois o aviso some e a faixa do campo harmônico é a do tom de tocar. A TUA PROMESSA: `+½` duas vezes → "Tocar sempre em E" → pedido com `TOM MASCULINO: {antes: '', depois: 'E'}`; recarregar abre em E com faixa de E e `Original: D · tocando em E`.
- [ ] **Step 4:** e2e → PASS. **Step 5:** Commit `corrigir acordes e tom de tocar`.

### Task 11: Instalar e publicar

**Files:**
- Modify: `sw.js`, `docs/superpowers/specs/2026-12-13-editor-repertorio-design.md`
- Delete: `spike/` (depois do passo 4)

- [ ] **Step 1:** `sw.js`: `FILES` com `lib/syllables.js`, `lib/cifra.js`, `lib/cells.js`, `lib/api.js`, `lib/edit.js`, `ui/form.js`, `ui/cifra-editor.js`; `VERSION = 'v6'`. e2e completo → `FALHAS: 0`; `npm test` → PASS.
- [ ] **Step 2: Na cópia da planilha:** instalar `apps-script/repertorio.gs` no projeto de script da cópia (substituindo o do teste), `configurar`, nova implantação; adicionar a coluna `CIFRA` na cópia; conferir com o app local apontado para a cópia: listar, editar um campo, conflito (mudar a célula na cópia à mão e salvar no app), criar música (conferir se a linha entra na "Tabela_1"; se não entrar, anotar na spec que vai logo abaixo e avisar o Leon), cifra salva e reaberta.
- [ ] **Step 3: Perguntar ao Leon** antes de qualquer mudança na planilha real: criar `CIFRA` dentro da "Tabela_1", instalar o script na planilha real e implantar. Só com o sim dele.
- [ ] **Step 4:** Publicar (push em `main`, com o ok do Leon); configurar no celular dele; arquivar a implantação de teste na cópia; remover `spike/`; anotar na spec o que ficou instalado. Commit `editor publicado`.
