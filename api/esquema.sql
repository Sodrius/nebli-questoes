-- Esquema da turma de monitoria. Rode uma vez no banco Postgres do projeto.

create table if not exists alunos (
  id          text primary key,
  nome        text not null,
  papel       text not null default 'aluno',
  turma       text not null default 'monitoria',
  criado_em   timestamptz not null default now(),
  ultima_em   timestamptz
);

create table if not exists progressos (
  aluno_id    text primary key references alunos(id) on delete cascade,
  dados       jsonb not null,
  atualizado  timestamptz not null default now()
);

-- Registro append-only: serve para o monitor ver o que foi feito e quando,
-- mesmo que o aluno apague o progresso depois.
create table if not exists eventos (
  id          bigserial primary key,
  aluno_id    text not null references alunos(id) on delete cascade,
  tipo        text not null,              -- 'item' | 'bonus' | 'prova' | 'bloco'
  referencia  text,                       -- chave do item, do bônus ou id da questão
  nota        integer,
  segundos    integer,
  dados       jsonb,
  em          timestamptz not null default now()
);

create index if not exists eventos_aluno_idx on eventos (aluno_id, em desc);
create index if not exists eventos_ref_idx on eventos (referencia);
create index if not exists alunos_turma_idx on alunos (turma);
