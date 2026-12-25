-- Revisão: o convite pede só o e-mail, a clínica é escolhida no cadastro, os grupos saem e o estagiário registra as próprias horas.
begin;
alter table public.registros drop constraint registros_colecao_check;
alter table public.registros add constraint registros_colecao_check
  check (colecao in ('estagiarios','faculdades','horas','pacientes','atendimentos','reunioes','estudos','config'));

-- ---------- Convites ----------
alter table public.convites alter column clinica drop not null;
drop function public.convite_criar(text, text);
create function public.convite_criar(p_email text) returns jsonb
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
  insert into public.convites (resumo, email) values (sha256(convert_to(v_token, 'UTF8')), v_email) returning * into v;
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
  return public.convite_criar(v.email);
end $$;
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
create or replace function public.convite_concluir(p_token text, p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean, p_manual text default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v public.convites; v_email text := privado.email_google(); v_id text := 'i' || gen_random_uuid(); v_status text;
  k text; v_d jsonb := '{}'; v_o text[]; v_op boolean; v_l jsonb;
begin
  if not privado.limitar('token:' || coalesce(auth.uid()::text, ''), 20, 900) then
    return jsonb_build_object('erro', 'Muitas tentativas. Aguarde 15 minutos.'); end if;
  select * into v from public.convites where id = privado.convite_valido(p_token) for update;
  if v.id is null or v.concluido_em is not null or v.cancelado_em is not null then
    return jsonb_build_object('erro', 'Este convite não vale para esta conta, já foi usado ou venceu.'); end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as confirmações para concluir.'; end if;
  if coalesce(p_manual, '') !~ '^\d{4}-\d\d-\d\d$' then raise exception 'Confirme a leitura do manual. Se a opção não aparecer, abra o link do convite de novo.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra o link de novo para ler a versão atual.'; end if;
  if jsonb_typeof(p_dados) is distinct from 'object' or length(p_dados::text) > 12000 then raise exception 'Um dos campos está longo demais.'; end if;
  -- Só entram os campos conhecidos. A situação e o e-mail nunca vêm do formulário.
  foreach k in array array['nome','telefone','cep','endereco','numero','complemento','bairro','cidade','urgNome','urgTel','faculdade','docsOutros','pendencias','info'] loop
    if length(coalesce(p_dados->>k, '')) > (case when k = 'info' then 1500 else 300 end) then raise exception 'Um dos campos está longo demais.'; end if;
    v_d := v_d || jsonb_build_object(k, trim(coalesce(p_dados->>k, '')));
  end loop;
  foreach k in array array['nome','telefone','endereco','numero','complemento','bairro','cidade','urgNome','urgTel','faculdade'] loop
    if v_d->>k = '' then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  end loop;
  foreach k in array array['telefone','urgTel'] loop
    if v_d->>k !~ '^\([1-9]{2}\) 9\d{4}-\d{4}$' then raise exception 'Confira os telefones: DDD e 9 dígitos.'; end if;
  end loop;
  if v_d->>'cep' !~ '^(\d{5}-\d{3})?$' then raise exception 'Confira o CEP.'; end if;
  if not exists (select 1 from public.registros where colecao = 'faculdades' and id = v_d->>'faculdade') then raise exception 'Escolha a faculdade na lista.'; end if;
  -- Listas de escolha: valor fora da lista é recusado; vazio só onde é opcional.
  for k, v_o, v_op in select * from (values
    ('semestre', array['1º','2º','3º','4º','5º','6º','7º','8º','9º','10º','11º','12º'], false),
    ('modalidade', array['Presencial','EAD','Híbrido'], false),
    ('clinica', array['Cachoeirinha','Canoas'], false),
    ('tipo', array['Estágio básico','Estágio específico'], false),
    ('urgPar', array['Mãe','Pai','Cônjuge ou companheiro(a)','Filho(a)','Irmão ou irmã','Avó ou avô','Tio(a)','Primo(a)','Amigo(a)','Outro'], false),
    ('supDia', array['Segunda','Terça','Quarta','Quinta','Sexta'], false),
    ('supDia2', array['Segunda','Terça','Quarta','Quinta','Sexta'], true),
    ('supForma', array['Presencial','On-line','Indiferente'], false)) x loop
    if not (coalesce(p_dados->>k, '') = any (v_o) or (v_op and coalesce(p_dados->>k, '') = '')) then raise exception 'Preencha todos os campos obrigatórios.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  for k, v_o, v_op in select * from (values
    ('dias', array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado'], true),
    ('docs', array['Termo de Compromisso de Estágio','Plano de Atividades','Convênio ou termo institucional','Documentação da faculdade','Documentação do local de estágio','Seguro','Nenhum até agora'], false)) x loop
    v_l := coalesce(p_dados->k, '[]');
    if jsonb_typeof(v_l) <> 'array' or not to_jsonb(v_o) @> v_l or jsonb_array_length(v_l) > cardinality(v_o) or (not v_op and v_l = '[]') then raise exception 'Preencha todos os campos obrigatórios.'; end if;
    v_d := v_d || jsonb_build_object(k, v_l);
  end loop;
  if v_d->'docs' ? 'Nenhum até agora' and jsonb_array_length(v_d->'docs') > 1 then raise exception 'Confira os documentos entregues.'; end if;
  foreach k in array array['nascimento','inicio','fim'] loop
    if coalesce(p_dados->>k, '') !~ '^(19|20)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then raise exception 'Confira as datas.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  if v_d->>'nascimento' > to_char((now() at time zone 'America/Sao_Paulo') - interval '18 years', 'YYYY-MM-DD') then raise exception 'É preciso ter 18 anos ou mais.'; end if;
  if v_d->>'fim' <= v_d->>'inicio' then raise exception 'O término precisa ser depois do início.'; end if;
  foreach k in array array['supHora','supHora2'] loop
    if coalesce(p_dados->>k, '') !~ '^(([01]\d|2[0-3]):[0-5]\d)?$' then raise exception 'Confira os horários.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  if v_d->>'supHora' = '' or (v_d->>'supDia2' = '') <> (v_d->>'supHora2' = '') or v_d->>'supDia2' = v_d->>'supDia' then raise exception 'Confira os dias e horários da supervisão.'; end if;
  foreach k in array array['meta','semanal'] loop
    if jsonb_typeof(p_dados->k) is distinct from 'number' or (p_dados->>k)::numeric not between 0.5 and 5000 then raise exception 'Confira as horas.'; end if;
    v_d := v_d || jsonb_build_object(k, p_dados->k);
  end loop;
  if (v_d->>'semanal')::numeric > 40 then raise exception 'A carga horária semanal não pode passar de 40 horas.'; end if;
  if (v_d->>'semanal')::numeric > (v_d->>'meta')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
  perform pg_advisory_xact_lock(hashtext('ficha:' || v_email));
  if privado.eh_adm() or exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email) then
    raise exception 'Esta conta já tem cadastro no sistema.'; end if;
  -- Com e-mail pré-cadastrado o acesso é imediato; sem ele, espera a autorização manual.
  v_status := case when v.email is not null then 'Ativo' else 'Aguardando autorização' end;
  insert into public.registros (colecao, id, dados) values ('estagiarios', v_id, v_d || jsonb_build_object(
    'email', v_email, 'status', v_status));
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, convite, manual)
    values (v_email, v_id, p_versao, true, true, v.id, p_manual)
    on conflict (email, versao) do update set estagiario = excluded.estagiario, quando = now(), convite = excluded.convite, manual = excluded.manual;
  update public.convites set concluido_em = now(), estagiario = v_id where id = v.id;
  return jsonb_build_object('status', v_status);
