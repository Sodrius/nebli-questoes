#!/usr/bin/env python3
"""Reextrai as provas da UC03 direto dos PDFs, usando a cor do texto.

Nos PDFs oficiais a resposta está em vermelho, os critérios em azul (2025) e o
enunciado em preto/cinza. O extrator antigo cortava por tamanho e partia palavras.

Cada trecho vira uma lista de blocos, na ordem da página:
  {"t": "p", "x": texto} | {"t": "tab", "l": [[células]]} | {"t": "img", "f": arquivo}

Uso: python3 scripts/extrair_provas.py            (grava provas-v2.json e as figuras)
     python3 scripts/extrair_provas.py --conferir (só o relatório)
"""
import collections, io, json, re, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import pymupdf
from PIL import Image, ImageChops

NEBLI = Path.home() / 'Downloads/MEGA PASTA/NEBLI'
CACHE = NEBLI / '.cache/fontes/UC03'
UC03 = NEBLI / 'referencias-externas/uc03'
SAIDA = UC03 / 'provas-v2.json'
IMGS = Path(__file__).resolve().parent.parent / 'public/provas-img-v2'

ITEM = re.compile(r'^\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*(?=[\(\-–—]|[A-Z]{2}\b|\s+\S)')
CASO = re.compile(r'^\s*(?:caso(?:\s+cl[ií]nico)?|quest[ãa]o|situa[çc][ãa]o(?:\s+cl[ií]nica)?)\s*(?:n[ºo°]?\s*)?(\d{1,2})\b', re.I)
OPCAO = re.compile(r'^\s*(?:[a-hA-H]\s*[\)\.]|[A-E]\s+[–-]\s|[IVX]+\s*[\)\.\-–]|[•\-–▪·o]\s|\(\s*\)|\d{1,2}\s*\))\s*\S')
ALT = re.compile(r'^\s*\(?([a-eA-E])\s*(?:[\.\)]|\s[–-]\s)\s*(?=\S)')          # alternativa de questão objetiva
TESTE = re.compile(r'^\s*(\d{1,2})\s*[-–]\s*(?=\((?:PT|IM|MB|RD|BM|BQ)\)\s*[-–]\s*\d)')   # "4 - (MB) – 0,125 pontos – …"
INDEP = re.compile(r'^\s*([A-Z ]+~ Respostas de quest|QUEST[ÕO]ES INDEPENDENTES|DISSERTATIVAS\s*$|RESPONDA AOS TESTES)')
ABRE = re.compile(r'^\s*(\d{1,2})\s*\((?:PT|IM|MB|RD|BM|BQ)\)\s*[-–]\s*\(ENUNCIADO PARA')
MOBILIA = re.compile(r'^\s*(NOME\s*:|UC\s?3\s*[-–].*(Prova|Pág)|.*Prova\s+P?\d.*Pág|Pág(ina)?\.?\s*\d+|N[ºo°]\s*USP|TURMA\s*:|_{6,}|UC3 — Princ[íi]pios|Faculdade de Medicina da USP ·|Prova \d \(P\d\) — |NOTA GERAL)', re.I)


def catalogo():
    pdfs = {}
    for p in sorted(CACHE.glob('*.pdf')):
        nome = p.name.split('-', 1)[-1]
        a, pr = re.search(r'(20[0-2]\d)', nome), re.search(r'\bP\s?([1-4])\b', nome, re.I)
        if not a or not pr or re.search(r'apostila|resumo|monitoria|guia|grand|flash|e-?book|material', nome, re.I):
            continue
        sub = 'sub' if re.search(r'sub', nome, re.I) else ''
        pdfs[(int(a.group(1)), 'P' + pr.group(1) + sub)] = p
    return pdfs


def papel_da_cor(c):
    r, g, b = c >> 16 & 255, c >> 8 & 255, c & 255
    if r > 180 and g < 90 and b < 90:
        return 'resp'
    if b > 130 and b > r + 50:
        return 'crit'
    if g > 95 and g > b + 25 and g >= r:       # verde: observação do gabarito (2015)
        return 'resp'
    return 'texto'


