# Editor do repertório pelo app — Design (rascunho para continuar)

Data: 13/12/2026 · Status: caminho escolhido pelo Leon; falta o teste de gravação e o design detalhado da tela.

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

## Em aberto (perguntar ao Leon)
- Layout da tela de edição/cadastro (formulário único vs. por seções).
- Edição da cifra: campo de texto livre na coluna CIFRA ou LETRA?
- Quem mais usará a edição (hoje só ele).
