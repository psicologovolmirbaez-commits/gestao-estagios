-- Faculdades cadastradas pelo administrador e revisão dos campos do cadastro por convite.
begin;
alter table public.registros drop constraint registros_colecao_check;
alter table public.registros add constraint registros_colecao_check
  check (colecao in ('estagiarios','grupos','faculdades','horas','pacientes','atendimentos','reunioes','estudos','config'));

-- O convidado recebe só o nome das faculdades, junto com os dados do próprio convite.
create or replace function public.convite_ver(p_token text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v public.convites;
begin
  if not privado.limitar('token:' || coalesce(auth.uid()::text, ''), 20, 900) then
    return jsonb_build_object('erro', 'Muitas tentativas. Aguarde 15 minutos.'); end if;
  select * into v from public.convites where id = privado.convite_valido(p_token);
  if v.id is null then return jsonb_build_object('erro', 'Este convite não vale para esta conta, já foi usado ou venceu.'); end if;
  return jsonb_build_object('clinica', v.clinica, 'tipo', v.tipo, 'direto', v.email is not null,
    'grupo', (select dados->>'nome' from public.registros where colecao = 'grupos' and id = v.grupo),
    'faculdades', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', dados->>'nome') order by lower(dados->>'nome')), '[]') from public.registros where colecao = 'faculdades'),
    'politica', (select jsonb_build_object('versao', versao, 'texto', texto) from public.politicas where versao = privado.politica_atual()));
end $$;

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
  -- Só entram os campos conhecidos. Clínica, grupo e situação vêm do convite, nunca do formulário.
  foreach k in array array['nome','telefone','endereco','numero','complemento','cidade','urgNome','urgTel','faculdade','docsOutros','pendencias','info'] loop
    if length(coalesce(p_dados->>k, '')) > (case when k = 'info' then 1500 else 300 end) then raise exception 'Um dos campos está longo demais.'; end if;
    v_d := v_d || jsonb_build_object(k, trim(coalesce(p_dados->>k, '')));
  end loop;
  foreach k in array array['nome','telefone','endereco','numero','complemento','cidade','urgNome','urgTel','faculdade'] loop
    if v_d->>k = '' then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  end loop;
  foreach k in array array['telefone','urgTel'] loop
    if v_d->>k !~ '^\([1-9]{2}\) 9\d{4}-\d{4}$' then raise exception 'Confira os telefones: DDD e 9 dígitos.'; end if;
  end loop;
  if not exists (select 1 from public.registros where colecao = 'faculdades' and id = v_d->>'faculdade') then raise exception 'Escolha a faculdade na lista.'; end if;
  -- Listas de escolha: valor fora da lista é recusado; vazio só onde é opcional.
  for k, v_o, v_op in select * from (values
    ('semestre', array['1º','2º','3º','4º','5º','6º','7º','8º','9º','10º','11º','12º'], false),
    ('modalidade', array['Presencial','EAD','Híbrido'], false),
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
  if v_d->>'fim' < v_d->>'inicio' then raise exception 'Confira as datas.'; end if;
  foreach k in array array['supHora','supHora2'] loop
    if coalesce(p_dados->>k, '') !~ '^(([01]\d|2[0-3]):[0-5]\d)?$' then raise exception 'Confira os horários.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  if v_d->>'supHora' = '' or (v_d->>'supDia2' = '') <> (v_d->>'supHora2' = '') or v_d->>'supDia2' = v_d->>'supDia' then raise exception 'Confira os dias e horários da supervisão.'; end if;
  foreach k in array array['meta','semanal'] loop
    if jsonb_typeof(p_dados->k) is distinct from 'number' or (p_dados->>k)::numeric not between 0.5 and 5000 then raise exception 'Confira as horas.'; end if;
    v_d := v_d || jsonb_build_object(k, p_dados->k);
  end loop;
  perform pg_advisory_xact_lock(hashtext('ficha:' || v_email));
  if privado.eh_adm() or exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email) then
    raise exception 'Esta conta já tem cadastro no sistema.'; end if;
  -- Com e-mail pré-cadastrado o acesso é imediato; sem ele, espera a autorização manual.
  v_status := case when v.email is not null then 'Ativo' else 'Aguardando autorização' end;
  insert into public.registros (colecao, id, dados) values ('estagiarios', v_id, v_d || jsonb_build_object(
    'email', v_email, 'clinica', v.clinica, 'grupo', coalesce(v.grupo, ''), 'status', v_status));
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, convite)
    values (v_email, v_id, p_versao, true, true, v.id)
    on conflict (email, versao) do update set estagiario = excluded.estagiario, quando = now(), convite = excluded.convite;
  update public.convites set concluido_em = now(), estagiario = v_id where id = v.id;
  return jsonb_build_object('status', v_status);
end $$;
commit;