def limpar(s):
    s = re.sub(r'[\uf000-\uf8ff]', '•', s)
    s = s.replace('\u00ad', '').replace('\xa0', ' ').replace('\u200b', '')
    s = re.sub(r'[\x00-\x08\x0b-\x1f]', '', s)
    return s


def linhas_da_pagina(pg):
    """Linhas visuais: junta os pedaços que estão na mesma altura."""
    brutas = []
    amarelos = [pymupdf.Rect(d['rect']) for d in pg.get_drawings()
                if d.get('fill') and d['fill'][0] > .8 and d['fill'][1] > .8 and d['fill'][2] < .6]
    for b in pg.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            spans = [s for s in l['spans'] if s['color'] != 0xffffff]
            texto = limpar(''.join(s['text'] for s in spans))
            peso, negrito, n = collections.Counter(), 0, 0
            for s in spans:
                k = len(s['text'].strip())
                peso[papel_da_cor(s['color'])] += k
                negrito += k if (s['flags'] & 16 or 'bold' in s['font'].lower()) else 0
                n += k
            caixa = pymupdf.Rect(l['bbox'])
            marca = any((caixa & a).get_area() > .3 * caixa.get_area() for a in amarelos)
            brutas.append({'marca': marca, 'x0': l['bbox'][0], 'x1': l['bbox'][2], 'y': l['bbox'][1], 'y1': l['bbox'][3],
                           'texto': texto, 'papel': peso.most_common(1)[0][0] if n else None,
                           'negrito': n > 0 and negrito / n > 0.6, 'n': n})
    brutas.sort(key=lambda l: (round(l['y1']), l['x0']))
    juntas = []
    for l in brutas:
        u = juntas[-1] if juntas else None
        if u and abs(u['y1'] - l['y1']) < 4 and l['x0'] >= u['x1'] - 3 and l['n'] and u['n'] and u['papel'] == l['papel'] and not ALT.match(l['texto']):
            u['texto'] = u['texto'].rstrip() + ' ' + l['texto'].lstrip()
            u['x1'] = l['x1']; u['n'] += l['n']
        else:
            juntas.append(dict(l))
    return juntas


def figuras(doc, pg):
    saida, vistos = [], set()
    for info in pg.get_images(full=True):
        xref = info[0]
        if xref in vistos:
            continue
        vistos.add(xref)
        for r in pg.get_image_rects(xref):
            r = r & pg.rect
            if r.width < 70 or r.height < 55 or r.width * r.height < 6500:
                continue
            saida.append(r)
    # figuras coladas uma na outra (com setas por cima) são uma só
    mudou = True
    while mudou:
        mudou = False
        for i in range(len(saida)):
            for j in range(i + 1, len(saida)):
                inter = saida[i] & saida[j]
                if not inter.is_empty and inter.width * inter.height > 0.3 * min(
                        saida[i].width * saida[i].height, saida[j].width * saida[j].height):
                    saida[i] = saida[i] | saida[j]; saida.pop(j); mudou = True; break
            if mudou:
                break
    return saida


