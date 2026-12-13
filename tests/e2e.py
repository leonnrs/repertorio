"""Verificação de tela com Playwright. Uso: python3 -I tests/e2e.py <pasta-do-app> <csv> [saida-screenshots]
Usa o Chromium do Playwright; para outro navegador, defina a variável CHROME com o caminho do executável."""
import json, os, sys, subprocess, tempfile, time, pathlib
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8', errors='replace')  # console do Windows

root, csv_path = sys.argv[1], sys.argv[2]
shots = pathlib.Path(sys.argv[3] if len(sys.argv) > 3 else os.path.join(tempfile.gettempdir(), 'shots')); shots.mkdir(exist_ok=True)
csv = pathlib.Path(csv_path).read_text(encoding='utf-8')
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
fails = []
def check(name, cond, detail=''):
    print(('ok   ' if cond else 'FAIL ') + name + (f' — {detail}' if detail and not cond else ''))
    if not cond: fails.append(name)

FAKE_URL = 'https://script.google.com/macros/s/FAKE/exec'
FAKE_CODE = 'codigo-de-teste-123'
def fake_script(page, csv_text):
    """Imita apps-script/repertorio.gs sobre as linhas do CSV. Devolve o estado (linhas e pedidos recebidos)."""
    import csv as csvmod, io, uuid
    rows = list(csvmod.reader(io.StringIO(csv_text)))
    st = {'cab': [h.strip() for h in rows[0]], 'linhas': rows[1:], 'pedidos': [], 'falhar': None, 'forcar': None}
    if 'CIFRA' not in st['cab']:  # a planilha real ganha a coluna CIFRA na instalação
        st['cab'].append('CIFRA'); st['linhas'] = [l + [''] for l in st['linhas']]
    def obj(l): return {h: (l[i] if i < len(l) else '') for i, h in enumerate(st['cab']) if h}
    def norm(v): return (v or '').replace('\r\n', '\n').strip()
    def handle(route):
        req = route.request
        st['pedidos'].append({'url': req.url, 'body': req.post_data})
        if st['falhar']: return route.abort()
        p = json.loads(req.post_data or '{}'); cab = st['cab']
        if p.get('codigo') != FAKE_CODE: r = {'ok': False, 'erro': 'Código inválido'}
        elif st['forcar']: r = {'ok': False, 'erro': st['forcar']}
        elif p['acao'] == 'listar': r = {'ok': True, 'cabecalho': cab, 'linhas': st['linhas'], 'lidoEm': 'agora'}
        elif p['acao'] == 'salvar':
            iid, it = cab.index('ID'), cab.index('TÍTULO DA MÚSICA')
            idx = [i for i, l in enumerate(st['linhas']) if (norm(l[iid]) == norm(p['id']) if norm(p['id']) else (not norm(l[iid]) and norm(l[it]) == norm(p['titulo'])))]
            if not idx: r = {'ok': False, 'erro': 'NAO_ENCONTRADA'}
            else:
                l = st['linhas'][idx[0]]
                atuais = {c: l[cab.index(c)] for c, v in p['campos'].items() if norm(l[cab.index(c)]) != norm(v['antes'])}
                if atuais: r = {'ok': False, 'erro': 'CONFLITO', 'atuais': atuais}
                else:
                    for c, v in p['campos'].items(): l[cab.index(c)] = v['depois']
                    if not norm(l[iid]): l[iid] = uuid.uuid4().hex[:8]
                    r = {'ok': True, 'linha': obj(l)}
        elif p['acao'] == 'criar':
            l = [p['campos'].get(h, '') for h in cab]; l[cab.index('ID')] = uuid.uuid4().hex[:8]
            st['linhas'].append(l); r = {'ok': True, 'linha': obj(l)}
        else: r = {'ok': False, 'erro': 'Ação desconhecida'}
        route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(r))
    page.route(FAKE_URL, handle)
    return st

