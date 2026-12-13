# Editor do repertório pelo app — Design

Data: 13/12/2026 · Status: design aprovado pelo Leon (13/12/2026); próximo passo: plano de construção.

## Onde o projeto está
- App publicado: https://leonnrs.github.io/repertorio (PWA, offline, Chrome Android). Código neste repositório, branch `main`.
- Spec original: `docs/superpowers/specs/2026-12-12-app-repertorio-design.md`; plano executado: `docs/superpowers/plans/2026-12-12-app-repertorio.md`.
- Hoje o app só **lê**: CSV publicado da aba REPERTÓRIO. O link do CSV fica só no aparelho (`localStorage` `rep.url`), nunca no código (o histórico público foi reescrito para tirá-lo).
- Testes: `npm test` (lógica, 51) e `python3 -I tests/e2e.py . tests/fixtures/repertorio.csv` (tela, Playwright). A fixture `tests/fixtures/repertorio.csv` é o export da planilha e **não vai para o git** (letras); gerar de novo exportando a planilha como CSV.
- A cada publicação: subir `VERSION` em `sw.js`.

## Intenção e porquê
O Leon quer corrigir e completar o repertório direto do app, principalmente no celular, sem abrir a planilha: cadastrar músicas, ajustar tons (caso MEU IMPERADOR), e escrever cifras com o acorde na sílaba certa. A planilha continua sendo a fonte única. Só ele edita.

## Objetivos
- Cadastrar música nova e editar todos os campos da linha.
- Escrever a cifra (coluna CIFRA) pondo acordes nas sílabas com um "pincel", aproveitando o que já está na LETRA.
- Corrigir com um toque os acordes guardados num tom diferente do TOM ORIGINAL (MEU IMPERADOR e os outros quatro avisos).
- Guardar na planilha (TOM MASCULINO) o tom em que o Leon toca cada música, valendo em todos os aparelhos.
- Ler e gravar pelo Apps Script (sem o atraso de ~5 min do CSV publicado).

## Não-objetivos (por enquanto)
Edição por outras pessoas/login; fila offline de gravações (só rascunho local); apagar música pelo app; reordenar linhas; editar a tabela de tons colada na LETRA.

## Anti-objetivos
- Sobrescrever sem aviso algo que o Leon mudou na planilha pelo computador.
- Perder o que foi digitado por falta de internet.
- Sheets converter o valor gravado (ex.: COMPASSO "6/8" virar data, DURAÇÃO "4:30" virar hora).
- Transpor letra (só acordes reconhecidos mudam).

## Restrições
- Script limitado à aba REPERTÓRIO; só as ações listadas abaixo; nunca apaga linha.
- Colunas localizadas pelo cabeçalho, nunca por posição.
- Não alterar a planilha real durante o desenvolvimento sem permissão do Leon. Desenvolvimento e testes de ponta a ponta usam a cópia "Cópia de REPERTÓRIO … (TESTE APP)".
- App sem dependências externas em tempo de execução; interface em português.
- Endereço do script e código secreto ficam só no aparelho, nunca no código nem na URL.

## Caminhos considerados
- **Script como ponte simples + lógica no app (escolhido).** Script com três ações; edição, conversão LETRA→CIFRA, transposição e conflito no app, em `lib/`, testados com `npm test`. Reaproveita `lib/chords.js` e `lib/song.js`.
- Lógica no script — descartado: duplicaria `lib/chords.js` sem testes automáticos.
- Ler pelo CSV e gravar pelo script — descartado: o atraso de ~5 min faria a música salva aparecer desatualizada.
- Reescrever com framework — descartado: dependências e build que o projeto evita (offline, GitHub Pages direto).
- (Antes, já decidido) Login Google + Sheets API — descartado: projeto no Cloud, consentimento, token de 1 h.