def fluxo(doc):
    """Sequência de elementos da prova inteira, sem cabeçalho nem rodapé."""
    paginas = [linhas_da_pagina(pg) for pg in doc]
    rep = collections.Counter()
    for pg, ls in zip(doc, paginas):
        for t in {re.sub(r'\d+|\s+', '', l['texto']) for l in ls
                  if l['n'] and (l['y'] < 95 or l['y'] > pg.rect.height - 95)}:
            rep[t] += 1
    corte = max(3, len(doc) * 0.45)
    for np, (pg, ls) in enumerate(zip(doc, paginas)):
        h = pg.rect.height
        elems = []
        tabelas = []
        try:
            for t in pg.find_tables().tables:
                linhas = [[re.sub(r'\s+', ' ', limpar(c or '')).strip() for c in lin] for lin in t.extract()]
                linhas = [l for l in linhas if any(l)]
                if len(linhas) < 2 or max(sum(bool(c) for c in l) for l in linhas) < 2:
                    continue
                if max(len(c) for l in linhas for c in l) > 420:
                    continue
                tabelas.append((pymupdf.Rect(t.bbox), linhas))
        except Exception:
            pass
        figs = figuras(doc, pg)
        # Texto por cima do recorte: o corrido sai sempre; o vermelho (resposta) sai da figura
        # da pergunta e fica só na versão que acompanha o gabarito.
        def dentro(l):
            return any(pymupdf.Rect(l['x0'], l['y'], l['x1'], l['y1']).intersects(r) for r in figs)

        def apagar(quais):
            for l in quais:
                pg.add_redact_annot(pymupdf.Rect(l['x0'], l['y'], l['x1'], l['y1']), fill=False)
            if quais:
                pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)

        apagar([l for l in ls if l['n'] >= 40 and dentro(l)])
        vermelhos = [l for l in ls if 0 < l['n'] < 40 and l['papel'] in ('resp', 'crit') and dentro(l)]
        com_resp = {}
        for i, r in enumerate(figs):
            if any(pymupdf.Rect(l['x0'], l['y'], l['x1'], l['y1']).intersects(r) for l in vermelhos):
                com_resp[i] = pg.get_pixmap(clip=r, dpi=190).tobytes('png')
        apagar(vermelhos)
        for l in ls:
            borda = l['y'] < 95 or l['y'] > h - 95
            if l['n'] and (MOBILIA.match(l['texto']) or (borda and rep[re.sub(r'\d+|\s+', '', l['texto'])] >= corte)):
                continue
            meio = pymupdf.Point((l['x0'] + l['x1']) / 2, (l['y'] + l['y1']) / 2)
            dona = next((k for k, t in enumerate(tabelas) if meio in t[0]), None)
            if dona is not None:
                tabelas[dona] = tabelas[dona] + ((l['papel'],),) if len(tabelas[dona]) == 2 else tabelas[dona]
                continue
            if any(meio in r for r in figs) and l['n'] < 40 and not ITEM.match(l['texto']):
                continue                                   # rótulo dentro da figura: já sai na imagem
            elems.append(dict(l, tipo='linha', pag=np, larg=pg.rect.width))
        for t in tabelas:
            papel = next((p for tup in t[2:] for p in tup if p), 'texto')
            elems.append({'tipo': 'tab', 'y': t[0].y0, 'y1': t[0].y1, 'x0': t[0].x0, 'linhas': t[1], 'papel': papel, 'pag': np})
        for i, r in enumerate(figs):
            elems.append({'tipo': 'img', 'comresp': com_resp.get(i), 'y': r.y0, 'y1': r.y1, 'x0': r.x0, 'rect': r, 'papel': None, 'pag': np})
        elems.sort(key=lambda e: (e['y1'] if e['tipo'] == 'linha' else e['y'], e['x0']))
        yield from elems


def salvar(png, nome):
    im = Image.open(io.BytesIO(png)).convert('RGB')
    caixa = ImageChops.difference(im, Image.new('RGB', im.size, 'white')).convert('L').point(lambda v: 255 if v > 12 else 0).getbbox()
    if caixa:
        im = im.crop((max(0, caixa[0] - 8), max(0, caixa[1] - 8), min(im.width, caixa[2] + 8), min(im.height, caixa[3] + 8)))
    if im.width > 1300:
        im = im.resize((1300, round(im.height * 1300 / im.width)), Image.LANCZOS)
    im.save(IMGS / nome, 'WEBP', quality=84, method=4)


