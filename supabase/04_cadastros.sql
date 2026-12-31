-- Gravar, transferir, excluir e desfazer. A tela manda só os dados do formulário; quem pede vem do login, e as regras são conferidas na mesma transação que grava.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

-- Os dados que o cadastro tem agora. O que foi excluído volta por exclusao_desfazer ou historico_recuperar.
create or replace function privado.dados_de(p_colecao text, p_id text) returns jsonb language sql stable security definer set search_path = '' as $$
  select dados from public.registros where colecao = p_colecao and id = p_id
$$;

create or replace function privado.versao_de(p_colecao text, p_id text) returns timestamptz language sql stable security definer set search_path = '' as $$
  select case p_colecao when 'estagiarios' then (select atualizado_em from privado.fichas where id = p_id)
    else (select atualizado_em from public.registros where colecao = p_colecao and id = p_id) end
$$;

create or replace function privado.conferir_versao(p_colecao text, p_id text, p_versao timestamptz) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.registros where colecao = p_colecao and id = p_id for update;
  if p_colecao = 'estagiarios' then perform 1 from public.registros where colecao = 'pessoas' and id = privado.dados_de('estagiarios', p_id)->>'pessoa' for update; end if;
  if privado.versao_de(p_colecao, p_id) is distinct from p_versao then raise exception 'Este cadastro mudou depois que você abriu. Feche e abra de novo para ver como está.'; end if;
end $$;

-- Qual regra de unicidade foi quebrada, dito para a pessoa.
create or replace function privado.aviso_repetido(p_regra text) returns text language sql immutable set search_path = '' as $$
  select case p_regra when 'registros_um_estagio_aberto' then 'Este estagiário já tem outro estágio em aberto.' else 'Já existe uma ficha com este e-mail.' end
$$;

-- Uma gravação da agenda de cada vez. É a mesma trava de supervisao_pedir: dois pedidos juntos não ficam com o mesmo horário.
create or replace function privado.travar_agenda() returns void language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtext('supervisao'))
$$;

