# NEBLI · Questões

Site para praticar questões discursivas de medicina, aula por aula, com a correção na hora.

- **Praticar:** cada aula mostra as questões próprias e, em separado, as que já caíram em prova.
- **Correção:** depois de responder aparecem o gabarito e os critérios. Você marca o que a sua resposta tem e vê a nota.
- **Provas:** a prova inteira ou as questões de cada aula. Questões de marcar permitem riscar alternativas.
- **Revisar:** o que foi bem volta em 1, 3, 7, 16, 35 e 70 dias; o que foi mal volta no dia seguinte.
- **Progresso:** média por matéria, nota em cada prova e um arquivo pronto para mandar à IA que você usa.
- **Baixar:** provas antigas com gabarito, questões autorais com critérios, as respostas de quem estuda e o banco inteiro em JSON. Os arquivos de leitura abrem em qualquer navegador e imprimem em PDF.
- **Entrada pela conta Google**, com o progresso guardado no servidor e sincronizado entre aparelhos.
- **Busca** com `⌘K` ou `Ctrl K`, modo escuro e uso sem internet.

## Rodar

```bash
npm install
npm run dev
```

O repositório traz só o código e um exemplo inventado. As questões, as provas e as figuras do site
em uso não estão aqui, porque incluem material de aula de outras pessoas.

## Usar com o seu conteúdo

O site lê dois arquivos, no formato dos exemplos da pasta `exemplo/`:

- `public/banco.json`: matérias, aulas, casos, perguntas, resposta modelo, explicação e critérios.
- `public/provas.json`: questões de prova, gabarito, critérios com pontos e a aula de cada uma.

`scripts/sincronizar.py` e `scripts/extrair_provas.py` geram esses arquivos a partir da pasta do NEBLI
(`NEBLI=/caminho npm run sync`). O segundo lê PDFs de prova e foi feito para o formato de uma
disciplina: para outra, conte com ajustes.

## Onde fica o progresso

No navegador de cada pessoa. Para ter login com Google e progresso no servidor, crie um projeto no Supabase, rode
`supabase/esquema.sql`, ligue o provedor Google e preencha `public/conta.json` com `url` e `chave` (a chave pública).
Quem é monitor fica na tabela `privado.monitores`, no servidor.

## Licença

Código sob a licença MIT. O conteúdo de estudo não faz parte dela.
