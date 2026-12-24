-- Histórico de alterações: quem incluiu, alterou ou excluiu cada cadastro.
-- Ninguém grava, muda ou apaga o histórico pela API; o gatilho abaixo é a única entrada.
begin;
create table public.historico (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  quem text not null,
  acao text not null check (acao in ('incluiu','alterou','excluiu')),
  colecao text not null,
  registro text not null,
  antes jsonb,
  depois jsonb
);
create index historico_registro on public.historico (colecao, registro);
alter table public.historico enable row level security;
revoke all on public.historico from public, anon, authenticated;
grant select on public.historico to authenticated;
create policy "leitura do adm" on public.historico for select to authenticated using ((select privado.eh_adm()));

create function privado.anotar_historico() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  v_quem text := coalesce(privado.email_google(), 'painel do Supabase');
begin
  if tg_op = 'INSERT' then
    insert into public.historico (quem, acao, colecao, registro, depois)
      values (v_quem, 'incluiu', new.colecao, new.id, new.dados);
  elsif tg_op = 'DELETE' then
    insert into public.historico (quem, acao, colecao, registro, antes)
      values (v_quem, 'excluiu', old.colecao, old.id, old.dados);
  elsif (old.colecao, old.id) is distinct from (new.colecao, new.id) then
    raise exception 'O identificador de um cadastro não muda.';
  elsif old.dados is distinct from new.dados then
    insert into public.historico (quem, acao, colecao, registro, antes, depois)
      values (v_quem, 'alterou', new.colecao, new.id, old.dados, new.dados);
  end if;
  return null;
end
$$;
revoke all on function privado.anotar_historico() from public, anon, authenticated;
create trigger anotar_historico after insert or update or delete on public.registros
  for each row execute function privado.anotar_historico();
commit;