## Decisões do Leon
- Apps Script na planilha como ponte; app lê e grava por ele. Código secreto e endereço ficam só no aparelho.
- Editar exige internet; sem internet avisa e não perde o texto.
- Música nova ganha ID de 8 caracteres hexadecimais.
- Formulário **por seções**.
- Cifra na coluna **CIFRA** (nova).
- Só ele edita.
- Cifra escrita pelo **pincel** (escolhe acorde, toca nas sílabas) — escolhido sobre "sílaba primeiro" no esboço clicável.
- **Tom original não muda** por causa do tom em que ele toca: é o tom da música, e os acordes guardados devem estar nele. O tom em que ele toca é escolhido no app e **guardado na planilha, em TOM MASCULINO**. (Substitui a ideia anterior de "ao trocar o tom original, perguntar se transpõe".)
- Acordes guardados no tom errado: **botão** que aparece quando o app detecta que os acordes não batem com o TOM ORIGINAL.
- Aprovou: ponto de partida vindo da LETRA, sequência da parte no pincel, linha só de acordes com "+", LETRA intocada, abas Letra/Acordes, seções do formulário, aviso de conflito, rascunho offline, ID ao salvar, tela de configuração nova.

## O que o Leon vai ver

### Configuração
A tela "Cole o link CSV" vira "Conectar à planilha": campo **Endereço do script** (precisa casar `https://script.google.com/macros/s/…/exec`) e **Código** (senha, oculto). "Conectar" testa com `listar`; erro "Código inválido" ou rede aparece em texto. Quem já tem o link CSV salvo continua lendo pelo CSV até configurar o script (o link CSV deixa de ser pedido para quem ainda não tem nada). Botão "Trocar conexão" no fim da lista, onde hoje está "Trocar link da planilha".

### Lista e música
- Lista: botão **+ Nova música** no topo.
- Música: botão **Editar** na barra do topo.

### Formulário (por seções, recolhíveis)
```
‹ A TUA PROMESSA                    [Salvar]
▸ Música        Título*, Autor, Versão, Gênero, Duração
▾ Tons
   Original  [ D ▾]  Capo [ — ▾]
   Masculino [ D ▾]  Capo [ — ▾]
   Feminino  [ A ▾]  Capo [ — ▾]
▸ Ritmo         BPM, Compasso, Ritmo
▸ Tema          Tema, Tema sugerido
▸ Links         YouTube, Cifra Club
▸ Letra         texto livre (coluna LETRA)
▸ Cifra         abre o editor de pincel
```
- Campos e colunas: Título → `TÍTULO DA MÚSICA` (obrigatório); Autor → `AUTOR`; Versão → `VERSÃO`; Gênero → `GÊNERO`; Duração → `DURAÇÃO`; Tons → `TOM ORIGINAL`, `TOM MASCULINO`, `TOM FEMININO`; `BPM`; `COMPASSO`; `RITMO`; `TEMA`; `TEMA SUGERIDO`; Links → `LINK YOUTUBE`, `LINK CIFRACLUB`; Letra → `LETRA`; Cifra → `CIFRA`.
- **Tom:** lista com os 24 tons (maiores e menores, grafia de `lib/chords.js`) + "—" (vazio); capo 1–11 opcional. Grava `E` ou `E (Capo 1ª casa)` — formato que `parseKeyCell` já lê. Célula atual que não casa com a lista (texto livre antigo) aparece como está, com opção "manter como está"; só muda se o Leon escolher outro tom.
- **Tema sugerido:** escolher entre os valores já existentes na planilha ou digitar novo.
- **Salvar:** grava só os campos alterados; mostra "Salvando…" (≈2–3 s medidos) e depois "Salvo" ou o erro. Depois de salvo, a música é atualizada na lista e no aparelho sem precisar "Atualizar".
- Sair com alterações não salvas pergunta antes ("Descartar alterações?").

