-- Progresso por conta. Cada pessoa lê e grava só a própria linha; monitor lê todas e não altera nenhuma.
create schema if not exists privado;
revoke all on schema privado from public, anon;

create table privado.monitores (email text primary key check (email = lower(email)));
alter table privado.monitores enable row level security;
revoke all on privado.monitores from public, anon, authenticated;
-- insert into privado.monitores(email) values ('monitor@exemplo.com');

create or replace function privado.eh_monitor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u join privado.monitores m on m.email = lower(u.email)
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
      and (coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb) ? 'google'
        or coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb) ? 'email'));
$$;
revoke all on function privado.eh_monitor() from public, anon;
grant usage on schema privado to authenticated;
grant execute on function privado.eh_monitor() to authenticated;

create table public.progresso (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nome text not null default '',
  email text not null default '',
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and octet_length(dados::text) < 4000000),
  resumo jsonb not null default '{}'::jsonb check (octet_length(resumo::text) < 200000),
  atualizado_em timestamptz not null default now()
);
alter table public.progresso enable row level security;
revoke all on public.progresso from anon, authenticated;
grant select on public.progresso to authenticated;
grant insert (user_id, dados, resumo), update (dados, resumo) on public.progresso to authenticated;

create policy ler on public.progresso for select to authenticated
  using (user_id = (select auth.uid()) or (select privado.eh_monitor()));
create policy criar on public.progresso for insert to authenticated with check (user_id = (select auth.uid()));
create policy mudar on public.progresso for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- nome e e-mail vêm da conta, nunca do que o navegador manda
create or replace function privado.identificar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(u.email, '@', 1)), u.email
    into new.nome, new.email from auth.users u where u.id = new.user_id;
  new.atualizado_em := now();
  return new;
end $$;
revoke all on function privado.identificar() from public, anon, authenticated;
create trigger identificar before insert or update on public.progresso for each row execute function privado.identificar();

create or replace function public.sou_monitor() returns boolean
language sql stable security invoker set search_path = '' as $$ select privado.eh_monitor() $$;
revoke all on function public.sou_monitor() from public, anon;
grant execute on function public.sou_monitor() to authenticated;

-- Cópia do banco de questões. Só quem entrou com conta lê; só scripts/subir_supabase.py grava.
create table public.conteudo (
  tipo text not null check (tipo in ('aula', 'prova')),
  chave text not null,
  uc text not null default '',
  materia text not null default '',
  titulo text not null default '',
  perguntas integer not null default 0,
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (tipo, chave)
);
alter table public.conteudo enable row level security;
revoke all on public.conteudo from public, anon, authenticated;
grant select on public.conteudo to authenticated;
create policy ler_conteudo on public.conteudo for select to authenticated using (true);

create table privado.publicadores (resumo bytea primary key);   -- sha-256 do segredo de quem publica
alter table privado.publicadores enable row level security;
revoke all on privado.publicadores from public, anon, authenticated;
-- insert into privado.publicadores values (sha256(convert_to('SEGREDO LONGO E ALEATÓRIO', 'UTF8')));

create or replace function public.publicar_conteudo(segredo text, linhas jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not exists (select 1 from privado.publicadores p where p.resumo = sha256(convert_to(coalesce(segredo, ''), 'UTF8'))) then
    raise exception 'sem permissão' using errcode = '42501';
  end if;
  insert into public.conteudo as c (tipo, chave, uc, materia, titulo, perguntas, dados)
  select l->>'tipo', l->>'chave', coalesce(l->>'uc', ''), coalesce(l->>'materia', ''), coalesce(l->>'titulo', ''), coalesce((l->>'perguntas')::integer, 0), l->'dados'
  from jsonb_array_elements(linhas) l
  on conflict (tipo, chave) do update set uc = excluded.uc, materia = excluded.materia, titulo = excluded.titulo,
    perguntas = excluded.perguntas, dados = excluded.dados, atualizado_em = now()
    where c.dados is distinct from excluded.dados or c.titulo <> excluded.titulo;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.publicar_conteudo(text, jsonb) from public, authenticated;
grant execute on function public.publicar_conteudo(text, jsonb) to anon;

-- O que a turma achou de cada questão: estrelas e comentário. Serve para melhorá-las ano a ano.
-- Cada pessoa lê e grava só a própria avaliação; monitor lê todas (a tela não mostra de quem é).
create table public.avaliacoes (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  chave text not null check (char_length(chave) between 1 and 300),
  estrelas smallint check (estrelas between 0 and 5),
  comentario text check (comentario is null or char_length(comentario) <= 4000),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, chave)
);
alter table public.avaliacoes enable row level security;
revoke all on public.avaliacoes from anon, authenticated;
grant select on public.avaliacoes to authenticated;
grant insert (user_id, chave, estrelas, comentario), update (estrelas, comentario) on public.avaliacoes to authenticated;

create policy ler_avaliacoes on public.avaliacoes for select to authenticated
  using (user_id = (select auth.uid()) or (select privado.eh_monitor()));
create policy criar_avaliacao on public.avaliacoes for insert to authenticated with check (user_id = (select auth.uid()));
create policy mudar_avaliacao on public.avaliacoes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function privado.carimbar_avaliacao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin new.atualizado_em := now(); return new; end $$;
revoke all on function privado.carimbar_avaliacao() from public, anon, authenticated;
create trigger carimbar before insert or update on public.avaliacoes for each row execute function privado.carimbar_avaliacao();

create index avaliacoes_chave on public.avaliacoes (chave);
