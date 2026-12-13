# Editor do repertório pelo app — Design (rascunho para continuar)

Data: 13/12/2026 · Status: caminho escolhido pelo Leon; teste de gravação passou no computador e no celular; falta o design detalhado da tela.

## Onde o projeto está
- App publicado: https://leonnrs.github.io/repertorio (PWA, offline, Chrome Android). Código neste repositório, branch `main`.
- Spec original: `docs/superpowers/specs/2026-12-12-app-repertorio-design.md`; plano executado: `docs/superpowers/plans/2026-12-12-app-repertorio.md`.
- Hoje o app só **lê**: CSV publicado da aba REPERTÓRIO. O link do CSV fica só no aparelho (`localStorage` `rep.url`), nunca no código (o histórico público foi reescrito para tirá-lo).
- Testes: `npm test` (lógica, 51) e `python3 -I tests/e2e.py . tests/fixtures/repertorio.csv` (tela, Playwright). A fixture `tests/fixtures/repertorio.csv` é o export da planilha e **não vai para o git** (letras); gerar de novo exportando a planilha como CSV.
- A cada publicação: subir `VERSION` em `sw.js`.

## O que o Leon quer agora
Pelo app: adicionar músicas e editar todos os campos (título, artista, tons original/masculino/feminino, BPM, compasso, ritmo, gênero, versão, duração, tema e tema sugerido, links YouTube/Cifra Club, letra, cifra). A planilha continua sendo a fonte única.

Ao trocar o **tom original** de uma música com acordes, o app **pergunta**: "Os acordes estão em G. Transpor para A também?" — sim: grava o tom e a célula de acordes transposta; não: grava só o tom.

Caso real: MEU IMPERADOR — tom A está certo, a célula LETRA está escrita em G ("Intro - C Em G D ( Am G Em Bm)"). Outros avisos de tom que não bate: ABRAÇO DE PAI (G→D), FORJA (AO VIVO) (D→C), PODE MORAR AQUI (D→C), TUDO PELO TUDO (AO VIVO) (E→D).

## Decisões tomadas pelo Leon
- **Caminho 1 (escolhido):** Google Apps Script na planilha como ponte. O app passa a **ler e gravar** pelo script (resolve o atraso de ~5 min do CSV publicado; permite despublicar o CSV). Um código secreto fica só no aparelho, junto do endereço do script.
- Caminho 2 (descartado): login Google + Sheets API (Cloud project, tela de consentimento, aviso de app não verificado, token de 1 h).
- **Editar exige internet**; sem internet o app avisa e não perde o texto digitado. Fila offline fica para depois.
- **Música nova ganha ID** no mesmo formato da coluna ID (8 caracteres hexadecimais).

## Restrições
- Script limitado à aba REPERTÓRIO; só ações explícitas (listar, criar, atualizar campos); nunca apagar linha sem pedido explícito.
- Colunas localizadas pelo cabeçalho, nunca por posição.
- Não alterar a planilha durante o desenvolvimento sem permissão do Leon (preferência dele).
- Transposição da célula usa `lib/chords.js` (`transposeChord`) aplicada só a tokens de acorde reconhecidos por `lib/song.js` — letra não muda.

## Primeiro passo (risco não medido)
Teste de gravação, antes de construir o resto: script mínimo com `doGet` (ler) e `doPost` (gravar uma célula de teste) publicado como app da Web; chamar a partir de https://leonnrs.github.io. Riscos a medir: CORS do Apps Script com POST `text/plain` (estimativa ~85%), redirecionamento para googleusercontent, tempo de resposta. Num computador do Leon, o `clasp` (CLI do Apps Script) pode publicar o script com o login dele.

### Resultado (13/12/2026) — passou no computador e no celular
Feito com `spike/gravacao.gs` + `spike/gravacao.html` (ver `spike/LEIA-ME.md`), numa **cópia** da planilha ("Cópia de REPERTÓRIO … (TESTE APP)"); a planilha real não foi alterada (conferido: sem coluna nova, última modificação anterior ao teste).
- Mudança em relação ao plano: `doGet` só responde ping (sem dados); leitura e gravação são `doPost` com o código secreto no corpo, nunca na URL. Script ligado à cópia (Extensões → Apps Script), publicado como app da Web "Executar como: Eu", "Qualquer pessoa".
- **CORS:** GET e POST `text/plain` a partir de `https://leonnrs.github.io` funcionaram (HTTP 200, JSON legível), sem preflight. Risco eliminado.
- **Redirecionamento:** toda resposta passa por `script.googleusercontent.com` (`redirected=true`); `fetch` com `redirect: 'follow'` lida sem problema.
- **Gravação:** criou a coluna `TESTE_APP` (R1) e gravou na 1ª linha de música (R2); o valor lido de volta bateu e aparece na cópia.
- **Tempo (computador, Chrome):** ping 1,3 s; ler 1,7–2,4 s (mediana 1,8 s, 5 chamadas), com 0,6–0,8 s dentro do script e o resto em rede/redirecionamento; primeira chamada mais lenta (2,9 s); gravar 2,4 s. Aceitável para salvar com indicador "salvando…"; para abrir o app, continuar mostrando o repertório salvo no aparelho e atualizar em segundo plano.
- Leitura do cabeçalho pelo script: 17 colunas (ID … TEMA SUGERIDO), **sem coluna CIFRA** ainda; 132 linhas abaixo do cabeçalho. A aba usa uma tabela do Planilhas ("Tabela_1"): a coluna nova ficou fora dela — conferir no editor de verdade se coluna nova deve entrar na tabela.
- Atrito para o Leon: duas telas de autorização do Google (executar e implantar), com aviso de "app não verificado" (esperado para script próprio).
- **Celular (Chrome Android, S23), mesmo dia 14:00:** tudo ok — ping 1,6 s; primeira leitura 3,1 s; gravar 2,5 s (`lidoDeVolta` bateu, "· Android" em R2 da cópia); ler 5× de 1,75 a 2,16 s (mediana 1,9 s), 0,65–0,85 s dentro do script. Praticamente igual ao computador.
- **Conclusão:** caminho 1 (Apps Script como ponte) confirmado para ler e gravar. Implantação de teste "teste de gravação v1" continua ativa na cópia até o Leon decidir arquivar.

## Em aberto (perguntar ao Leon)
- Layout da tela de edição/cadastro (formulário único vs. por seções).
- Edição da cifra: campo de texto livre na coluna CIFRA ou LETRA?
- Quem mais usará a edição (hoje só ele).
