# Teste de gravação pelo Apps Script (spike)

Objetivo: medir se o app consegue **ler e gravar** na planilha por um Apps Script chamado de `https://leonnrs.github.io`, antes de construir o editor. A gravação acontece só numa **cópia** da planilha; a planilha real não é tocada.

Arquivos:
- `gravacao.gs`: o script (cole no editor do Apps Script da cópia).
- `gravacao.html`: página de teste, publicada em `https://leonnrs.github.io/repertorio/spike/gravacao.html`.

## Passo a passo (Leon)

1. **Fazer a cópia.** Abra a planilha → Arquivo → Fazer uma cópia. Mantenha o nome "Cópia de …" (o script se recusa a rodar se o nome não tiver "Cópia" ou "TESTE").
2. **Abrir o Apps Script da cópia.** Na cópia: Extensões → Apps Script. Apague o conteúdo de `Código.gs` e cole todo o `gravacao.gs`. Salve (Ctrl+S).
3. **Configurar.** Na barra de cima escolha a função `configurar` → Executar. O Google pede autorização (a sua conta acessando as suas planilhas): Revisar permissões → sua conta → se aparecer "O Google não verificou este app", clique em Avançado → Acessar (não seguro). Isso é normal para script próprio.
   No **Registro de execução** aparece `Código secreto: …`. Copie (não mande por chat/e-mail).
4. **Publicar como app da Web.** Implantar → Nova implantação → engrenagem → App da Web.
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   Implantar → copie o **URL do app da Web** (termina em `/exec`).
5. **Testar no computador.** Abra `https://leonnrs.github.io/repertorio/spike/gravacao.html`, cole o URL e o código, e aperte na ordem: 1. Ping, 2. Ler, 3. Gravar teste, 4. Medir 5×.
6. **Testar no celular** (Chrome do S23): mesma página, mesmos botões.
7. **Conferir a cópia:** deve existir a coluna `TESTE_APP` no fim da aba REPERTÓRIO, com o texto do teste na 1ª linha de música.
8. Mande o que apareceu no registro da página (pode ser print). **Não** inclua o código secreto.

## O que estamos medindo

| Risco | Como ver na página | Passou se |
|---|---|---|
| CORS no POST `text/plain` | "2. Ler" e "3. Gravar" | HTTP 200 com JSON `ok: true` (não "Failed to fetch") |
| Redirecionamento p/ googleusercontent | linha do resultado | `redirecionado=true · final=script.googleusercontent.com` e mesmo assim JSON ok |
| Tempo de resposta | "4. Medir 5×" | mediana anotada (referência: < 3 s é aceitável para salvar) |
| Gravação real | "3. Gravar" + planilha | `lidoDeVolta` igual ao enviado, e o texto visível na cópia |

## Depois do teste
- Resultado vai para `docs/superpowers/specs/2026-12-13-editor-repertorio-design.md`.
- Para desligar: no Apps Script, Implantar → Gerenciar implantações → Arquivar. A cópia pode ir para a lixeira.
- A pasta `spike/` sai do repositório quando o editor de verdade estiver pronto.
