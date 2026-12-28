#!/usr/bin/env python3
"""Lê o banco de questões do NEBLI e gera public/banco.json para o site."""
import json, glob, os, re, sys, datetime

RAIZ = os.environ.get('NEBLI', os.path.expanduser('~/Downloads/MEGA PASTA/NEBLI'))
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(BASE, 'public', 'banco.json')
SAIDA_PROVAS = os.path.join(BASE, 'public', 'provas.json')

NOME_UC = {
    'uc03': 'Princípios do desenvolvimento das doenças',
    'uc05': 'UC05', 'uc09': 'UC09', 'uc10': 'UC10',
    'uc11': 'UC11', 'uc19': 'UC19', 'uc21': 'UC21',
}

def partes(origem, arquivo):
    p = [x for x in origem.split('/') if x]
    uc = p[0] if p else ''
    disc = p[1] if len(p) > 2 else 'Outros'
    return uc, disc

def numero(titulo):
    m = re.match(r'\s*(\d+)', titulo or '')
    return int(m.group(1)) if m else 999

def pecas_do_antigo(q):
    out = []
    for c in q.get('correcao', []) or []:
        niveis = c.get('niveis') or []
        if not niveis:
            continue
        melhor = max(niveis, key=lambda n: n[0])
        pior = min(niveis, key=lambda n: n[0])
        out.append({
            'pontos': melhor[0],
            'cheio': melhor[1],
            'meio': pior[1] if pior is not melhor else '',
            'tema': c.get('aspecto', ''),
            'volta': 'tab',
        })
    if not out:
        out = [{'pontos': 100, 'cheio': q.get('resumo', '') or 'Resposta completa.', 'meio': '', 'tema': 'resposta', 'volta': 'tab'}]
    return out

def livres(figuras):
    """Só o que pode ir a um site aberto; figura de terceiros fica marcada 'restrita' no banco."""
    return [f for f in figuras if not f.get('restrita')]


def converte_questao(q):
    if 'itens' in q:
        return {
            'id': q['id'],
            'caso': q.get('caso', ''),
            'resumo': q.get('resumo', ''),
            # padrão 4: o caso é real e vem de relato publicado, e o site mostra isso com o link
            'condicao': q.get('condicao', ''),
            'caso_fonte': q.get('caso_fonte') or {},
            'exames': q.get('exames') or [],
            'figuras': livres(q.get('figuras', [])),
            'itens': [{
                'figuras': livres(i.get('figuras', [])),
                'figurasResposta': livres(i.get('figuras_resposta', [])),
                'letra': i.get('letra', ''),
                'pergunta': i.get('pergunta', ''),
                'comentario': i.get('comentario', ''), 'modelo': i.get('resposta_modelo', ''),
                'par': i.get('par', ''),
                'priming': i.get('priming') or [],
                'pecas': [{
                    'pontos': p.get('pontos', 0), 'cheio': p.get('cheio', ''),
                    'meio': p.get('meio', ''), 'tema': p.get('tema', ''),
                    'volta': p.get('volta', 'tab'),
                } for p in i.get('pecas', [])],
            } for i in q['itens']],
            'bonus': [{'convite': b.get('convite', ''), 'cheio': b.get('cheio', ''), 'tema': b.get('tema', '')}
                      for b in q.get('bonus', [])],

        }
    # formato antigo: uma pergunta direta
    com = q.get('resposta_modelo') or q.get('resposta') or ''
    if q.get('fundamentos'):
        com = com + '\n\n' + q['fundamentos']
    return {
        'id': q['id'],
        'caso': q.get('pergunta', ''),
        'resumo': q.get('resumo', ''),
        'itens': [{
            'letra': 'a', 'pergunta': 'Responda ao que o caso pede.',
            'comentario': com.strip(), 'par': q.get('modelo_uc03', ''),
            'pecas': pecas_do_antigo(q),
        }],
        'bonus': [],

    }

DISC_PROVA = {'PT': 'Patologia', 'IM': 'Imunologia', 'MB': 'Microbiologia', 'RD': 'Radiologia',
              'BM': 'Bioquímica e biologia molecular', 'BQ': 'Bioquímica e biologia molecular',
              'BQ/BM': 'Bioquímica e biologia molecular', 'GR': 'Grand Round'}


def nome_disciplina(tag):
    t = (tag or '').upper()
    if t in DISC_PROVA:
        return DISC_PROVA[t]
    primeira = t.split('/')[0]
    return DISC_PROVA.get(primeira, 'Outros')


def le_json(*partes):
    caminho = os.path.join(RAIZ, *partes)
    if not os.path.exists(caminho):
        return {}
    return json.load(open(caminho, encoding='utf-8'))