class Trecho:
    """Junta linhas em parágrafos."""
    def __init__(self):
        self.blocos, self.aberto, self.ult = [], False, None

    def linha(self, l):
        if not l['n']:
            self.aberto = False
            return
        t = re.sub(r'\s+', ' ', l['texto']).strip()
        novo = not self.aberto or OPCAO.match(l['texto'])
        if self.ult and not novo and self.blocos[-1]['t'] == 'p':
            ant = self.blocos[-1]['x']
            recuo = l['x0'] - self.ult['x0'] > 18
            curta = self.ult['x1'] < l['larg'] * 0.72
            if re.search(r'[.:;?!]$', ant) and (recuo or curta):
                novo = True
        if novo or not self.blocos or self.blocos[-1]['t'] != 'p':
            # linha em branco no meio de uma frase é quebra de página, não parágrafo
            if self.blocos and self.blocos[-1]['t'] == 'p' and not OPCAO.match(l['texto']) \
                    and re.search(r'[a-zà-ú,\-]$', self.blocos[-1]['x']) and re.match(r'[a-zà-ú(]', t):
                self._cola(t)
            else:
                self.blocos.append({'t': 'p', 'x': t, **({'certa': True} if l.get('certa') else {})})
        else:
            self._cola(t)
        self.aberto, self.ult = True, l

    def _cola(self, t):
        a = self.blocos[-1]['x']
        self.blocos[-1]['x'] = a + t if re.search(r'\w-$', a) else a + ' ' + t

    def outro(self, b):
        self.blocos.append(b); self.aberto = False

    def texto(self):
        return '\n'.join(b['x'] for b in self.blocos if b['t'] == 'p')


FOLHA = re.compile(r'\(\s*utilizar (também|apenas)|^\s*Folha\s*\d+\b|FOLHA DE RESPOSTA|RASCUNHO', re.I)
VAZIO = re.compile(r'^\W*(coment[áa]rios?|resposta|R)?\W*(X{2,}|XX+)?\W*$', re.I)


def arruma(blocos):
    for i, b in enumerate(blocos):                         # folhas de resposta no fim da prova
        if b['t'] == 'p' and FOLHA.search(b['x']):
            antes = FOLHA.split(b['x'])[0]
            m = re.search(r'\s*(Folha\s*\d+\s*)?Quest(ões|ão)\s+\d+\.\d+.*$', antes, re.I | re.S)
            b['x'] = antes[:m.start()] if m else antes
            blocos = blocos[:i + 1]
            break
    blocos = [b for b in blocos if b['t'] != 'p' or not (VAZIO.match(b['x']) or re.match(r'^crit[ée]rios? de corre[çc][ãa]o\s*\([^)]*\)\s*:?$', b['x'], re.I)
              or 'Sugestões Iniciais' in b['x'])]
    for b in blocos:
        if b['t'] == 'p':
            x = re.sub(r'\s+([,.;:?!])(?!\d)', r'\1', b['x'])
            x = re.sub(r'([a-zà-ú]{3})\s+-([a-zà-ú]{2,})', r'\1-\2', x)
            b['x'] = re.sub(r' {2,}', ' ', x).strip()
    return [b for b in blocos if b['t'] != 'p' or re.search(r'\w', b['x'])]


def objetiva(enun):
    """Separa as alternativas quando a questão é mesmo de marcar (4 ou 5 opções seguidas, sem perguntas dentro)."""
    pos = [i for i, b in enumerate(enun) if b['t'] == 'p' and ALT.match(b['x'])]
    letras = [ALT.match(enun[i]['x']).group(1).lower() for i in pos]
    ini = next((k for k in range(len(letras)) if letras[k:k + 4] == list('abcd')), None)
    if ini is None:
        return enun, None
    grupo = pos[ini:ini + 5] if letras[ini:ini + 5] == list('abcde') else pos[ini:ini + 4]
    textos = [enun[i]['x'][ALT.match(enun[i]['x']).end():].strip() for i in grupo]
    if any(t.endswith('?') or re.search(r'\d ?pontos?|^\(\s*[VF ]*\s*\)|\( ?[A-F]( ou [A-F])? ?\)|^(explique|descreva|cite|qual|como|justifique)\b', t, re.I) for t in textos):
        return enun, None
    certas = ['abcde'[k] for k, i in enumerate(grupo) if enun[i].get('certa')]
    return [b for i, b in enumerate(enun) if i not in grupo], {'alternativas': textos, 'certas': certas}


PADRAO_2026 = re.compile(r'Observação \(avaliação semântica\).*?(consagradas\.|$)', re.S)