### Tom original × tom em que o Leon toca
- **Regra nova de leitura:** os acordes guardados (CIFRA ou LETRA) são considerados escritos no `TOM ORIGINAL`. A música abre no `TOM MASCULINO` se preenchido, senão no original. (Hoje `rowToSong` escolhe entre masculino e original o que melhor combina com os acordes; isso muda. Música em que os acordes estão no tom masculino passa a mostrar o aviso de tom que não bate e se corrige pelo botão abaixo — quem construir deve listar, com a fixture, quais músicas mudam de comportamento e mostrar ao Leon antes de publicar.)
- **Corrigir acordes (o botão):** quando os acordes não batem com o TOM ORIGINAL (mesma detecção do aviso atual, `keyMismatch`), a tela da música e a seção Tons mostram "Os acordes parecem estar em G, mas o tom original é A. Transpor os acordes para A?" — grava CIFRA e/ou LETRA com os acordes transpostos de G para A; `TOM ORIGINAL` não muda. Precisa de internet e passa pela checagem de conflito.
- **Escolher o tom de tocar:** na tela da música, −½/+½ continuam transpondo na hora. Quando o tom na tela é diferente do `TOM MASCULINO` salvo, aparece "Tocar sempre em E" — grava `TOM MASCULINO` = E (mantendo o capo que já estava escrito nele) e zera o ajuste local. Sem tocar nesse botão, o ajuste fica só no aparelho, como hoje. No formulário, a seção Tons edita os três campos diretamente.
- O app mostra sempre qual é o tom original ("Original: A · tocando em C").
- **Campo harmônico acompanha o tom na tela (pedido do Leon):** a faixa do campo harmônico no topo é sempre a do tom em que a música está sendo mostrada — ao abrir no TOM MASCULINO, a cada −½/+½, depois de "Tocar sempre em…" e depois de "Corrigir acordes". Nunca a do tom original quando se está tocando em outro. (Hoje a faixa já segue −½/+½; a regra nova de leitura não pode quebrar isso — cobrir com teste.) No editor de cifra, a paleta do pincel usa o campo do tom original, porque é nele que os acordes são guardados, e diz isso ("Acordes no tom original: A").

### Editor de cifra (abas Letra | Acordes)
- **Ponto de partida:** se CIFRA está vazia e LETRA tem conteúdo, o editor abre já com partes e letra vindas da LETRA: cada linha de parte vira cabeçalho `[Nome (2x) (Dedilhado)]` (nome como está, sem os acordes e graus), linhas de letra copiadas, tabela de tons descartada (mesma detecção de `parseText`). Parte sem letra (ex.: "Pré-Refrão (2x)" repetido, "Intro") vira linha só de acordes já preenchida com a sequência da LETRA. Nada é gravado até "Salvar".
- **Aba Letra:** texto da letra com cabeçalhos `[Parte]`, editável como texto livre (sem as linhas de acordes). Editar a letra mantém cada acorde preso à sílaba em que estava; se a sílaba some, o acorde vai para a sílaba seguinte da mesma linha (ou some, se a linha sumiu) — o Leon vê o resultado na aba Acordes.
- **Aba Acordes (pincel):** letra em sílabas tocáveis com o acorde acima. Paleta fixa embaixo: campo harmônico do tom da música (acorde + grau), "Outro…" (nota + tipo: maior, m, 7, m7, 7M, sus4, dim, e baixo), "Borracha". Tocar na sílaba com o pincel põe o acorde; tocar de novo no mesmo acorde tira.
- **Sequência da parte:** quando a parte veio da LETRA com acordes, a paleta mostra no topo "Sequência: D Em Bm G ▸ próximo: Bm"; a cada toque o pincel avança para o próximo da sequência (volta ao início no fim). Tocar num acorde da paleta sai do modo sequência.
- **Linha só de acordes:** para intro/solo/partes sem letra; "+" no fim põe o acorde do pincel.
- Sem tom definido: a paleta usa o tom deduzido (`suggestedKey`) e diz "tom deduzido".
- **Formato gravado na CIFRA:** o da spec original — `[Parte]`, linha de acordes com cada acorde começando na coluna da sílaba, letra embaixo; linha só de acordes = acordes separados por espaços. Se dois acordes ficarem colados, o seguinte é empurrado e a letra recebe espaços para manter o alinhamento (igual ao esboço). Ida e volta: abrir uma CIFRA gravada pelo editor e salvar sem mexer não muda o texto.
- **Divisão em sílabas:** regra simples para português, por grupos de vogais (ditongos comuns juntos); não precisa ser gramaticalmente perfeita — é só onde o dedo pode tocar. Palavra sem vogal (ex.: "(2x)") é um alvo só.
- A LETRA nunca é alterada pelo editor de cifra. Com CIFRA preenchida, o app mostra a CIFRA (comportamento atual de `rowToSong`); apagar toda a cifra volta a mostrar a LETRA.