-- Grava um evento já conferido. p_versao é o "atualizado_em" que a tela tinha ao abrir o formulário (nulo quando é novo).
-- Se alguém mudou o cadastro nesse meio tempo, nada é gravado.
create or replace function privado.gravar_evento(p_colecao text, p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_nova timestamptz := clock_timestamp(); v_aviso text; v_primeiro text; v_regra text;
begin
  perform privado.conferir_versao(p_colecao, p_id, p_versao);
  if p_colecao in ('atendimentos', 'supervisoes') then v_aviso := privado.choque(p_colecao, p_id, p_dados); end if;
  if v_aviso is not null then raise exception '%', v_aviso; end if;
  if p_colecao = 'pacientes' then
    select min(dados->>'data') into v_primeiro from public.registros where colecao = 'atendimentos' and dados->>'paciente' = p_id and dados->>'data' < p_dados->>'inicio';
    if v_primeiro is not null then raise exception 'O início do tratamento não pode ser depois de um atendimento já registrado. O primeiro é de %.', to_char(v_primeiro::date, 'DD/MM/YYYY'); end if;
  end if;
  insert into public.registros (colecao, id, dados, atualizado_em) values (p_colecao, p_id, p_dados, v_nova)
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em;
  if p_colecao = 'estagiarios' then return (select jsonb_build_object('dados', dados, 'versao', atualizado_em) from privado.fichas where id = p_id); end if;
  return jsonb_build_object('dados', p_dados, 'versao', v_nova);
exception when unique_violation then
  get stacked diagnostics v_regra = constraint_name;
  raise exception '%', privado.aviso_repetido(v_regra);
end $$;

create or replace function privado.salvar(p_colecao text, p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  return privado.gravar_evento(p_colecao, p_id, privado.conferido(p_colecao, coalesce(privado.dados_de(p_colecao, p_id), '{}'), p_dados, false), p_versao);
end $$;

create or replace function privado.pessoa_gravar(p_id text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.registros as r (colecao, id, dados, atualizado_em) values ('pessoas', p_id, privado.conferido('pessoas', '{}', p, false), clock_timestamp())
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em where r.dados <> excluded.dados;
exception when unique_violation then raise exception 'Já existe uma ficha com este e-mail.';
end $$;

-- A pessoa sai com o último estágio dela e volta com ele.
create or replace function privado.estagio_excluir(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare v_pessoa text := privado.dados_de('estagiarios', p_id)->>'pessoa';
begin
  delete from public.registros where colecao = 'estagiarios' and id = p_id;
  delete from public.pedidos_exclusao where estagiario = p_id;
  delete from public.acessos where estagiario = p_id;
  delete from public.registros where colecao = 'pessoas' and id = v_pessoa and not exists (select 1 from public.registros where colecao = 'estagiarios' and dados->>'pessoa' = v_pessoa);
end $$;

create or replace function privado.pessoa_voltar(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if privado.dados_de('pessoas', p_id) is not null then return; end if;
  select antes into v from public.historico where colecao = 'pessoas' and registro = p_id and acao = 'excluiu' order by id desc limit 1;
  if v is null then raise exception 'Os dados pessoais deste estágio não estão mais no sistema.'; end if;
  perform privado.pessoa_gravar(p_id, v);
end $$;

create or replace function public.faculdade_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('faculdades', p_id, p_dados, p_versao) $$;

-- Cancela o que o paciente ainda tem pela frente. Realizados e faltas ficam, porque contam nas horas.
create or replace function privado.paciente_desmarcar(p_id text) returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  update public.registros set dados = dados || '{"situacao":"Cancelado"}', atualizado_em = clock_timestamp()
    where colecao = 'atendimentos' and dados->>'paciente' = p_id and privado.situacao_atendimento(dados) = 'Agendado';
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Quem deixa o tratamento sai também da agenda. p_cancelar é quantos atendimentos a pessoa viu e confirmou; se a agenda mudou, nada é gravado.
create or replace function public.paciente_salvar(p_id text, p_dados jsonb, p_versao timestamptz, p_cancelar integer default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb; v jsonb; v_n integer;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  v_antes := privado.dados_de('pacientes', p_id);
  v := privado.salvar('pacientes', p_id, p_dados, p_versao);
  if v_antes->>'status' = 'Em tratamento' and v->'dados'->>'status' <> 'Em tratamento' then
    v_n := privado.paciente_desmarcar(p_id);
    if v_n is distinct from p_cancelar then raise exception 'Este paciente tem % pela frente. Feche e abra de novo para conferir antes de salvar.', case v_n when 1 then '1 atendimento' else v_n || ' atendimentos' end; end if;
  end if;
  return v;
end $$;

-- Até quando os dados do paciente ficam guardados: cinco anos depois do último atendimento realizado ou com falta, ou do início do tratamento, se não houve nenhum. A tela repete em guardaDoPaciente(), de regras/guarda.js.
create or replace function privado.guarda_do_paciente(p_id text, p jsonb) returns date language sql stable security definer set search_path = '' as $$
  select (greatest(p->>'inicio', max(dados->>'data'))::date + interval '5 years')::date from public.registros
  where colecao = 'atendimentos' and dados->>'paciente' = p_id and privado.situacao_atendimento(dados) in ('Realizado', 'Faltou')
$$;

-- Apaga o paciente depois do prazo, também do histórico, com as observações dos atendimentos dele. Vale também para o cadastro já excluído. Não tem volta.
-- Os atendimentos ficam só com o código, porque contam nas horas dos estagiários.
create or replace function public.paciente_apagar(p_id text, p_versao timestamptz) returns void language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_fim date;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  perform privado.conferir_versao('pacientes', p_id, p_versao);
  v := privado.dados_de('pacientes', p_id);
  if v->>'status' = 'Em tratamento' then raise exception 'Este paciente está em tratamento.'; end if;
  if v is null then select antes into v from public.historico where colecao = 'pacientes' and registro = p_id and acao = 'excluiu' order by id desc limit 1; end if;
  if v is null then raise exception 'Este paciente não está mais no sistema.'; end if;
  v_fim := privado.guarda_do_paciente(p_id, v);
  if (now() at time zone 'America/Sao_Paulo')::date <= v_fim then raise exception 'Os dados deste paciente ficam guardados até %.', to_char(v_fim, 'DD/MM/YYYY'); end if;
  insert into privado.apagados (colecao, id, campos)
    select 'atendimentos', id, array['obs'] from public.registros where colecao = 'atendimentos' and dados->>'paciente' = p_id
    union select 'atendimentos', registro, array['obs'] from public.historico where colecao = 'atendimentos' and acao = 'excluiu' and antes->>'paciente' = p_id
    union all select 'pacientes', p_id, null
    on conflict (colecao, id) do update set campos = excluded.campos, quando = excluded.quando;
  update public.registros set dados = dados || '{"obs":""}', atualizado_em = clock_timestamp() where colecao = 'atendimentos' and dados->>'paciente' = p_id and dados->>'obs' <> '';
  delete from public.registros where colecao = 'pacientes' and id = p_id;
  update public.historico set antes = case when antes->>'paciente' = p_id then antes || '{"obs":""}' else antes end, depois = case when depois->>'paciente' = p_id then depois || '{"obs":""}' else depois end
    where colecao = 'atendimentos' and (antes->>'paciente' = p_id or depois->>'paciente' = p_id);
  -- A mudança que era só nas observações ficou sem nada a mostrar.
  delete from public.historico where (colecao = 'pacientes' and registro = p_id) or (colecao = 'atendimentos' and depois->>'paciente' = p_id and acao = 'alterou' and antes = depois);
  insert into public.historico (quem, acao, colecao, registro, depois) values (privado.quem(), 'apagou', 'pacientes', p_id, '{}');
end $$;

-- Muda a clínica do paciente e anota a transferência. Os atendimentos já registrados ficam como estão.
create or replace function public.paciente_transferir(p_id text, p_clinica text, p_data date) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.registros;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into v from public.registros where colecao = 'pacientes' and id = p_id for update;
  if v.id is null then raise exception 'Este paciente não está mais cadastrado.'; end if;
  if v.dados->>'status' is distinct from 'Em tratamento' then raise exception 'Só pacientes em tratamento podem ser transferidos.'; end if;
  if coalesce(p_clinica, '') <> all (array['Cachoeirinha','Canoas']) or p_clinica = v.dados->>'clinica' then raise exception 'Escolha a nova clínica.'; end if;
  if p_data is null or p_data < date '2000-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  if p_data::text < v.dados->>'inicio' then raise exception 'A transferência não pode ser anterior ao início do tratamento, %.', to_char((v.dados->>'inicio')::date, 'DD/MM/YYYY'); end if;
  return privado.gravar_evento('pacientes', p_id, v.dados || jsonb_build_object('clinica', p_clinica, 'transferencias',
    case when jsonb_typeof(v.dados->'transferencias') = 'array' then v.dados->'transferencias' else '[]' end || jsonb_build_object('de', v.dados->>'clinica', 'para', p_clinica, 'data', p_data::text)), v.atualizado_em);
end $$;

create or replace function public.reuniao_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('reunioes', p_id, p_dados, p_versao) $$;

create or replace function public.estudo_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('estudos', p_id, p_dados, p_versao) $$;

-- O que já aconteceu precisa continuar com nome.
create or replace function privado.conferir_exclusao(p_id text) returns void language plpgsql stable security definer set search_path = '' as $$
declare v text[] := privado.saida_historico(p_id);
begin
  if v <> '{}' then raise exception 'Este cadastro tem histórico (%) e não pode ser excluído. Encerre o estágio.', array_to_string(v, ', '); end if;
end $$;

-- Faculdade com estudantes não sai, em qualquer situação da ficha, porque todo estagiário pertence a uma.
-- Estagiário com histórico também não sai; sem histórico, vale a saída confirmada.
-- Excluir um paciente cancela, na mesma transação, o que ele ainda tem pela frente. Realizados e faltas ficam, porque contam nas horas.
-- Excluir supervisão é só para o que o psicólogo marcou por engano. O pedido do estagiário se recusa ou se cancela.
create or replace function public.cadastro_excluir(p_colecao text, p_id text, p_versao timestamptz, p_marca text default null, p_cancelar text[] default '{}') returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; v_saida jsonb := '{}';
begin
  perform privado.so_adm();
  if coalesce(p_colecao, '') <> all (array['estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos']) then raise exception 'Este cadastro não pode ser excluído aqui.'; end if;
  perform privado.travar_agenda();
  if p_versao is null then raise exception 'Este cadastro mudou depois que você abriu. Feche e abra de novo para ver como está.'; end if;
  perform privado.conferir_versao(p_colecao, p_id, p_versao);
  if p_colecao = 'supervisoes' and privado.pedida_pelo_estagiario(p_id) then
    raise exception 'Esta supervisão foi pedida pelo estagiário e não pode ser excluída. Recuse o pedido ou mude a situação para “Cancelada”: ele recebe o aviso.'; end if;
  if p_colecao = 'faculdades' then
    select count(*) into v_n from public.registros where colecao = 'estagiarios' and dados->>'faculdade' = p_id;
    if v_n > 0 then raise exception 'Esta faculdade não pode ser excluída, porque tem %.', case v_n when 1 then '1 estagiário vinculado' else v_n || ' estagiários vinculados' end; end if;
  end if;
  if p_colecao = 'estagiarios' then
    perform privado.conferir_exclusao(p_id);
    v_saida := privado.sair(p_id, p_marca, p_cancelar);
  end if;
  if p_colecao = 'pacientes' then
    v_n := privado.paciente_desmarcar(p_id);
  end if;
  if p_colecao = 'estagiarios' then perform privado.estagio_excluir(p_id); else delete from public.registros where colecao = p_colecao and id = p_id; end if;
  return jsonb_build_object('cancelados', v_n) || v_saida;
end $$;

-- O que foi excluído só volta para a agenda junto com quem estava nele.
create or replace function privado.conferir_volta(p_colecao text, p jsonb) returns void language plpgsql stable security definer set search_path = '' as $$
declare v_o text := case p_colecao when 'atendimentos' then 'deste atendimento' else 'desta supervisão' end;
begin
  if p_colecao = 'atendimentos' and privado.dados_de('pacientes', p->>'paciente') is null then
    raise exception 'O paciente % foi excluído. No Histórico, recupere antes o paciente.', v_o; end if;
  if p_colecao in ('atendimentos', 'supervisoes') and p->>'estagiario' <> '' and privado.dados_de('estagiarios', p->>'estagiario') is null then
    raise exception 'O estagiário % foi excluído. No Histórico, recupere antes o estagiário.', v_o; end if;
end $$;

-- Desfaz a última exclusão de um cadastro. Do paciente e do estagiário, voltam também os compromissos que mudaram com ela; do atendimento semanal, os excluídos junto. Fica de fora o que já não cabe na agenda.
create or replace function public.exclusao_desfazer(p_colecao text, p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h public.historico; a record; v_volta integer := 0; v_fica integer := 0;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into h from public.historico where colecao = p_colecao and registro = p_id and acao = 'excluiu' order by id desc limit 1;
  if h.id is null or p_colecao not in ('estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos') then raise exception 'Não há exclusão para desfazer.'; end if;
  if p_colecao = 'estagiarios' then perform privado.pessoa_voltar(h.antes->>'pessoa'); end if;
  perform privado.conferir_volta(p_colecao, h.antes);
  perform privado.gravar_evento(p_colecao, p_id, privado.conferido(p_colecao, h.antes, h.antes, true), null);
  if p_colecao in ('pacientes', 'estagiarios') then
    -- As mudanças de uma mesma transação têm o mesmo "quando" no histórico.
    for a in select x.colecao, x.registro, x.antes from public.historico x join public.registros r on r.colecao = x.colecao and r.id = x.registro and r.dados = x.depois
      where x.colecao in ('atendimentos', 'supervisoes', 'reunioes') and x.acao = 'alterou' and x.quando = h.quando
        and (x.antes->>'paciente' = p_id or x.antes->>'estagiario' = p_id or x.antes->'presentes' ? p_id) loop
      if a.colecao <> 'reunioes' and privado.choque(a.colecao, a.registro, a.antes) is not null then v_fica := v_fica + 1; continue; end if;
      update public.registros set dados = a.antes || case a.colecao when 'atendimentos' then jsonb_build_object('situacao', privado.situacao_atendimento(a.antes)) else '{}' end, atualizado_em = clock_timestamp() where colecao = a.colecao and id = a.registro;
      v_volta := v_volta + 1;
    end loop;
  end if;
  if p_colecao = 'atendimentos' and h.antes->>'serie' <> '' then
    for a in select x.registro, x.antes from public.historico x where x.colecao = 'atendimentos' and x.acao = 'excluiu' and x.quando = h.quando and x.registro <> p_id
        and x.antes->>'serie' = h.antes->>'serie' and privado.dados_de('atendimentos', x.registro) is null order by x.id loop
      if privado.choque('atendimentos', a.registro, a.antes) is not null then v_fica := v_fica + 1; continue; end if;
      perform privado.gravar_evento('atendimentos', a.registro, privado.conferido('atendimentos', a.antes, a.antes, true), null);
      v_volta := v_volta + 1;
    end loop;
  end if;
  return jsonb_build_object('atendimentos', v_volta, 'sem_horario', v_fica);
end $$;