def criterios_2026(s):
    """Critérios em faixas ("0,40 → …") ou por componente ("Coleta → 0,20: …"). O valor vai para o fim."""
    s = PADRAO_2026.sub('', s)
    s = re.sub(r'CRITÉRIOS DE CORREÇÃO — [^\n]*?\)\s*', '\n', s)
    s = re.sub(r'\s+(?=\d,\d\d? →)|\s+(?=(?:Variações de nomenclatura aceitas|Bônus|Total máximo|Formas equivalentes)\b)|\s+(?=• )', '\n', s)
    saida = []
    for l in (x.strip() for x in s.split('\n')):
        m = re.match(r'^(\d,\d\d?) → (.+)$', l, re.S)
        if m:
            saida.append({'t': 'p', 'x': m.group(2), 'v': m.group(1), 'faixa': True}); continue
        m = re.match(r'^• ([^→]{3,80}) → (\d,\d\d?)\s*:?\s*(.*)$', l, re.S)
        if m:
            saida.append({'t': 'p', 'x': m.group(1).strip() + ': ' + m.group(3), 'v': m.group(2)}); continue
        if re.search(r'\w{2}', l):
            saida.append({'t': 'p', 'x': l})
    return saida


def criterios(blocos):
    """Uma linha por critério, com o valor junto do que ele premia."""
    if not blocos:
        return []
    s = '\n'.join(b['x'] for b in blocos if b['t'] == 'p')
    if 'CRITÉRIOS DE CORREÇÃO —' in s:
        return criterios_2026(s)
    s = re.sub(r'\n\s*•\s*(?=(até )?\d+[.,]?\d*\s*(ponto|pt|$))', ' • ', s, flags=re.I)
    s = re.sub(r'(crit[ée]rios? de corre[çc][ãa]o\s*[-–]*\s*total\s*[-–]*\s*[\d.,]+\s*pontos?)\s*', r'\n', s, flags=re.I)
    s = re.sub(r'\s*•\s*((?:até )?\d+[.,]\d+)\s*(?:pontos?|pts?)?\s*\.?\s*', r' → \1 ponto\n', s, flags=re.I)
    s = re.sub(r'\s*(Observações e Variações)\s*:?\s*', r'\n\1\n', s)
    return [{'t': 'p', 'x': l.strip()} for l in s.split('\n') if re.search(r'\w{2}', l)]


