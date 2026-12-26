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
      and coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb) ? 'google');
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
