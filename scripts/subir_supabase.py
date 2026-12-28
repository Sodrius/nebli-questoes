"""Copia public/banco.json e public/provas.json para a tabela `conteudo` do Supabase (uma linha por aula e por prova).

    python3 scripts/subir_supabase.py

O segredo fica em ~/.config/nebli/publicar.segredo; no servidor há só o resumo dele. Sem esse arquivo, ou sem
endereço em public/conta.json, não faz nada. O site continua lendo os arquivos: esta é a cópia consultável.
"""
import json
import urllib.error
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
SEGREDO = Path.home() / '.config/nebli/publicar.segredo'


def linhas():
    banco = json.loads((RAIZ / 'public/banco.json').read_text())
    for a in banco['aulas']:
        yield {'tipo': 'aula', 'chave': a['chave'], 'uc': a['uc'], 'materia': a['disciplina'], 'titulo': a['titulo'],
               'perguntas': sum(len(q['itens']) for q in a['questoes']), 'dados': a}
    provas = json.loads((RAIZ / 'public/provas.json').read_text())
    por = defaultdict(list)
    for q in provas['questoes']:
        por[f"{q['ano']}-{q['prova']}"].append(q)
    for k, qs in por.items():
        casos = {c: v for c, v in provas['casos'].items() if c.startswith(k + '-')}
        yield {'tipo': 'prova', 'chave': k, 'uc': 'UC03', 'materia': '', 'titulo': f"{qs[0]['prova']} de {qs[0]['ano']}",
               'perguntas': len(qs), 'dados': {'questoes': qs, 'casos': casos}}


def main():
    conta = json.loads((RAIZ / 'public/conta.json').read_text())
    if not conta.get('url') or not SEGREDO.exists():
        print('   Supabase: sem endereço ou sem segredo, nada enviado')
        return
    segredo, todas = SEGREDO.read_text().strip(), list(linhas())

    def enviar(lote):
        r = urllib.request.Request(conta['url'] + '/rest/v1/rpc/publicar_conteudo', method='POST',
                                   data=json.dumps({'segredo': segredo, 'linhas': lote}).encode(),
                                   headers={'apikey': conta['chave'], 'Content-Type': 'application/json'})
        try:
            return int(urllib.request.urlopen(r, timeout=60).read())
        except urllib.error.HTTPError as e:
            raise SystemExit(f'   Supabase recusou: {e.code} {e.read().decode()[:300]}')

    with ThreadPoolExecutor(4) as ex:
        mudou = sum(ex.map(enviar, [todas[i:i + 8] for i in range(0, len(todas), 8)]))
    print(f"   Supabase: {len(todas)} linhas ({sum(x['perguntas'] for x in todas)} perguntas), {mudou} novas ou alteradas")


if __name__ == '__main__':
    main()