def texto_de(blocos):
    return '\n'.join(b['x'] if b['t'] == 'p' else ' '.join(' '.join(l) for l in b['l']) if b['t'] == 'tab' else ''
                     for b in blocos or []).strip()


def numero_br(t):
    m = re.search(r'\d+(?:[.,]\d+)?', t or '')
    return float(m.group().replace(',', '.')) if m else None


def correcao(q):
    """Critérios do professor em forma de marcar.

    faixa: a resposta cai em um dos níveis de nota. soma: cada componente vale um tanto.
    geral: o professor descreveu o critério sem repartir os pontos.
    """
    linhas, obs, faixas = [], [], []
    for c in q['criterios']:
        x, v = c['x'], c.get('v')
        if re.match(r'^(Proceder|Considerar) (avalia[çc][ãa]o|corre[çc][ãa]o) sem[âa]ntica|^Pontua[çc][ãa]o por componentes|^Observa[çc][õo]es e Varia[çc][õo]es$', x, re.I):
            continue
        x = re.sub(r'^Crit[ée]rio de corre[çc][ãa]o \([^)]*\)\s*', '', x)
        m = re.match(r'^(\d,\d\d?) → (.+)$', x, re.S)
        partes_x = x.rsplit(' → ', 1)
        if v is not None and c.get('faixa'):
            faixas.append({'x': x, 'v': numero_br(v)})
        elif m:
            faixas.append({'x': m.group(2), 'v': numero_br(m.group(1))})
        elif v is not None:
            linhas.append({'x': x, 'v': numero_br(v)})
        elif len(partes_x) == 2 and re.match(r'^\d+(,\d+)?( pontos?)?( ?\(.*)?\.?$', partes_x[1].strip()):
            linhas.append({'x': partes_x[0], 'v': numero_br(partes_x[1])})
        else:
            obs.append(x)
    maximo = numero_br(q['pontos']) or 0
    linhas = [l for l in linhas if l['v']]
    soma = round(sum(l['v'] for l in linhas), 3)
    if linhas and (not maximo or abs(soma - maximo) <= 0.051):
        return {'tipo': 'soma', 'max': soma, 'linhas': linhas, 'obs': obs + [f"{str(f['v']).replace('.', ',')}: {f['x']}" for f in faixas if f['v']]}
    # níveis escritos como lista de valores decrescentes também são faixas
    if not faixas and len(linhas) >= 3 and maximo and abs(linhas[0]['v'] - maximo) < 0.001:
        faixas, linhas = linhas, []
    if len(faixas) >= 2:
        topo = max(maximo, faixas[0]['v'])
        obs = [f"{l['x']} ({str(l['v']).replace('.', ',')})" for l in linhas] + obs
        if faixas[-1]['v'] > 0:
            faixas.append({'x': 'Não respondeu ou errou o conceito.', 'v': 0})
        return {'tipo': 'faixa', 'max': topo, 'linhas': faixas, 'obs': obs}
    todas = [f"{l['x']} ({str(l['v']).replace('.', ',')})" for l in linhas + faixas] + obs
    return {'tipo': 'geral', 'max': maximo, 'linhas': [], 'obs': todas}


def carrega_provas(chave_da_aula):
    """Provas reais da UC03, extraídas dos PDFs por scripts/extrair_provas.py."""
    d = le_json('referencias-externas', 'uc03', 'provas-v2.json')
    das_aulas = le_json('referencias-externas', 'uc03', 'provas-aulas.json')
    explicacoes = le_json('referencias-externas', 'uc03', 'provas-explicacoes.json')
    nossas = le_json('referencias-externas', 'uc03', 'provas-certas-nossas.json')
    saida = []
    for q in d.get('questoes', []):
        if q.get('alternativas') and not q.get('certas') and q['id'] in nossas:
            q = dict(q, certas=list(nossas[q['id']]), certaNossa=q['id'] != '2015-P2-4.5')
        q = dict(q, correcao=correcao(q), aula=chave_da_aula.get(das_aulas.get(q['id'])) or '')
        q.pop('criterios')
        if q['id'] not in das_aulas:
            print('sem aula definida:', q['id'], '(acrescentar em provas-aulas.json)')
        saida.append(dict(q, disciplina=nome_disciplina(q.get('tag')),
                          enunciadoTexto=texto_de(q['enunciado']), gabaritoTexto=texto_de(q['gabarito']),
                          explicacao=explicacoes.get(q['id'], '')))
    saida.sort(key=lambda x: (-x['ano'], x['prova'], ordem_numero(x['numero'])))
    return saida


def ordem_numero(n):
    try:
        return tuple(int(re.sub(r'\D', '', x)) for x in str(n).split('.')) + (str(n)[-1] == 'b',)
    except ValueError:
        return (999,)


