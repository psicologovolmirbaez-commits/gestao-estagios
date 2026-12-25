-- Cadastro por convite com os campos da ficha de cadastro e acompanhamento do estágio.
create or replace function public.convite_concluir(p_token text, p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean) returns jsonb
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
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as duas confirmações para concluir.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra o link de novo para ler a versão atual.'; end if;
  if jsonb_typeof(p_dados) is distinct from 'object' or length(p_dados::text) > 12000 then raise exception 'Um dos campos está longo demais.'; end if;
  -- Só entram os campos conhecidos. Clínica, tipo, grupo e situação vêm do convite, nunca do formulário.
  foreach k in array array['nome','telefone','endereco','numero','cidade','urgNome','urgPar','urgTel','faculdade','disciplina','supHoras','restricao','docsOutros','pendencias','aulas','obsHoras','info'] loop
    if length(coalesce(p_dados->>k, '')) > (case when k in ('aulas','obsHoras','info') then 1500 else 300 end) then raise exception 'Um dos campos está longo demais.'; end if;
    v_d := v_d || jsonb_build_object(k, trim(coalesce(p_dados->>k, '')));
  end loop;
  foreach k in array array['nome','telefone','urgNome','urgPar','urgTel','faculdade'] loop
    if v_d->>k = '' then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  end loop;
  -- Listas de escolha: valor fora da lista é recusado; vazio só onde é opcional.
  for k, v_o, v_op in select * from (values
    ('semestre', array['1º','2º','3º','4º','5º','6º','7º','8º','9º','10º','11º','12º'], false),
    ('modalidade', array['Presencial','EAD','Híbrido'], false),
    ('supPeriodo', array['Manhã','Tarde','Noite'], false),
    ('supForma', array['Presencial','On-line','Indiferente'], false),
    ('registro', array['Ficha de frequência','Sistema da faculdade','Planilha','Outra'], true)) x loop
    if not (coalesce(p_dados->>k, '') = any (v_o) or (v_op and coalesce(p_dados->>k, '') = '')) then raise exception 'Preencha todos os campos obrigatórios.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  for k, v_o, v_op in select * from (values
    ('dias', array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado'], false),
    ('supDias', array['Segunda','Terça','Quarta','Quinta','Sexta'], false),
    ('docs', array['Termo de Compromisso de Estágio','Plano de Atividades','Convênio ou termo institucional','Documentação da faculdade','Documentação do local de estágio','Seguro'], true)) x loop
    v_l := coalesce(p_dados->k, '[]');
    if jsonb_typeof(v_l) <> 'array' or not to_jsonb(v_o) @> v_l or jsonb_array_length(v_l) > cardinality(v_o) or (not v_op and v_l = '[]') then raise exception 'Preencha todos os campos obrigatórios.'; end if;
    v_d := v_d || jsonb_build_object(k, v_l);
  end loop;
  for k, v_op in select * from (values ('nascimento', false), ('inicio', false), ('fim', true)) x loop
    if not (coalesce(p_dados->>k, '') ~ '^(19|20)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' or (v_op and coalesce(p_dados->>k, '') = '')) then raise exception 'Confira as datas.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  if v_d->>'nascimento' > current_date::text or (v_d->>'fim' <> '' and v_d->>'fim' < v_d->>'inicio') then raise exception 'Confira as datas.'; end if;
  foreach k in array array['horaIni','horaFim'] loop
    if coalesce(p_dados->>k, '') !~ '^(([01]\d|2[0-3]):[0-5]\d)?$' then raise exception 'Confira os horários.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  for k, v_op in select * from (values ('meta', false), ('horasAntes', false), ('semanal', true)) x loop
    if v_op and coalesce(p_dados->>k, '') = '' then v_d := v_d || jsonb_build_object(k, ''); continue; end if;
    if jsonb_typeof(p_dados->k) is distinct from 'number' or (p_dados->>k)::numeric not between 0 and 5000 then raise exception 'Confira as horas.'; end if;
    v_d := v_d || jsonb_build_object(k, p_dados->k);
  end loop;
  perform pg_advisory_xact_lock(hashtext('ficha:' || v_email));
  if privado.eh_adm() or exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email) then
    raise exception 'Esta conta já tem cadastro no sistema.'; end if;
  -- Com e-mail pré-cadastrado o acesso é imediato; sem ele, espera a autorização manual.
  v_status := case when v.email is not null then 'Ativo' else 'Aguardando autorização' end;
  insert into public.registros (colecao, id, dados) values ('estagiarios', v_id, v_d || jsonb_build_object(
    'email', v_email, 'clinica', v.clinica, 'tipo', v.tipo, 'grupo', coalesce(v.grupo, ''), 'status', v_status));
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, convite)
    values (v_email, v_id, p_versao, true, true, v.id)
    on conflict (email, versao) do update set estagiario = excluded.estagiario, quando = now(), convite = excluded.convite;
  update public.convites set concluido_em = now(), estagiario = v_id where id = v.id;
  return jsonb_build_object('status', v_status);
end $$;