### Sem internet e conflito
- **Sem internet:** Salvar avisa "Sem internet — nada foi gravado. O rascunho fica guardado neste aparelho." Rascunho por música em `localStorage` (`rep.draft.<id>` ou `rep.draft.novo`), restaurado ao abrir Editar ("Você tem um rascunho de dd/mm hh:mm — continuar ou descartar?"). Apagado ao salvar com sucesso.
- **Conflito:** cada campo enviado leva o valor que o app tinha quando a edição abriu. Se a planilha mudou, nada daquela música é gravado e o app mostra, por campo, "Na planilha agora" × "Sua versão", com "Ficar com a minha" / "Ficar com a da planilha"; depois salva de novo.

## O script (Apps Script, ligado à planilha)
Arquivo versionado: `apps-script/repertorio.gs` (o `spike/` sai do repositório quando este estiver em uso). Publicado como app da Web, "Executar como: Eu", "Qualquer pessoa". Instalação: colar no editor (Extensões → Apps Script), rodar `configurar` uma vez (gera e mostra o código, guarda o ID da planilha), implantar. Atualizar o script = "Gerenciar implantações → editar → nova versão" (mesmo endereço).

Tudo por `POST` com corpo JSON `text/plain`, sempre com `codigo`; `doGet` só responde ping. Respostas JSON `{ ok, ... }` ou `{ ok:false, erro, ... }`.
- `listar` → `{ ok, cabecalho: [...], linhas: [[...], ...], lidoEm }` — valores como texto exibido (`getDisplayValues`), todas as linhas abaixo do cabeçalho (o app ignora as sem título, como hoje). O app converte em objetos por cabeçalho e usa `rowToSong` como faz com o CSV, e guarda no aparelho para abrir offline.
- `salvar` → `{ id, titulo, campos: { "COLUNA": { antes, depois } } }`. Acha a linha pelo `ID`; se a música não tem ID, pela igualdade exata do título (se houver mais de uma linha com o mesmo título sem ID, recusa com erro). Com `LockService`, confere cada `antes` contra o valor atual (texto exibido, `\r\n`→`\n`, sem espaços nas pontas); se algum difere, responde `{ ok:false, erro:'CONFLITO', atuais: { COLUNA: valor } }` e não grava nada. Senão grava todos os `depois`; se a linha não tinha ID, grava um ID novo no mesmo pedido. Devolve a linha inteira atualizada.
- `criar` → `{ campos: { COLUNA: valor } }`. Exige título não vazio. Gera ID novo (8 hex, sem repetir os existentes), acrescenta uma linha no fim (dentro da tabela, se a aba usa tabela), devolve a linha.
- **Gravar sem conversão:** todo valor é gravado como texto (prefixo `'`), exceto BPM só com dígitos, que vai como número. Assim "6/8", "4:30", "=…" ficam como escritos.
- Coluna que o pedido cita e não existe no cabeçalho: erro `COLUNA_INEXISTENTE` (o script nunca cria colunas sozinho).

## Preparar a planilha real (com permissão do Leon, na hora da instalação)
1. Criar a coluna `CIFRA` dentro da tabela "Tabela_1" (última coluna da tabela).
2. Instalar o script na planilha real e implantar.
3. Configurar o app no celular e no computador com endereço + código.
4. Depois de usar por um tempo, o Leon decide se despublica o CSV.

**Conferido na cópia (13/12/2026, script versão 2):** a "Tabela_1" vai de A1 até a linha 997 e termina na coluna LETRA (TEMA SUGERIDO fica fora dela). A coluna CIFRA foi criada dentro da tabela, à esquerda de LETRA (o menu da tabela só oferece "inserir à esquerda" na última coluna; a posição não importa, o script acha as colunas pelo nome). **O tipo da coluna CIFRA deve ser "Texto"** (na cópia ela chegou a ficar como porcentagem; voltou para Texto pelo menu da coluna → Editar tipo de coluna). Música criada pelo app entra na primeira linha vazia, dentro da tabela. Medido: listar ≈1,9 s, salvar ≈1,7–2,5 s, criar + listar ≈4 s. Ida e volta sem conversão conferida com "6/8", "4:30", "=SOMA(1)", emoji, acentos e quebra de linha; conflito, COLUNA_INEXISTENTE e CIFRA gravada e relida, tudo ok.
O teste de gravação na cópia ("teste de gravação v1") pode ser arquivado quando o script de verdade estiver no ar.