PARE = set("""a o as os de da do das dos e em no na nos nas um uma uns umas para por com que se ao aos
 qual quais quando como onde porque pois sobre entre seu sua seus suas este esta esse essa isso aquele
 aquela ser foi sao pode podem deve devem mais menos muito pouco tambem nao sim ou mas
 paciente anos caso exame explique cite descreva justifique indique relacione comente assinale
 responda questao valor pontos nome area sexo feminino masculino""".split())


def palavras(texto):
    import unicodedata
    s = unicodedata.normalize('NFKD', texto or '')
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    return [w for w in re.findall(r'[a-z]{4,}', s) if w not in PARE]


def ligar_provas_ao_banco(provas, aulas, por_questao=3):
    """Aponta, para cada questão de prova, os itens do banco que tratam do mesmo assunto.

    Não escreve texto novo: compara o vocabulário do enunciado e do gabarito com o
    das perguntas, peças e comentários do banco autoral.
    """
    import math
    from collections import Counter

    itens = []
    for a in aulas:
        for q in a['questoes']:
            for i in q['itens']:
                texto = ' '.join([
                    i['pergunta'], i.get('comentario', ''), q.get('resumo', ''),
                    a['titulo'], a['disciplina'],
                    ' '.join((p.get('tema') or '') + ' ' + (p.get('cheio') or '') for p in i['pecas']),
                ])
                itens.append({
                    'chave': '%s::%s::%s' % (a['chave'], q['id'], i.get('letra') or 0),
                    'rotulo': ('%s · aula %s · questão %s%s' % (
                        a['uc'], a.get('n', '?'), q.get('numero', 1), i.get('letra', ''))).strip(' ·'),
                    'aulaTitulo': a['titulo'],
                    'pergunta': i['pergunta'],
                    'aula': a['chave'],
                    'caso': q['id'],
                    'saco': Counter(palavras(texto)),
                })

    docs = len(itens) or 1
    freq = Counter()
    for it in itens:
        freq.update(it['saco'].keys())
    idf = {w: math.log(docs / (1 + n)) + 1 for w, n in freq.items()}
    for it in itens:
        it['vetor'] = {w: (1 + math.log(c)) * idf.get(w, 1) for w, c in it['saco'].items()}
        it['norma'] = math.sqrt(sum(v * v for v in it['vetor'].values())) or 1

    ligadas = 0
    for q in provas:
        alvo = Counter(palavras(q['enunciadoTexto'] + ' ' + q['gabaritoTexto']))
        if not alvo:
            q['relacionados'] = []
            continue
        vetor = {w: (1 + math.log(c)) * idf.get(w, 1) for w, c in alvo.items()}
        norma = math.sqrt(sum(v * v for v in vetor.values())) or 1
        notas = []
        for it in itens:
            if it['aula'] != q.get('aula'):  # só a mesma aula, classificada uma a uma; palavra parecida engana
                continue
            comum = set(vetor) & set(it['vetor'])
            if len(comum) < 3:
                continue
            soma = sum(vetor[w] * it['vetor'][w] for w in comum)
            notas.append((soma / (norma * it['norma']), it))
        notas.sort(key=lambda x: -x[0])
        q['relacionados'] = [
            {'chave': it['chave'], 'rotulo': it['rotulo'], 'pergunta': it['pergunta'],
             'aula': it['aula'], 'caso': it['caso'], 'proximidade': round(s, 3)}
            for s, it in notas[:por_questao] if s >= 0.12
        ]
        if q['relacionados']:
            ligadas += 1
    # caminho inverso: em que provas o assunto de cada item já caiu
    caiu = {}
    for q in provas:
        for r in q['relacionados']:
            if r['proximidade'] >= 0.2:
                caiu.setdefault(r['chave'], []).append((r['proximidade'], q))
    for a in aulas:
        for q in a['questoes']:
            for i in q['itens']:
                achadas = sorted(caiu.get('%s::%s::%s' % (a['chave'], q['id'], i.get('letra') or 0), []), key=lambda x: -x[0])
                # a questão real que serviu de modelo vem primeiro, se for da mesma aula
                modelo = next((p for p in provas if p['id'] == i.get('par') and p.get('aula') == a['chave']), None)
                if modelo:
                    achadas = [(1, modelo)] + [x for x in achadas if x[1]['id'] != modelo['id']]
                i['provas'] = [{'id': p['id'], 'ano': p['ano'], 'prova': p['prova'], 'numero': p['numero'],
                                'texto': p['enunciadoTexto'][:170]} for _, p in achadas[:3]]
    print('%d de %d questões de prova ligadas ao banco' % (ligadas, len(provas)))
    return provas


