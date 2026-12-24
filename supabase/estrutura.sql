-- Cópia da migração "estrutura_inicial" aplicada no Supabase.
create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

create table privado.administradores (email text primary key check (email = lower(email)));
alter table privado.administradores enable row level security;
-- Inclua o administrador à mão: insert into privado.administradores values ('email@gmail.com');

create table public.registros (
  colecao text not null check (colecao in ('estagiarios','grupos','horas','pacientes','atendimentos','reunioes','estudos','config')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) < 262144),
  atualizado_em timestamptz not null default now(),
  primary key (colecao, id)
);
alter table public.registros enable row level security;
revoke all on public.registros from anon, authenticated;
grant select, insert, update, delete on public.registros to authenticated;

-- E-mail da sessão, aceito somente quando a conta entrou pelo Google.
create function privado.email_google() returns text language sql stable set search_path = '' as $$
  select case when coalesce(auth.jwt()->'app_metadata'->'providers', '[]'::jsonb) ? 'google'
    then lower(auth.jwt()->>'email') end
$$;
create function privado.eh_adm() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privado.administradores a where a.email = privado.email_google())
$$;
create function privado.eh_estagiario() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.registros r where r.colecao = 'estagiarios'
    and lower(trim(r.dados->>'email')) = privado.email_google() and r.dados->>'status' = 'Ativo')
$$;
revoke all on all functions in schema privado from public, anon;
grant execute on all functions in schema privado to authenticated;

create function public.meu_papel() returns text language sql stable set search_path = '' as $$
  select case when privado.eh_adm() then 'adm' when privado.eh_estagiario() then 'estagiario' end
$$;
revoke all on function public.meu_papel() from public, anon;
grant execute on function public.meu_papel() to authenticated;

create policy "leitura" on public.registros for select to authenticated
  using ((select privado.eh_adm()) or (colecao in ('estudos','config') and (select privado.eh_estagiario())));
create policy "inclusao do adm" on public.registros for insert to authenticated with check ((select privado.eh_adm()));
create policy "alteracao do adm" on public.registros for update to authenticated using ((select privado.eh_adm())) with check ((select privado.eh_adm()));
create policy "exclusao do adm" on public.registros for delete to authenticated using ((select privado.eh_adm()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materiais','materiais', false, 33554432, array['application/pdf','video/mp4','video/webm']);
create policy "materiais leitura" on storage.objects for select to authenticated
  using (bucket_id = 'materiais' and ((select privado.eh_adm()) or (select privado.eh_estagiario())));
create policy "materiais inclusao" on storage.objects for insert to authenticated with check (bucket_id = 'materiais' and (select privado.eh_adm()));
create policy "materiais exclusao" on storage.objects for delete to authenticated using (bucket_id = 'materiais' and (select privado.eh_adm()));