def extrair(ano, prova, pdf, gravar):
    doc = pymupdf.open(pdf)
    casos, questoes = collections.OrderedDict(), []
    solto = Trecho()                     # texto que ainda não tem dono: vai para o que vier depois
    estado, q, caso_atual, nimg = 'solto', None, None, 0
    guardadas = []                       # figuras com resposta, à espera da pergunta

    def novo_caso(n):
        casos.setdefault(n, {'texto': Trecho()})
        return casos[n]

    for e in fluxo(doc):
        if e['tipo'] == 'linha':
            t = e['texto']
            if INDEP.match(t):
                estado, solto = 'solto', Trecho()
                continue
            # Alternativa de objetiva: a certa vem em vermelho ou em amarelo e continua sendo alternativa.
            ma = ALT.match(t)
            if q and ma and q['enun'].blocos and not q['crit'].blocos:
                letra = ma.group(1).lower()
                if letra == 'abcdef'[len(q['alts'])] and (letra != 'a' or estado == 'enun'):
                    antes = estado
                    q['alts'].append(letra)
                    q['enun'].aberto = False
                    q['enun'].linha(dict(e, certa=e['papel'] == 'resp' or e['marca']))
                    estado = 'enun' if antes != 'resp' or not q['resp'].blocos else antes
                    q['ultcor'] = e['papel']
                    continue
            if q and estado == 'enun' and q['alts'] and e['papel'] == 'resp' and q.get('ultcor') == 'resp' and q['enun'].aberto:
                q['enun'].linha(e)                          # segunda linha da alternativa certa
                continue
            mt, mb = TESTE.match(t), ABRE.match(t)
            if mt and int(mt.group(1)) > int(caso_atual or 0):
                caso_atual = mt.group(1)
                novo_caso(caso_atual); solto = Trecho()
                q = {'numero': caso_atual, 'contexto': [], 'enun': Trecho(), 'resp': Trecho(), 'crit': Trecho(), 'alts': []}
                questoes.append(q); estado = 'enun'
                q['enun'].linha(dict(e, texto=t[mt.end():]))
                continue
            if mb:
                caso_atual = mb.group(1); c = novo_caso(caso_atual); solto = Trecho(); estado = 'caso'
                c['texto'].linha(dict(e, texto=re.sub(r'^.*?\)\s*[-–]\s*\([^)]*\)?\s*', '', t)))
                continue
            mi, mc = ITEM.match(t), CASO.match(t)
            if mi and e['papel'] != 'crit' and (e['negrito'] or re.match(r'^\s*\d+\s*\.\s*\d+\s*\.?\s*[\(\-–—]', t)):
                n, k = mi.group(1), mi.group(2)
                etiqueta = re.match(r'^[\s\-–—]*\(?\s*(PT|IM|MB|RD|BM|BQ|GR)\b', t[mi.end():])
                esperado = caso_atual is None or 0 <= int(n) - int(caso_atual) <= (30 if etiqueta else 1)
                repetida = any(x['numero'] == f'{n}.{k}' for x in questoes)
                if esperado and repetida and etiqueta and e['negrito']:
                    k, repetida = k + 'b', False           # o original repetiu o número
                if esperado and not repetida:
                    if n != caso_atual:
                        caso_atual = n
                        c = novo_caso(n)
                        c['texto'].blocos += solto.blocos
                        contexto = []
                    else:
                        contexto = solto.blocos
                    solto = Trecho()
                    q = {'numero': f'{n}.{k}', 'contexto': contexto, 'enun': Trecho(), 'resp': Trecho(), 'crit': Trecho(), 'alts': []}
                    questoes.append(q)
                    for g in guardadas:
                        q['resp'].outro(g)
                    guardadas = []
                    estado = 'enun'
                    q['enun'].linha(dict(e, texto=t[mi.end():]))
                    continue
            if mc and e['papel'] == 'texto' and len(t.strip()) < 90:
                n = mc.group(1)
                if caso_atual is None or int(n) == int(caso_atual) + 1:
                    caso_atual = n
                    c = novo_caso(n)
                    c['titulo'] = re.sub(r'\s+', ' ', t).strip()
                    if len(questoes):            # sobra entre o último item e o cabeçalho
                        c['texto'].blocos += solto.blocos
                    solto = Trecho()
                    estado = 'caso'
                    continue
            papel = e['papel']
            if not e['n']:
                alvo = {'caso': lambda: casos[caso_atual]['texto'], 'enun': lambda: q['enun'], 'resp': lambda: q['resp'],
                        'crit': lambda: q['crit'], 'solto': lambda: solto}[estado]()
                alvo.linha(e)
                continue
            if papel in ('resp', 'crit') and q and estado != 'caso':
                estado = papel
                q[papel].linha(e)
                continue
            if estado in ('resp', 'crit'):
                estado = 'solto'
            if estado == 'enun' and not e['negrito'] and not OPCAO.match(t) and not q['enun'].aberto and q['enun'].blocos:
                estado = 'solto'
            {'caso': lambda: casos[caso_atual]['texto'], 'enun': lambda: q['enun'], 'solto': lambda: solto}[estado]().linha(e)
            continue

        if e['tipo'] == 'tab':
            b = {'t': 'tab', 'l': e['linhas']}
            if e['papel'] in ('resp', 'crit') and q and estado != 'caso':
                estado = e['papel']
        else:
            if caso_atual is None and not questoes and e['y'] < 120 and e['pag'] == 0:
                continue                                    # logo da capa
            nimg += 1
            nome = f'{ano}-{prova}-{nimg:02d}.webp'
            if gravar:
                salvar(doc[e['pag']].get_pixmap(clip=e['rect'], dpi=190).tobytes('png'), nome)
            if e['comresp']:
                nr = nome.replace('.webp', 'r.webp')
                if gravar:
                    salvar(e['comresp'], nr)
                if estado in ('resp', 'crit'):
                    nome = nr
                elif estado == 'enun':
                    q['resp'].outro({'t': 'img', 'f': nr})
                else:
                    guardadas.append({'t': 'img', 'f': nr})
            b = {'t': 'img', 'f': nome}
        alvo = {'caso': lambda: casos[caso_atual]['texto'], 'enun': lambda: q['enun'], 'resp': lambda: q['resp'],
                'crit': lambda: q['crit'], 'solto': lambda: solto}[estado]()
        alvo.outro(b)

    saida_q = []
    for x in questoes:
        if not arruma(x['enun'].blocos):
            continue                                       # número sem pergunta no próprio PDF
        enun = arruma(x['enun'].blocos)
        tag = pontos = ''
        if enun and enun[0]['t'] == 'p':
            s = enun[0]['x']
            m = re.match(r'^[\s\-–—]*\(?\s*((?:PT|IM|MB|RD|BM|BQ|GR|RX|Pato\w*|Imuno\w*|Micro\w*|Radio\w*|Bio\w*)(?:\s*[/,e+]\s*(?:PT|IM|MB|RD|BM|BQ|GR)|\s*)*)', s)
            if m:
                tag = re.sub(r'\s+', '', m.group(1)); s = s[m.end():]
            m = re.match(r'^[\s\-–—,)(]*(\d+(?:[.,]\d+)?)\s*(?:pontos?|pts?)\b', s, re.I)
            if m:
                pontos = m.group(1).replace('.', ','); s = s[m.end():]
            m = re.match(r'^[\s\-–—(]*(\d,\d\d?)\s*\)', s)          # 2026: "(RD – 0,55)"
            if m:
                pontos = m.group(1); s = s[m.end():]
            enun[0]['x'] = re.sub(r'^[\s\-–—:).]+', '', s)
            if not enun[0]['x']:
                enun.pop(0)
        resp = arruma(x['resp'].blocos)
        if resp and resp[0]['t'] == 'p':
            resp[0]['x'] = re.sub(r'^(R|Resposta|Comentários?|Resposta sugerida \(gabarito comentado\))\s*:\s*', '', resp[0]['x'], flags=re.I)
        enun, obj = objetiva(enun)
        for b in enun:
            b.pop('certa', None)
        saida_q.append({**(obj or {}), 'id': f"{ano}-{prova}-{x['numero']}", 'ano': ano, 'prova': prova, 'numero': x['numero'],
                        'caso': f"{ano}-{prova}-{x['numero'].split('.')[0]}", 'tag': tag, 'pontos': pontos,
                        'contexto': arruma(x['contexto']), 'enunciado': enun,
                        'gabarito': [b for b in resp if b['t'] != 'p' or b['x']], 'criterios': criterios(arruma(x['crit'].blocos))})
    saida_c = {f'{ano}-{prova}-{n}': {'titulo': c.get('titulo', ''), 'blocos': arruma(c['texto'].blocos)} for n, c in casos.items()}
    return separar_sobras(saida_q, saida_c, f'{ano}-{prova}')