def main():
    arquivos = sorted(glob.glob(os.path.join(RAIZ, 'estudo', 'aulas', '*.json')))
    if not arquivos:
        print('nenhuma aula encontrada em', RAIZ); sys.exit(1)
    # Uma leitura sugerida por aula, escolhida e conferida à parte (estudo/leituras-uc03.json).
    lt = os.path.join(RAIZ, 'estudo', 'leituras-uc03.json')
    leituras = json.load(open(lt, encoding='utf-8'))['leituras'] if os.path.exists(lt) else {}
    aulas = []
    for f in arquivos:
        d = json.load(open(f, encoding='utf-8'))
        chave = os.path.basename(f)[:-5]
        uc, disc = partes(d.get('origem_aula', ''), chave)
        if not uc:
            uc = chave.split('-')[0].upper()
        titulo = d.get('aula', chave)
        aulas.append({
            'chave': chave,
            'uc': uc.upper(),
            'disciplina': disc,
            'n': numero(titulo),
            'titulo': re.sub(r'^\s*\d+\s*-\s*', '', titulo),
            'sintese': d.get('sintese_aula', ''),
            'recorte': d.get('recorte', ''),
            'tag': d.get('tag_aula', ''),
            'padrao': d.get('padrao', 1),
            'artigos': [leituras[chave]] if chave in leituras else
                       [a for a in d.get('artigos', []) if a.get('visao_geral')] or d.get('artigos', [])[:1],
            'questoes': [dict(converte_questao(q), numero=k + 1)
                         for k, q in enumerate(d.get('questoes', []))],
        })
    dispensadas = [a['chave'] for a in aulas if not a['questoes']]
    aulas = [a for a in aulas if a['questoes']]
    # A plataforma é da UC03 (vai ser mostrada ao professor da UC03).
    fora = [a['chave'] for a in aulas if a['uc'] != 'UC03']
    aulas = [a for a in aulas if a['uc'] == 'UC03']
    if fora:
        print(f'{len(fora)} aulas de outras UCs ficaram de fora: ' + ', '.join(fora))
    aulas.sort(key=lambda a: (a['uc'], a['disciplina'], a['n']))
    if dispensadas:
        print(f'{len(dispensadas)} aulas sem questões ficaram de fora (dispensadas ou ainda na fila).')
    # Aulas que ainda só têm questão de prova: entram no cardápio mesmo sem questão própria.
    for n, titulo, disc, sigla in ((12, 'Ressonância magnética', 'Radiologia', 'rd'), (14, 'Declaração de óbito', 'Patologia', 'pt')):
        if not any(a['n'] == n for a in aulas):
            aulas.append({'chave': f'uc03-{sigla}{n}', 'uc': 'UC03', 'disciplina': disc, 'n': n, 'titulo': titulo, 'sintese': '',
                          'recorte': '', 'tag': '', 'padrao': 2, 'artigos': [], 'questoes': []})
    provas = carrega_provas({a['n']: a['chave'] for a in aulas})
    if provas:
        ligar_provas_ao_banco(provas, aulas)
    banco = {
        'geradoEm': datetime.date.today().isoformat(),
        'nomesUC': NOME_UC,
        'aulas': aulas,
        'temProvas': len(provas),
    }
    casos_prova = le_json('referencias-externas', 'uc03', 'provas-v2.json').get('casos', {})
    json.dump({'geradoEm': datetime.date.today().isoformat(), 'questoes': provas, 'casos': casos_prova},
              open(SAIDA_PROVAS, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    # As respostas comentadas pesam metade do arquivo e só fazem falta na hora de corrigir:
    # saem para respostas.json, que o site busca em segundo plano logo depois de abrir.
    respostas = {}
    for a_ in aulas:
        for q in a_['questoes']:
            for idx, i in enumerate(q['itens']):
                chave = f"{a_['chave']}::{q['id']}::{i.get('letra') or idx}"
                if i.get('comentario') or i.get('modelo'):
                    respostas[chave] = {'c': i.get('comentario', ''), 'm': i.get('modelo', '')}
                i['comentario'] = ''
                i['modelo'] = ''
    json.dump({'geradoEm': datetime.date.today().isoformat(), 'respostas': respostas},
              open(os.path.join(os.path.dirname(SAIDA), 'respostas.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, separators=(',', ':'))
    json.dump(banco, open(SAIDA, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    nq = sum(len(a['questoes']) for a in aulas)
    ni = sum(len(q['itens']) for a in aulas for q in a['questoes'])
    nb = sum(len(q['bonus']) for a in aulas for q in a['questoes'])
    print(f'{len(aulas)} aulas · {nq} casos · {ni} itens · {nb} bônus · {len(provas)} questões de prova · {os.path.getsize(SAIDA)//1024} KB -> {SAIDA}')

if __name__ == '__main__':
    main()