end $$;

-- ---------- Horas ----------
-- O estagiário só alcança as próprias horas, sempre por estas funções. Dos atendimentos, recebe apenas a soma.
create function public.minhas_horas() returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'meta', (select dados->'meta' from public.registros where colecao = 'estagiarios' and id = v_est),
    'atendimentos', (select coalesce(sum(case when jsonb_typeof(dados->'duracao') = 'number' then (dados->>'duracao')::numeric end), 0) / 60
      from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = v_est and dados->>'situacao' = 'Realizado'),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'horas', dados->'horas', 'atividade', dados->>'atividade', 'obs', coalesce(dados->>'obs', ''))
      order by dados->>'data' desc, atualizado_em desc), '[]') from public.registros where colecao = 'horas' and dados->>'estagiario' = v_est));
end $$;
create function public.horas_salvar(p_id text, p_data date, p_horas numeric, p_atividade text, p_obs text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_id text := coalesce(p_id, 'h' || gen_random_uuid()); v_dia numeric;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('horas:' || v_est, 100, 3600) then raise exception 'Muitos registros em pouco tempo. Tente de novo em uma hora.'; end if;
  if p_data is null or p_data < date '2020-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  if p_horas is null or p_horas not between 0.25 and 24 or p_horas * 4 <> trunc(p_horas * 4) then raise exception 'Confira a quantidade de horas. Use partes de 15 minutos, como 0,25 ou 1,5.'; end if;
  if p_atividade is null or p_atividade <> all (array['Supervisão','Grupo terapêutico','Reunião','Estudo','Observação','Outra']) then raise exception 'Escolha a atividade.'; end if;
  if length(coalesce(p_obs, '')) > 500 then raise exception 'As observações passam de 500 caracteres.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || v_est));
  if p_id is not null and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est) then
    raise exception 'Registro não encontrado.'; end if;
  select coalesce(sum((dados->>'horas')::numeric), 0) into v_dia from public.registros
    where colecao = 'horas' and dados->>'estagiario' = v_est and dados->>'data' = p_data::text and id <> v_id;
  if v_dia + p_horas > 24 then raise exception 'Os registros deste dia passam de 24 horas.'; end if;
  insert into public.registros (colecao, id, dados) values ('horas', v_id, jsonb_build_object(
    'estagiario', v_est, 'data', p_data::text, 'horas', p_horas, 'atividade', p_atividade, 'obs', trim(coalesce(p_obs, ''))))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;
create function public.horas_excluir(p_id text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  delete from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est;
  if not found then raise exception 'Registro não encontrado.'; end if;
end $$;

revoke all on function public.convite_criar(text), public.minhas_horas(), public.horas_salvar(text, date, numeric, text, text), public.horas_excluir(text) from public, anon;
grant execute on function public.convite_criar(text), public.minhas_horas(), public.horas_salvar(text, date, numeric, text, text), public.horas_excluir(text) to authenticated;
commit;