NOVA = re.compile(r'^(\d{1,2})\s*\((PT|IM|MB|RD|BM|BQ)\)\s*[-–.\s‐]+(.*)$', re.S)
OUTRO = re.compile(r'^(?:QUEST[ÕO]ES INDEPENDENTES|Caso Cl[ií]nico\s*/?\s*S[ií]tua[çc][ãa]o\s*(\d+))\s*', re.I)


def separar_sobras(qs, casos, chave):
    """O que sobrou no fim de uma questão e é do caso seguinte volta para lá; resposta escrita em preto vira gabarito."""
    saida = []
    for q in qs:
        en, corte, extras = q['enunciado'], None, []
        for i, b in enumerate(en):
            if i and b['t'] == 'p' and (OUTRO.match(b['x']) or NOVA.match(b['x'])):
                corte = i; break
        if corte is not None:
            q['enunciado'], resto, dono = en[:corte], en[corte:], None
            for b in resto:
                m = OUTRO.match(b['x']) if b['t'] == 'p' else None
                if m:
                    dono = m.group(1) or dono
                    b = dict(b, x=b['x'][m.end():])
                    if not b['x']:
                        continue
                m = NOVA.match(b['x']) if b['t'] == 'p' else None
                if m and re.match(r'(Explique|Descreva|Cite|Qual)', m.group(3)):
                    extras.append({**q, 'id': f'{chave}-{m.group(1)}', 'numero': m.group(1), 'caso': f'{chave}-{m.group(1)}', 'tag': m.group(2),
                                   'pontos': '', 'contexto': [], 'enunciado': [dict(b, x=m.group(3))], 'gabarito': [], 'criterios': []})
                    dono = 'extra'; continue
                if m:
                    dono = m.group(1); b = dict(b, x=m.group(3))
                if dono == 'extra':
                    extras[-1]['enunciado'].append(b)
                elif dono:
                    c = casos.setdefault(f'{chave}-{dono}', {'titulo': '', 'blocos': []})
                    c['blocos'].insert(c.setdefault('n', 0), b); c['n'] += 1
        for i, b in enumerate(q['enunciado']):
            if i and not q['gabarito'] and b['t'] == 'p' and re.match(r'(R|Resposta)\s*:', b['x']):
                q['gabarito'] = [dict(b, x=re.sub(r'^\w+\s*:\s*', '', b['x']))] + q['enunciado'][i + 1:]
                q['enunciado'] = q['enunciado'][:i]
                break
        for b in q['gabarito']:
            if b['t'] == 'p':
                b['x'] = re.sub(r'^Resposta sugerida \(gabarito comentado\)\s*:\s*', '', b['x'])
        if q['id'] == '2017-P1-3.7' and casos['2017-P1-4']['blocos'][0]['x'].startswith('identificado como'):
            q['enunciado'][-1]['x'] += ' ' + casos['2017-P1-4']['blocos'].pop(0)['x']
        if q['id'] == '2016-P3-3.4':
            q['gabarito'] = []                               # o texto era de outra questão
        if q['enunciado']:
            saida.append(q)                                  # sem enunciado no PDF não dá para fazer
        saida += extras
    for c in casos.values():
        c.pop('n', None)
    return saida, casos


