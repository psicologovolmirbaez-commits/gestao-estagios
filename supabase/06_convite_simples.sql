-- O convite define só a clínica. O estagiário informa o tipo de estágio, e o grupo fica para a ficha.
begin;
alter table public.convites alter column tipo drop not null;
drop function public.convite_criar(text, text, text, text);
create function public.convite_criar(p_email text, p_clinica text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v_email text := nullif(lower(trim(p_email)), '');
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v public.convites;
begin
  perform privado.so_adm();
  if privado.politica_atual() is null then raise exception 'Publique a política de uso antes de convidar.'; end if;
  if not privado.limitar('convite:' || privado.email_google(), 30, 3600) then raise exception 'Limite de 30 convites por hora atingido. Tente mais tarde.'; end if;
  if v_email !~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$' or length(v_email) > 200 then raise exception 'Confira o e-mail do estagiário.'; end if;
  if v_email is not null then
    if exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email) then
      raise exception 'Já existe uma ficha com este e-mail.'; end if;
    update public.convites set cancelado_em = now() where email = v_email and concluido_em is null and cancelado_em is null;
  end if;
  insert into public.convites (resumo, email, clinica)
    values (sha256(convert_to(v_token, 'UTF8')), v_email, p_clinica) returning * into v;
  return jsonb_build_object('id', v.id, 'token', v_token, 'email', v.email, 'expira_em', v.expira_em);
end $$;
create or replace function public.convite_reenviar(p_id uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v public.convites;
begin
  perform privado.so_adm();
  select * into v from public.convites where id = p_id and concluido_em is null for update;
  if v.id is null then raise exception 'Este convite já foi usado.'; end if;
  perform public.convite_cancelar(p_id);
  return public.convite_criar(v.email, v.clinica);
end $$;
revoke all on function public.convite_criar(text, text) from public, anon;
grant execute on function public.convite_criar(text, text) to authenticated;
commit;
