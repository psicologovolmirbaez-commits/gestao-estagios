-- Convites de uso único, política de uso e entrada dos estagiários.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

create or replace function public.politica_publicar(p_texto text) returns integer
  language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  perform privado.so_adm();
  lock table public.politicas in share row exclusive mode;
  insert into public.politicas (versao, texto, publicada_por)
    values (coalesce(privado.politica_atual(), 0) + 1, trim(p_texto), privado.email_google()) returning versao into v;
  return v;
end $$;

create or replace function public.politica_aceitar(p_versao integer, p_confirma boolean, p_aceita boolean) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_ficha text := privado.ficha_com_acesso();
begin
  if v_ficha is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as duas confirmações para continuar.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra a página de novo para ler a versão atual.'; end if;
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica)
    values (privado.email_google(), v_ficha, p_versao, true, true) on conflict do nothing;
end $$;

-- Liga ou desliga a entrada dos estagiários. Só liga com a política publicada.
create or replace function public.entrada_ligada() returns boolean language sql stable security definer set search_path = '' as $$
  select privado.eh_adm() and privado.portal_ligado()
$$;

create or replace function public.entrada_mudar(p_ligada boolean) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  if p_ligada and privado.politica_atual() is null then raise exception 'Publique a política de uso antes de ligar a entrada.'; end if;
  update privado.ajustes set ligado = coalesce(p_ligada, false) where chave = 'portal_estagiarios';
  insert into public.historico (quem, acao, colecao, registro, depois)
    values (privado.quem(), 'alterou', 'entrada', 'estagiarios', jsonb_build_object('ligada', coalesce(p_ligada, false)));
end $$;

-- O convite pede só o e-mail, ou nem isso. O link aparece uma vez: no banco fica apenas o resumo dele.
create or replace function public.convite_criar(p_email text) returns jsonb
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
  if exists (select 1 from privado.administradores where email = v_email) then raise exception 'Este e-mail é de um administrador do sistema. Use outro e-mail do estagiário.'; end if;
  if v_email is not null then
    -- Quem tem um novo estágio aberto pode receber o convite: o link abre a tela dele, com a ficha preenchida.
    if exists (select 1 from privado.fichas where lower(trim(dados->>'email')) = v_email)
      and not exists (select 1 from privado.fichas where lower(trim(dados->>'email')) = v_email and dados->>'status' = 'Aguardando o aluno') then
      raise exception '%', case when exists (select 1 from privado.fichas where lower(trim(dados->>'email')) = v_email and not privado.saiu(dados))
        then 'Já existe uma ficha com este e-mail.' else 'Este aluno já fez estágio aqui. Abra a ficha dele e use "Novo estágio".' end; end if;
    update public.convites set cancelado_em = now() where email = v_email and concluido_em is null and cancelado_em is null;
  end if;
  insert into public.convites (resumo, email) values (sha256(convert_to(v_token, 'UTF8')), v_email) returning * into v;
  return jsonb_build_object('id', v.id, 'token', v_token, 'email', v.email, 'expira_em', v.expira_em);
end $$;

create or replace function public.convite_cancelar(p_id uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  update public.convites set cancelado_em = now() where id = p_id and concluido_em is null and cancelado_em is null;
  if not found and exists (select 1 from public.convites where id = p_id and concluido_em is not null) then raise exception 'Este convite já foi usado e não pode mais ser cancelado.'; end if;
end $$;

-- Gera um link novo com os mesmos dados; o anterior deixa de valer.
create or replace function public.convite_reenviar(p_id uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v public.convites;
begin
  perform privado.so_adm();
  select * into v from public.convites where id = p_id and concluido_em is null for update;
  if v.id is null then raise exception 'Este convite já foi usado.'; end if;
  perform public.convite_cancelar(p_id);
  return public.convite_criar(v.email);
end $$;

-- Convite pendente que a conta atual pode usar. Nulo em qualquer outro caso, sem dizer o motivo.
create or replace function privado.convite_valido(p_token text) returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.convites c
  where privado.portal_ligado() and p_token ~ '^[0-9a-f]{64}$' and c.resumo = sha256(convert_to(p_token, 'UTF8'))
    and c.concluido_em is null and c.cancelado_em is null and c.expira_em > now()
    and privado.email_google() is not null and (c.email is null or c.email = privado.email_google())
$$;

-- O convidado recebe só o nome das faculdades, junto com os dados do próprio convite.
create or replace function public.convite_ver(p_token text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v public.convites;
begin
  if not privado.limitar('token:' || coalesce(auth.uid()::text, ''), 20, 900) then
    return jsonb_build_object('erro', 'Muitas tentativas. Aguarde 15 minutos.'); end if;
  select * into v from public.convites where id = privado.convite_valido(p_token);
  if v.id is null then return jsonb_build_object('erro', 'Este convite não vale para esta conta, já foi usado ou venceu.'); end if;
  return jsonb_build_object('direto', v.email is not null,
    'faculdades', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', dados->>'nome') order by lower(dados->>'nome')), '[]') from public.registros where colecao = 'faculdades'),
    'politica', (select jsonb_build_object('versao', versao, 'texto', texto) from public.politicas where versao = privado.politica_atual()));
end $$;

-- Grava a ficha, o aceite e o uso do convite juntos: ou tudo, ou nada.
create or replace function public.convite_concluir(p_token text, p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean, p_manual text default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v public.convites; v_email text := privado.email_google(); v_id text := 'i' || gen_random_uuid(); v_status text; v_pessoa text := 'p' || gen_random_uuid();
  v_d jsonb;
begin
  if not privado.limitar('token:' || coalesce(auth.uid()::text, ''), 20, 900) then
    return jsonb_build_object('erro', 'Muitas tentativas. Aguarde 15 minutos.'); end if;
  select * into v from public.convites where id = privado.convite_valido(p_token) for update;
  if v.id is null or v.concluido_em is not null or v.cancelado_em is not null then
    return jsonb_build_object('erro', 'Este convite não vale para esta conta, já foi usado ou venceu.'); end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as confirmações para concluir.'; end if;
  if coalesce(p_manual, '') !~ '^\d{4}-\d\d-\d\d$' then raise exception 'Confirme a leitura do manual. Se a opção não aparecer, abra o link do convite de novo.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra o link de novo para ler a versão atual.'; end if;
  v_d := privado.ficha_do_aluno(p_dados);
  perform pg_advisory_xact_lock(hashtext('ficha:' || v_email));
  if privado.eh_adm() or exists (select 1 from public.registros where colecao = 'pessoas' and lower(trim(dados->>'email')) = v_email) then
    raise exception 'Esta conta já tem cadastro no sistema. Para um novo estágio, peça a % para abrir pela sua ficha.', privado.responsavel(); end if;
  -- Com e-mail pré-cadastrado o acesso é imediato; sem ele, espera a autorização manual.
  v_status := case when v.email is not null then 'Ativo' else 'Aguardando autorização' end;
  v_d := v_d || jsonb_build_object('email', v_email, 'status', v_status, 'pessoa', v_pessoa);
  perform privado.pessoa_gravar(v_pessoa, v_d);
  insert into public.registros (colecao, id, dados) values ('estagiarios', v_id, privado.conferido('estagiarios', '{}', v_d, false));
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, convite, manual)
    values (v_email, v_id, p_versao, true, true, v.id, p_manual);
  update public.convites set concluido_em = now(), estagiario = v_id where id = v.id;
  return jsonb_build_object('status', v_status);
end $$;