try:
    with sync_playwright() as p:
        b = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}), args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844})
        ctx.add_init_script(f"if(!localStorage.getItem('rep.csv'))localStorage.setItem('rep.csv',{json.dumps(csv)})")
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8765/'); pg.wait_for_selector('#list li')

        # Task 6
        n_all = pg.locator('#list li').count()
        check('lista mostra as 132 músicas', n_all == 132, str(n_all))
        pg.fill('#q', 'promessa')
        titles = pg.locator('#list .t').all_inner_texts()
        check('busca "promessa" acha A TUA PROMESSA', 'A TUA PROMESSA' in titles, str(titles))
        pg.fill('#q', 'pao de misericordia')
        check('busca ignora acento', pg.locator('#list .t').all_inner_texts() == ['PÃO DE MISERICÓRDIA'])
        pg.fill('#q', '')
        pg.click('[data-theme="NOSSA SENHORA"]')
        subs = pg.locator('#list .s').all_inner_texts()
        check('chip NOSSA SENHORA filtra só o tema', subs and all(s.startswith('nossa senhora') for s in subs), str(subs[:3]))
        pg.screenshot(path=str(shots / 'lista.png'))
        pg.click('[data-theme=""]')

        # Task 7
        pg.click('text=A TUA PROMESSA'); pg.wait_for_selector('#cur')
        check('abre em D', pg.inner_text('#cur') == 'D', pg.inner_text('#cur'))
        pg.click('#up'); pg.click('#up')
        check('+½ duas vezes vai para E', pg.inner_text('#cur') == 'E', pg.inner_text('#cur'))
        est = pg.locator('.sec', has_text='Estrofe').first.locator('.ch').all_inner_texts()
        check('estrofe transposta: E F#m C#m A', est == ['E', 'F#m', 'C#m', 'A'], str(est))
        check('campo harmônico de E', pg.locator('.field b').all_inner_texts() == ['E', 'F#m', 'G#m', 'A', 'B', 'C#m', 'D#°'])
        pg.click('[data-mode="graus"]')
        dg = pg.locator('.sec', has_text='Estrofe').first.locator('.dg').all_inner_texts()
        check('modo graus: 1 2m 6m 4', dg == ['1', '2m', '6m', '4'], str(dg))
        pg.click('[data-mode="ambos"]')
        check('modo ambos mostra acorde e grau', pg.locator('.sec .both').count() > 0)
        pg.screenshot(path=str(shots / 'musica.png'))
        pg.reload(); pg.wait_for_selector('#cur')
        check('recarregar mantém E', pg.inner_text('#cur') == 'E', pg.inner_text('#cur'))
        check('tabela de graus colada não aparece', 'Tom - 1' not in pg.inner_text('#sheet'))
        pg.click('#orig')
        check('Original volta para D', pg.inner_text('#cur') == 'D')

        pg.goto('http://localhost:8765/#m-' + 'como-expedito'); pg.wait_for_selector('#cur')
        check('COMO EXPEDITO: botões de tom desativados', pg.is_disabled('#up') and pg.is_disabled('#down'))

        pg.goto('http://localhost:8765/'); pg.wait_for_selector('#list li')
        pg.fill('#q', 'lazaro'); pg.click('text=LÁZARO'); pg.wait_for_selector('#cur')
        check('LÁZARO sem tom pergunta o tom', pg.locator('.note', has_text='Em que tom').count() == 1)
        check('sugestão G pré-marcada', pg.get_attribute('[data-setkey="G"]', 'aria-pressed') == 'true')
        pg.screenshot(path=str(shots / 'pergunta-tom.png'))
        pg.click('[data-setkey="G"]')
        check('após escolher, tom G e pergunta some', pg.inner_text('#cur') == 'G' and pg.locator('.note').count() == 0)

        pg.goto('http://localhost:8765/'); pg.wait_for_selector('#list li')
        pg.fill('#q', 'pode morar'); pg.click('text=PODE MORAR AQUI'); pg.wait_for_selector('#cur')
        check('aviso de tom que não bate', pg.locator('.note', has_text='parecem estar em C').count() == 1)

        # tom original × tom de tocar: SER MAIS DO QUE TER (original F, masculino G, acordes em F)
        pg.goto('http://localhost:8765/'); pg.wait_for_selector('#list li')
        pg.fill('#q', 'ser mais do que'); pg.click('text=SER MAIS DO QUE TER'); pg.wait_for_selector('#cur')
        check('abre no tom masculino G', pg.inner_text('#cur') == 'G', pg.inner_text('#cur'))
        check('campo harmônico do masculino', pg.locator('.field b').all_inner_texts() == ['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#°'], str(pg.locator('.field b').all_inner_texts()))
        check('mostra Original: F · tocando em G', 'Original: F · tocando em G' in pg.inner_text('.meta'), pg.inner_text('.meta'))
        check('acordes em F tocados em G (F vira G)', 'Bb' not in pg.inner_text('#sheet') and 'C' in pg.locator('.sec .ch').all_inner_texts(), str(pg.locator('.sec .ch').all_inner_texts()[:6]))
        pg.click('#up'); cur2 = pg.inner_text('#cur')
        check('+½: campo harmônico acompanha o tom novo', cur2 != 'G' and pg.locator('.field b').first.inner_text() == cur2 and ('tocando em ' + cur2) in pg.inner_text('.meta'), cur2)
        pg.click('#orig')

        # Task 8
        pg.goto('http://localhost:8765/'); pg.wait_for_selector('#list li')
        pg.fill('#q', 'baú'); pg.click('text=BAÚ DE MADEIRA'); pg.wait_for_selector('#play')
        while int(pg.inner_text('#speed')) < 5: pg.click('#faster')
        while int(pg.inner_text('#speed')) > 5: pg.click('#slower')
        y0 = pg.evaluate('scrollY'); pg.click('#play'); pg.wait_for_timeout(2000)
        y1 = pg.evaluate('scrollY')
        check('velocidade 5 por 2 s rola ~80 px', 60 <= y1 - y0 <= 100, str(y1 - y0))
        pg.click('#sheet'); pg.wait_for_timeout(500); y2 = pg.evaluate('scrollY'); pg.wait_for_timeout(700)
        check('tocar na letra pausa', pg.evaluate('scrollY') == y2 and pg.inner_text('#play') == 'Rolar')
        check('velocidade fica salva', json.loads(pg.evaluate("localStorage.getItem('rep.pref.09a4a3f4')") or '{}').get('speed') == 5)

        # Task 9
        pg.goto('http://localhost:8765/'); pg.wait_for_selector('#list li')
        pg.evaluate("Promise.race([navigator.serviceWorker.ready.then(()=>1),new Promise(r=>setTimeout(()=>r(0),3000))])"); pg.wait_for_timeout(800)
        pg.reload(); pg.wait_for_selector('#list li')
        ctx.set_offline(True)
        try:
            pg.reload(); pg.wait_for_selector('#list li', timeout=5000); ok_off = True
        except Exception: ok_off = False
        check('sem internet: app abre e mostra a lista', ok_off)
        if ok_off:
            pg.fill('#q', 'promessa'); pg.click('text=A TUA PROMESSA')
            try: pg.wait_for_selector('#cur', timeout=3000); opened = True
            except Exception: opened = False
            check('sem internet: abre a música', opened)
        ctx.set_offline(False)
        man = pg.evaluate("fetch('manifest.webmanifest').then(r=>r.json())")
        check('manifest: standalone e ícones 192/512', man['display'] == 'standalone' and {i['sizes'] for i in man['icons']} == {'192x192', '512x512'})

        # link da planilha
        ctx2 = b.new_context(viewport={'width': 390, 'height': 844}); pg2 = ctx2.new_page()
        pg2.on('pageerror', lambda e: errs.append(str(e)))
        pg2.goto('http://localhost:8765/'); pg2.wait_for_selector('#setup')
        check('sem conexão: pede endereço do script e código', pg2.locator('#surl').count() == 1 and pg2.get_attribute('#scode', 'type') == 'password')
        check('sem conexão: link CSV continua como opção', pg2.locator('#url').count() == 1)
        pg2.click('summary'); pg2.fill('#url', 'https://docs.google.com/spreadsheets/d/123/edit'); pg2.click('#csvform button')
        check('link de edição é recusado', 'não é o link CSV' in pg2.inner_text('#err'))
        check('link não fica salvo no código', 'docs.google.com/spreadsheets/d/e/2PACX' not in open(root + '/app.js', encoding='utf-8').read())
        ctx2.close()

        # conectar pelo script
        ctx3 = b.new_context(viewport={'width': 390, 'height': 844}); pg3 = ctx3.new_page()
        pg3.on('pageerror', lambda e: errs.append(str(e)))
        fake = fake_script(pg3, csv)
        pg3.goto('http://localhost:8765/'); pg3.wait_for_selector('#setup')
        pg3.fill('#surl', 'https://exemplo.com/exec'); pg3.fill('#scode', FAKE_CODE); pg3.click('#connect')
        check('endereço fora do formato é recusado', 'endereço' in pg3.inner_text('#err').lower(), pg3.inner_text('#err'))
        pg3.fill('#surl', FAKE_URL); pg3.fill('#scode', 'errado'); pg3.click('#connect')
        pg3.wait_for_function("document.getElementById('err').textContent.length > 0")
        check('código errado: "Código inválido"', 'Código inválido' in pg3.inner_text('#err'), pg3.inner_text('#err'))
        check('código errado não fica salvo', pg3.evaluate("localStorage.getItem('rep.script.codigo')") is None)
        pg3.fill('#scode', FAKE_CODE); pg3.click('#connect'); pg3.wait_for_selector('#list li')
        check('código certo: lista com 132 músicas', pg3.locator('#list li').count() == 132, str(pg3.locator('#list li').count()))
        check('nenhum pedido tem o código na URL', fake['pedidos'] and all(FAKE_CODE not in q['url'] for q in fake['pedidos']))
        check('botão "Trocar conexão"', pg3.locator('#relink', has_text='Trocar conexão').count() == 1)
        fake['falhar'] = True; pg3.reload(); pg3.wait_for_selector('#list li')
        check('script fora do ar: usa as linhas salvas', pg3.locator('#list li').count() == 132)
        fake['falhar'] = None

        # formulário de edição (mesmo contexto, já conectado)
        def pedidos(acao): return [json.loads(q['body']) for q in fake['pedidos'] if json.loads(q['body'] or '{}').get('acao') == acao]
        def abrir_edicao(titulo, busca):
            pg3.goto('http://localhost:8765/'); pg3.wait_for_selector('#list li')
            pg3.fill('#q', busca); pg3.click(f'text={titulo}'); pg3.wait_for_selector('#edit'); pg3.click('#edit'); pg3.wait_for_selector('#form')
        def secao(nome):
            d = pg3.locator('details.sec-form', has=pg3.locator('summary', has_text=nome))
            if d.get_attribute('open') is None: d.locator('summary').click()
        def esperar_status(): pg3.wait_for_function("(document.getElementById('fstatus')?.textContent || '').length > 0 && !document.getElementById('fstatus').textContent.includes('Salvando')")
        abrir_edicao('A TUA PROMESSA', 'promessa')
        check('formulário: título preenchido', pg3.input_value('[data-col="TÍTULO DA MÚSICA"]') == 'A TUA PROMESSA')
        secao('Ritmo'); pg3.fill('[data-col="BPM"]', '130'); pg3.click('#save'); esperar_status()
        check('salvar mostra "Salvo"', pg3.inner_text('#fstatus') == 'Salvo', pg3.inner_text('#fstatus'))
        sv = pedidos('salvar')
        check('salvar manda só o BPM, com o valor antigo', sv and sv[-1]['campos'] == {'BPM': {'antes': '123', 'depois': '130'}}, str(sv[-1]['campos'] if sv else None))
        pg3.click('#fback'); pg3.wait_for_selector('#cur')
        check('a música mostra o BPM novo sem Atualizar', '130 BPM' in pg3.inner_text('.meta'), pg3.inner_text('.meta'))

        # conflito: a planilha mudou por fora
        cab = fake['cab']; linha = next(l for l in fake['linhas'] if l[cab.index('TÍTULO DA MÚSICA')] == 'A TUA PROMESSA')
        linha[cab.index('BPM')] = '140'
        pg3.click('#edit'); pg3.wait_for_selector('#form'); secao('Ritmo'); pg3.fill('[data-col="BPM"]', '135'); pg3.click('#save')
        pg3.wait_for_selector('.conflict')
        txt = pg3.inner_text('.conflict')
        check('conflito mostra as duas versões', 'Na planilha agora' in txt and '140' in txt and 'Sua versão' in txt and '135' in txt, txt)
        pg3.click('text=Ficar com a minha'); esperar_status()
        check('"Ficar com a minha" grava', linha[cab.index('BPM')] == '135' and pg3.inner_text('#fstatus') == 'Salvo', linha[cab.index('BPM')])

        # sem internet ao salvar: rascunho fica
        fake['falhar'] = True
        pg3.fill('[data-col="BPM"]', '150'); pg3.click('#save'); esperar_status()
        check('sem internet: nada gravado, rascunho guardado', 'Sem internet — nada foi gravado. O rascunho fica guardado neste aparelho.' in pg3.inner_text('#fstatus'), pg3.inner_text('#fstatus'))
        fake['falhar'] = None
        pg3.reload(); pg3.wait_for_selector('#form')
        check('recarregar oferece o rascunho', pg3.locator('.draft', has_text='Você tem um rascunho de').count() == 1)
        pg3.click('#draft-keep'); secao('Ritmo')
        check('continuar o rascunho traz o BPM 150', pg3.input_value('[data-col="BPM"]') == '150', pg3.input_value('[data-col="BPM"]'))
        pg3.click('#save'); esperar_status()
        check('rascunho salvo some', pg3.evaluate("Object.keys(localStorage).filter(k => k.startsWith('rep.draft.')).length") == 0)

        # digitar e recarregar sem salvar
        secao('Música'); pg3.fill('[data-col="AUTOR"]', 'Autor de teste'); pg3.reload(); pg3.wait_for_selector('#form')
        check('digitar sem salvar também guarda rascunho', pg3.locator('.draft').count() == 1)
        pg3.click('#draft-drop')
        check('descartar o rascunho volta ao valor da planilha', pg3.locator('.draft').count() == 0 and pg3.input_value('[data-col="AUTOR"]') != 'Autor de teste')

        # sair com alterações
        pg3.fill('[data-col="AUTOR"]', 'Outro'); pg3.click('#fback')
        check('sair com alterações pergunta', pg3.locator('.discard', has_text='Descartar alterações?').count() == 1)
        pg3.click('#discard-yes'); pg3.wait_for_selector('#cur')

        # texto grande: recusado sem pedido
        pg3.click('#edit'); pg3.wait_for_selector('#form'); secao('Letra')
        n0 = len(fake['pedidos'])
        pg3.fill('[data-col="LETRA"]', 'x' * 50001); pg3.click('#save'); esperar_status()
        check('letra acima de 50.000 recusada sem pedido', 'passa do limite de uma célula (50.000 caracteres)' in pg3.inner_text('#fstatus') and len(fake['pedidos']) == n0, pg3.inner_text('#fstatus'))
        pg3.click('#fback'); pg3.click('#discard-yes'); pg3.wait_for_selector('#cur')

        # título duplicado (erro do script)
        pg3.click('#edit'); pg3.wait_for_selector('#form'); secao('Ritmo'); pg3.fill('[data-col="BPM"]', '99')
        fake['forcar'] = 'TITULO_DUPLICADO'; pg3.click('#save'); esperar_status(); fake['forcar'] = None
        check('título duplicado mostra a mensagem', 'Há mais de uma música com este título e sem ID na planilha.' in pg3.inner_text('#fstatus'), pg3.inner_text('#fstatus'))
        pg3.click('#fback'); pg3.click('#discard-yes'); pg3.wait_for_selector('#cur')

        # música nova
        pg3.goto('http://localhost:8765/'); pg3.wait_for_selector('#list li'); pg3.click('#new'); pg3.wait_for_selector('#form')
        pg3.click('#save'); esperar_status()
        check('título vazio impede salvar', 'título' in pg3.inner_text('#fstatus').lower() and not pedidos('criar'))
        pg3.fill('[data-col="TÍTULO DA MÚSICA"]', 'MÚSICA NOVA DE TESTE'); secao('Ritmo'); pg3.fill('[data-col="COMPASSO"]', '6/8')
        pg3.click('#save'); esperar_status()
        cr = pedidos('criar')
        check('nova música: pedido criar com título e compasso', cr and cr[-1]['campos'].get('TÍTULO DA MÚSICA') == 'MÚSICA NOVA DE TESTE' and cr[-1]['campos'].get('COMPASSO') == '6/8', str(cr[-1] if cr else None))
        pg3.goto('http://localhost:8765/'); pg3.wait_for_selector('#list li'); pg3.fill('#q', 'nova de teste')
        check('nova música aparece na lista', pg3.locator('#list .t').all_inner_texts() == ['MÚSICA NOVA DE TESTE'])

        # editor de cifra (pincel)
        abrir_edicao('A TUA PROMESSA', 'promessa'); secao('Cifra'); pg3.wait_for_selector('.ce')
        sy = lambda texto, i: pg3.locator(f'.ce .ln[data-text="{texto}"] .sy').nth(i)
        check('cifra vazia começa pelas partes da LETRA', pg3.locator('.ce .ce-sec', has_text='Estrofe (2x) (Dedilhado)').count() == 1 and pg3.locator('.ce .ln[data-text="Vem, pode entrar"]').count() == 1)
        check('intro sem letra vira linha de acordes', pg3.locator('.ce .chline').first.inner_text().split() [:3] == ['Bm', 'D', 'G'], pg3.locator('.ce .chline').first.inner_text())
        check('legenda do tom original', 'Acordes no tom original: D' in pg3.inner_text('.ce-pal'), pg3.inner_text('.ce-pal'))
        sy('Vem, pode entrar', 0).click()
        check('sequência da estrofe na paleta', 'Sequência: D Em Bm G' in pg3.inner_text('.ce-seq') and 'próximo: Em' in pg3.inner_text('.ce-seq'), pg3.inner_text('.ce-seq'))
        sy('Vem, pode entrar', 1).click(); sy('Vem, pode entrar', 3).click()
        check('três toques aplicam D, Em, Bm', [sy('Vem, pode entrar', i).locator('.c').inner_text() for i in (0, 1, 3)] == ['D', 'Em', 'Bm'])
        pg3.click('.ce-pal >> text=Borracha'); sy('Vem, pode entrar', 1).click()
        check('borracha tira o acorde', sy('Vem, pode entrar', 1).locator('.c').inner_text().strip() == '')
        pg3.click('.ce-pal >> text=Outro…'); pg3.click('.ce-other [data-root="D"]')
        check('"Outro…": tocar na nota já escolhe o acorde, sem botão Usar', pg3.locator('.ce-other .use').count() == 0 and 'D' == pg3.inner_text('.ce-pal .hint b'), pg3.inner_text('.ce-pal'))
        pg3.select_option('.ce-other select', 'F#'); sy('Vem, pode entrar', 4).click()
        check('"Outro…" aplica D/F#', sy('Vem, pode entrar', 4).locator('.c').inner_text() == 'D/F#')
        check('barra só com o campo harmônico e "Outro…"', pg3.locator('.ce-pal [data-chord]').evaluate_all('bs => bs.map(b => b.dataset.chord)') == ['D', 'Em', 'F#m', 'G', 'A', 'Bm', 'C#°'] and pg3.locator('.ce-pal [data-other]').count() == 1 and pg3.locator('.ce-other').count() == 0, pg3.inner_text('.ce-pal'))
        sy('Vem, pode entrar', 2).click()
        check('acorde do "Outro…" continua escolhido para o próximo toque', sy('Vem, pode entrar', 2).locator('.c').inner_text() == 'D/F#')
        sy('Vem, pode entrar', 2).click()
        check('tocar de novo com o mesmo acorde tira', sy('Vem, pode entrar', 2).locator('.c').inner_text().strip() == '')
        pg3.locator('.ce .ce-sec').first.scroll_into_view_if_needed(); pg3.evaluate('window.scrollTo(0, document.querySelector(".ce-sheet").getBoundingClientRect().top + window.scrollY - 10)')
        box = pg3.locator('.ce-pal').bounding_box(); vh = pg3.viewport_size['height']
        check('barra de acordes visível no rodapé com a letra no alto', box and box['y'] + box['height'] <= vh + 1 and box['y'] < vh and box['height'] <= vh * 0.35, str(box))
        pg3.screenshot(path=str(shots / 'cifra.png'))
        pg3.click('#save'); esperar_status()
        sv = pedidos('salvar')[-1]['campos']
        esperado = '[Intro]\nBm  D  G\n\n[Estrofe (2x) (Dedilhado)]\nD         Bm D/F#\nVem, pode entrar\n'
        check('salvar envia CIFRA com acordes nas colunas', list(sv) == ['CIFRA'] and sv['CIFRA']['depois'].startswith(esperado), repr(sv.get('CIFRA', {}).get('depois', '')[:120]))
        check('LETRA não é tocada', 'LETRA' not in sv)
        pg3.click('#fback'); pg3.wait_for_selector('#cur')
        check('música passa a mostrar a CIFRA', 'D/F#' in pg3.inner_text('#sheet') and 'Tom - 1' not in pg3.inner_text('#sheet'))
        pg3.click('#edit'); pg3.wait_for_selector('#form'); secao('Cifra'); pg3.wait_for_selector('.ce')
        check('reabrir: editor lê a CIFRA gravada', sy('Vem, pode entrar', 4).locator('.c').inner_text() == 'D/F#')
        pg3.click('.ce-tabs >> text=Letra')
        ta = pg3.locator('.ce textarea'); ta.fill(ta.input_value().replace('Vem, pode entrar', 'Vem, pode logo entrar'))
        pg3.click('.ce-tabs >> text=Acordes')
        check('editar a letra mantém o acorde na sílaba', pg3.locator('.ce .ln[data-text="Vem, pode logo entrar"] .sy', has_text='trar').locator('.c').inner_text() == 'D/F#')
        pg3.click('#fback'); pg3.click('#discard-yes'); pg3.wait_for_selector('#cur')

        # corrigir acordes: PODE MORAR AQUI (original D, acordes em C)
        def abrir(titulo, busca):
            pg3.goto('http://localhost:8765/'); pg3.wait_for_selector('#list li'); pg3.fill('#q', busca); pg3.click(f'text={titulo}'); pg3.wait_for_selector('#cur')
        def esperar_sstatus(): pg3.wait_for_function("(document.getElementById('sstatus')?.textContent || '').length > 0 && !document.getElementById('sstatus').textContent.includes('Salvando')")
        abrir('PODE MORAR AQUI', 'pode morar')
        check('aviso oferece transpor para o tom original', pg3.locator('.note', has_text='Os acordes parecem estar em C, mas o tom original é D. Transpor os acordes para D?').count() == 1)
        pg3.click('#fixchords'); esperar_sstatus()
        sv = pedidos('salvar')[-1]['campos']
        linha = next(l for l in fake['linhas'] if l[cab.index('TÍTULO DA MÚSICA')] == 'PODE MORAR AQUI')
        check('corrigir envia LETRA transposta, sem TOM ORIGINAL', list(sv) == ['LETRA'] and sv['LETRA']['antes'] != sv['LETRA']['depois'], str(list(sv)))
        check('LETRA gravada com acordes em D', ' D ' in linha[cab.index('LETRA')] or ' D\n' in linha[cab.index('LETRA')])
        check('depois de corrigir, o aviso some', pg3.locator('.note', has_text='parecem estar').count() == 0)
        check('faixa do campo harmônico é a do tom de tocar (D)', pg3.locator('.field b').first.inner_text() == pg3.inner_text('#cur') == 'D', pg3.inner_text('#cur'))

        # corrigir acordes pela seção Tons do formulário: ELE VEM (original F, acordes em E)
        abrir_edicao('ELE VEM', 'ele vem'); secao('Tons')
        check('seção Tons oferece transpor', pg3.locator('.form .note', has_text='Os acordes parecem estar em E, mas o tom original é F.').count() == 1)
        letra0 = pg3.input_value('[data-col="LETRA"]'); pg3.click('#fix-in-form')
        check('transpor no formulário muda a LETRA no campo', pg3.input_value('[data-col="LETRA"]') != letra0)
        pg3.click('#save'); esperar_status()
        sv = pedidos('salvar')[-1]['campos']
        check('salvar envia a LETRA transposta, TOM ORIGINAL igual', 'LETRA' in sv and 'TOM ORIGINAL' not in sv, str(list(sv)))
        pg3.click('#fback'); pg3.wait_for_selector('#cur')

        # tocar sempre em: A TUA PROMESSA +½ duas vezes
        abrir('A TUA PROMESSA', 'promessa')
        check('sem botão "Tocar sempre" no tom salvo', pg3.locator('#always').count() == 0)
        pg3.click('#up'); pg3.click('#up')
        check('aparece "Tocar sempre em E"', pg3.inner_text('#always') == 'Tocar sempre em E', pg3.inner_text('#always') if pg3.locator('#always').count() else 'sem botão')
        pg3.click('#always'); esperar_sstatus()
        sv = pedidos('salvar')[-1]['campos']
        check('pedido TOM MASCULINO vazio → E', sv == {'TOM MASCULINO': {'antes': '', 'depois': 'E'}}, str(sv))
        pg3.reload(); pg3.wait_for_selector('#cur')
        check('recarregar abre em E com faixa de E', pg3.inner_text('#cur') == 'E' and pg3.locator('.field b').first.inner_text() == 'E')
        check('mostra Original: D · tocando em E', 'Original: D · tocando em E' in pg3.inner_text('.meta'), pg3.inner_text('.meta'))
        check('ajuste local zerado (sem botão)', pg3.locator('#always').count() == 0)
        ctx3.close()

        check('sem erros de script', not errs, str(errs))

        # servidor entrega um arquivo vazio (aconteceu com o GitHub Pages): não fica "Carregando" para sempre
        ctx4 = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        ctx4.add_init_script(f"if(!localStorage.getItem('rep.csv'))localStorage.setItem('rep.csv',{json.dumps(csv)})")
        vazio = {'on': True}
        def talvez_vazio(route):
            if vazio['on']: return route.fulfill(status=200, content_type='application/javascript', body='')
            return route.continue_()
        ctx4.route('**/lib/edit.js', talvez_vazio)
        pg4 = ctx4.new_page(); pg4.goto('http://localhost:8765/')
        try: pg4.wait_for_selector('#retry', timeout=15000); apareceu = True
        except Exception: apareceu = False
        check('arquivo vazio: mostra "Tentar de novo" em vez de carregar para sempre', apareceu, pg4.inner_text('#app'))
        if apareceu:
            vazio['on'] = False; pg4.click('#retry')
            try: pg4.wait_for_selector('#list li', timeout=10000); abriu = True
            except Exception: abriu = False
            check('"Tentar de novo" abre o app quando o arquivo chega inteiro', abriu)
        ctx4.close()
        b.close()
finally:
    srv.terminate()
print('FALHAS:', len(fails))
sys.exit(1 if fails else 0)