def main():
    gravar = '--conferir' not in sys.argv
    if gravar:
        IMGS.mkdir(parents=True, exist_ok=True)
        for f in IMGS.glob('*.webp'):
            f.unlink()                                      # pasta só deste script
    antigas = json.load(open(UC03 / 'provas-questoes.json'))
    por = collections.defaultdict(dict)
    for q in antigas:
        por[(q['ano'], q['prova'])][q['q']] = q
    todas, casos = [], {}
    lista = [(k, pdf) for k, pdf in sorted(catalogo().items(), reverse=True) if k in por or k[0] >= 2023]
    with ProcessPoolExecutor(max_workers=5) as ex:
        feitos = list(ex.map(extrair, *zip(*[k for k, _ in lista]), [p for _, p in lista], [gravar] * len(lista)))
    for (k, _), (qs, cs) in zip(lista, feitos):
        for q in qs:
            velha = por[k].get(q['numero'])
            if velha and (not q['tag'] or len(q['tag']) > 8):
                q['tag'] = velha.get('tag', '')
        novos, velhos = {q['numero'] for q in qs}, set(por[k])
        semg = sum(not q['gabarito'] for q in qs)
        semc = sum(not c['blocos'] for c in cs.values())
        print(f"{k[0]} {k[1]:6} {len(qs):3} questões | faltam {sorted(velhos - novos)} | a mais {sorted(novos - velhos)} | "
              f"sem gabarito {semg} | casos {len(cs)} (vazios {semc}) | com critério {sum(bool(q['criterios']) for q in qs)} | objetivas {sum('alternativas' in q for q in qs)} (sem certa {sum('alternativas' in q and not q['certas'] for q in qs)})")
        todas += qs; casos.update(cs)
    json.dump({'questoes': todas, 'casos': casos}, open(SAIDA if gravar else '/dev/null', 'w'), ensure_ascii=False, indent=1)
    print(len(todas), 'questões', len(casos), 'casos')


if __name__ == '__main__':
    main()