**Instalado na planilha real (13/12/2026):** coluna CIFRA (tipo Texto) criada dentro da "Tabela_1", à esquerda de LETRA. Script `apps-script/repertorio.gs` no projeto "Repertório - app" (Extensões → Apps Script da planilha real), `configurar` rodado, implantação "app v1" como app da Web ("Executar como: Eu", "Qualquer pessoa"). App publicado no GitHub Pages (cache v6) conectado e conferido só com leitura: 132 músicas, cabeçalho com CIFRA logo antes de LETRA. O código secreto fica só nos aparelhos. A pasta `spike/` saiu do repositório (está no histórico do git).

## Decisões do Claude (corrigíveis)
- **Transpor a LETRA** mexe só nos acordes das linhas de parte e de acordes; a tabela de tons colada ("Tom - 1 2m…") fica intacta, assim como espaços, graus e letra. Na CIFRA, só as linhas de acordes.
- **Preferências da música sem ID** (tom e velocidade salvos no aparelho, hoje guardados pelo título em forma de slug) passam para o ID novo quando ele é criado, para o Leon não perder o tom escolhido.
- **Linha nova dentro da tabela:** o comportamento do Apps Script com tabelas do Planilhas deve ser conferido na cópia antes; se não der para entrar na tabela, a linha vai logo abaixo dela e o Leon é avisado.
- **Rascunho de música nova:** um só por vez (`rep.draft.novo`).

## Deixado para quem construir
Visual (seguir o estilo atual de `styles.css`), nomes de módulos, como o editor guarda a cifra em memória, regra exata de sílabas, mensagens de erro além das citadas. Testes: lógica nova em `node:test` (conversão LETRA→CIFRA, montagem do texto da CIFRA e ida e volta, sílabas, transposição de células, detecção de conflito e montagem dos pedidos, cliente do script com `fetch` falso); tela no Playwright contra um script falso (`fetch` interceptado), sem tocar a planilha. Teste de ponta a ponta do script real só na cópia da planilha.

## Teste de gravação (13/12/2026) — passou no computador e no celular
Feito com `spike/gravacao.gs` + `spike/gravacao.html` (removidos depois; estão no histórico do git), numa **cópia** da planilha; a planilha real não foi alterada (conferido: sem coluna nova, última modificação anterior ao teste).
- `doGet` só responde ping; leitura e gravação são `doPost` com o código secreto no corpo, nunca na URL. Script ligado à cópia, app da Web "Executar como: Eu", "Qualquer pessoa".
- **CORS:** GET e POST `text/plain` a partir de `https://leonnrs.github.io` funcionaram (HTTP 200, JSON legível), sem preflight.
- **Redirecionamento:** toda resposta passa por `script.googleusercontent.com`; `fetch` com `redirect: 'follow'` lida sem problema.
- **Gravação:** criou a coluna `TESTE_APP` (R1) e gravou em R2; o valor lido de volta bateu.
- **Tempo:** computador — ping 1,3 s; ler mediana 1,8 s (1,7–2,4); 1ª chamada 2,9 s; gravar 2,4 s. Celular (S23) — ping 1,6 s; ler mediana 1,9 s (1,75–2,16); 1ª chamada 3,1 s; gravar 2,5 s. Dentro do script 0,6–0,85 s; o resto é rede/redirecionamento.
- Cabeçalho lido: 17 colunas (ID … TEMA SUGERIDO), **sem CIFRA**; 132 linhas abaixo do cabeçalho; a aba usa a tabela "Tabela_1" e a coluna de teste ficou fora dela.
- Atrito: duas telas de autorização do Google (executar e implantar), com aviso de "app não verificado".
- Planilha: COMPASSO tem valores como "6/8" e RITMO tem emojis — motivo da regra "gravar sem conversão".
