# App Repertório — Design

Data: 12/12/2026 · Status: aguardando aprovação do Leon

## Intenção e porquê
App de cifras no estilo Cifra Club, mas só com o repertório que o Leon mantém na planilha Google "REPERTÓRIO CRISTO ALEGRIA MUSIC GYN" (aba REPERTÓRIO, ~135 músicas). Uso principal: tocar e estudar violão/guitarra, inclusive treinar fluência no campo harmônico pensando em graus e transpondo de cabeça. Uso secundário: compartilhar com a banda, se precisar.

## Objetivos
- Instalado no celular (ícone, tela cheia, sem barra do navegador) e funcionando sem internet.
- Lista com busca por título e filtro por TEMA SUGERIDO.
- Tela da música com:
  - botões de tom −½ / +½ (e voltar ao tom original);
  - rolagem automática com velocidade ajustável (play/pausa);
  - três modos de leitura: Acordes · Graus · Ambos;
  - faixa fixa com o campo harmônico do tom atual (1, 2m, 3m, 4, 5, 6m, 7°), atualizada ao transpor;
  - tela sempre acesa enquanto a música está aberta.
- Dois formatos de conteúdo, lidos da planilha:
  1. Coluna nova CIFRA (texto com acordes em cima da letra) → exibição estilo Cifra Club.
  2. Sem CIFRA → coluna LETRA atual: linhas "Parte - acordes - graus" transpostas, letra embaixo.

## Não-objetivos (por enquanto)
Login, editar pelo app, repertório do domingo/setlist, publicar em loja, vídeo-aulas, busca fora do repertório dele.

## Anti-objetivos
- Copiar cifras do Cifra Club para dentro do app.
- Transpor errado sem avisar (ex.: música sem tom definido sendo transposta como se tivesse).
- App que exige internet na hora de tocar.

## Restrições
- A planilha continua sendo o único lugar onde ele edita. Claude não altera a planilha sem permissão.
- Celular principal: Android (Galaxy S23 Ultra).

## Caminhos considerados
- **A. App instalável via navegador (PWA)** — escolhido. Prós: rápido, atualiza sozinho, roda em Android e iPhone, offline. Contras: tela acesa depende do navegador (Chrome Android suporta, a testar).
- B. App Android nativo (APK) — descartado: só Android, reinstalar a cada atualização, build incerto neste ambiente.
- C. AppSheet/Glide — descartado: não fazem transposição nem rolagem do jeito pedido.

## Decisões de como fazer (chamadas do Claude, corrigíveis)
- **Leitura da planilha:** Leon publica só a aba REPERTÓRIO na web como CSV (Arquivo → Compartilhar → Publicar na web). O app baixa esse CSV e guarda no celular; botão "Atualizar" puxa de novo. Consequência: quem tiver o link do CSV consegue ler o conteúdo.
- **Hospedagem:** tentar primeiro como artefato do Claude (link privado). Se o modo instalável/offline não funcionar lá, usar GitHub Pages (gratuito; exige conta do Leon).
- **Tom inicial:** TOM MASCULINO se preenchido, senão TOM ORIGINAL. Texto como "E (Capo 1ª casa)" vira tom E + aviso de capotraste.
- **Sem tom definido:** o app deduz pelo primeiro acorde e mostra "tom deduzido" visivelmente.
- **Sem acordes:** mostra só a letra; botões de tom ficam desativados.
- **Sustenido/bemol:** escolhidos conforme o tom (ex.: F usa Bb, não A#).
- **Último tom e velocidade usados** ficam salvos por música no celular.
- **Tabela de graus colada na letra** ("Tom - 1 2m 3m...") é detectada e escondida, já que o app mostra o campo harmônico.

## Formato da coluna CIFRA
Texto puro, fonte monoespaçada. Linha de acordes logo acima da linha da letra; o acorde fica sobre a sílaba onde entra. Partes entre colchetes.

```
[Estrofe]
D           Em
Vem, pode entrar
Bm                    G
Só não repara a bagunça que eu fiz
```

Uma linha é considerada "de acordes" quando todas as palavras dela são acordes válidos.

## Deixado para quem construir
Visual, tipografia, ícone, organização do código e testes.
