-- Serviços da agenda: atendimentos e supervisões gravados pelo administrador.
-- O site manda só os dados do formulário. Quem pede vem do login, e as regras são conferidas aqui, na mesma transação que grava.
-- A tela repete as regras para avisar antes. Mudou aqui, mude também conflito() e confereInicio() em app.js.
-- Rodar depois de 20_email_unico.sql e antes de publicar o site que usa estas funções.
begin;

-- ---------- Regras ----------
-- Quem fica ocupado por um evento, em pares [chave, nome]. Mesma regra de pessoas() e pessoasSup() em app.js.
create function privado.gente(p_colecao text, p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with nomes as (
    select x.id, coalesce((select dados->>'nome' from public.registros where colecao = 'estagiarios' and id = x.id), 'Cadastro excluído') as nome, x.n
    from (select p->>'estagiario' as id, 1::bigint as n where p_colecao <> 'reunioes' and coalesce(p->>'estagiario', '') <> ''
      union all select t.v, t.n from jsonb_array_elements_text(case when p_colecao = 'reunioes' and jsonb_typeof(p->'presentes') = 'array' then p->'presentes' else '[]' end) with ordinality t(v, n)) x),
  psi as (select case when p_colecao = 'atendimentos' then coalesce(nullif(p->>'psicologo', ''), 'Volmir Baez') else 'Volmir Baez' end as nome
    where p_colecao <> 'atendimentos' or coalesce(p->>'estagiario', '') = '' or p->'participa' is distinct from 'false'::jsonb)
  select coalesce(jsonb_agg(jsonb_build_array(chave, nome) order by ordem), '[]') from (
    select id as chave, nome, n as ordem from nomes
    union all select 'psi:' || lower(trim(nome)), nome, case when p_colecao = 'reunioes' then 0 else 2 end from psi) t
$$;

-- Primeiro choque de horário de um atendimento ou de uma supervisão, já com o aviso para a pessoa. Nulo quando está livre.
-- Cancelado não ocupa. Supervisão só ocupa depois de confirmada. Entre clínicas, sobram pelo menos 20 minutos; on-line não exige deslocamento.
-- Reunião não tem duração: conta como 1 hora, e só para a supervisão.
create function privado.choque(p_colecao text, p_id text, p jsonb) returns text language sql stable security definer set search_path = '' as $$
  with eu as (select ini, ini + (p->>'duracao')::numeric * interval '1 minute' as fim, privado.gente(p_colecao, p) as gente,
      case when p_colecao = 'supervisoes' and p->>'forma' = 'On-line' then '' else coalesce(p->>'clinica', '') end as local
    from (select concat(p->>'data', ' ', p->>'hora')::timestamp as ini) t
    where case when p_colecao = 'supervisoes' then p->>'situacao' = 'Confirmada' else p->>'situacao' is distinct from 'Cancelado' end),
  outros as (select r.colecao, r.id, r.dados, t.ini,
      t.ini + case when r.colecao = 'reunioes' then 60 when jsonb_typeof(r.dados->'duracao') = 'number' then (r.dados->>'duracao')::numeric else 0 end * interval '1 minute' as fim,
      case when r.colecao = 'supervisoes' and r.dados->>'forma' = 'On-line' then '' else coalesce(r.dados->>'clinica', '') end as local
    from public.registros r
    cross join lateral (select case when r.dados->>'hora' <> '' and pg_input_is_valid(concat(r.dados->>'data', ' ', r.dados->>'hora'), 'timestamp')
      then concat(r.dados->>'data', ' ', r.dados->>'hora')::timestamp end as ini) t
    where t.ini is not null and not (r.colecao = p_colecao and r.id = p_id) and (
      (r.colecao = 'atendimentos' and r.dados->>'situacao' is distinct from 'Cancelado')
      or (r.colecao = 'supervisoes' and r.dados->>'situacao' = 'Confirmada')
      or (r.colecao = 'reunioes' and p_colecao = 'supervisoes'))),
  achado as (select o.*, eu.ini < o.fim and o.ini < eu.fim as cruza,
      p_colecao = 'atendimentos' and o.colecao = 'atendimentos' and coalesce(p->>'paciente', '') <> '' and o.dados->>'paciente' = p->>'paciente' as mesmo_paciente,
      (select g->>1 from jsonb_array_elements(privado.gente(o.colecao, o.dados)) with ordinality x(g, n)
        where exists (select 1 from jsonb_array_elements(eu.gente) m where m->>0 = g->>0) order by n limit 1) as pessoa
    from eu join outros o on true
    cross join lateral (select case when o.local <> '' and eu.local <> '' and o.local <> eu.local then interval '20 minutes' else interval '0' end as folga) t
    where eu.ini < o.fim + t.folga and o.ini < eu.fim + t.folga)
  select case when cruza then 'Conflito de horário: ' else 'Intervalo curto entre as clínicas: ' end
    || case when mesmo_paciente then nome_paciente || ' já tem atendimento com ' || (select string_agg(g->>1, ' e ' order by n) from jsonb_array_elements(privado.gente(colecao, dados)) with ordinality x(g, n))
      else pessoa || ' já está ' || case colecao when 'atendimentos' then 'no atendimento de ' || nome_paciente
        when 'supervisoes' then 'na supervisão de ' || (privado.gente(colecao, dados)->0->>1) else 'na reunião ' || lower(dados->>'tipo') end end
    || ' em ' || to_char(ini, 'DD/MM/YYYY') || ', das ' || to_char(ini, 'HH24:MI') || ' às ' || to_char(fim, 'HH24:MI') || ', ' || case when local = '' then 'on-line' else 'em ' || local end || '.'
    || case when cruza then '' else ' Entre uma clínica e outra, deixe pelo menos 20 minutos.' end
  from (select a.*, coalesce((select dados->>'nome' from public.registros where colecao = 'pacientes' and id = a.dados->>'paciente'), 'Cadastro excluído') as nome_paciente from achado a) a
  where mesmo_paciente or pessoa is not null
  order by array_position(array['atendimentos','supervisoes','reunioes'], colecao), ini desc, id limit 1
$$;

-- Os dados que o cadastro tem agora ou tinha quando foi excluído. Quem já estava nele pode continuar, mesmo com alta ou fora do estágio.
create function privado.dados_de(p_colecao text, p_id text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select dados from public.registros where colecao = p_colecao and id = p_id),
    (select antes from public.historico where colecao = p_colecao and registro = p_id and acao = 'excluiu' order by id desc limit 1))
$$;

-- Confere o que atendimento e supervisão têm em comum e devolve só os campos conhecidos.
create function privado.evento_conferido(p_colecao text, p_id text, p jsonb) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  v_antes jsonb := coalesce(privado.dados_de(p_colecao, p_id), '{}'); v_est jsonb; v_id_est text := coalesce(p->>'estagiario', ''); v_min numeric;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  if coalesce(p->>'clinica', '') <> all (array['Cachoeirinha','Canoas']) then raise exception 'Escolha a clínica.'; end if;
  if coalesce(p->>'data', '') !~ '^20\d\d-\d\d-\d\d$' or not pg_input_is_valid(p->>'data', 'date') then raise exception 'Confira a data.'; end if;
  if coalesce(p->>'hora', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Confira o horário.'; end if;
  if jsonb_typeof(p->'duracao') is distinct from 'number' then raise exception 'A duração precisa ser maior que zero.'; end if;
  v_min := (p->>'duracao')::numeric;
  if v_min <= 0 then raise exception 'A duração precisa ser maior que zero.'; end if;
  if v_min > 1440 or v_min <> trunc(v_min) then raise exception 'Confira a duração, em minutos inteiros.'; end if;
  if length(coalesce(p->>'obs', '')) > 5000 then raise exception 'O texto passa de 5.000 letras.'; end if;
  if v_id_est <> '' then
    select dados into v_est from public.registros where colecao = 'estagiarios' and id = v_id_est;
    if v_est is null then raise exception 'O estagiário não está mais cadastrado.'; end if;
    if v_id_est is distinct from v_antes->>'estagiario' and v_est->>'status' is distinct from 'Ativo' then
      raise exception 'Só estagiários ativos podem ser marcados.'; end if;
    if (v_id_est is distinct from v_antes->>'estagiario' or p->>'clinica' is distinct from v_antes->>'clinica') and v_est->>'clinica' is distinct from p->>'clinica' then
      raise exception 'O estagiário não é desta clínica.'; end if;
  end if;
  return jsonb_build_object('clinica', p->>'clinica', 'data', p->>'data', 'hora', p->>'hora', 'duracao', v_min, 'estagiario', v_id_est, 'obs', trim(coalesce(p->>'obs', '')));
end $$;

-- Grava um evento já conferido. p_versao é o "atualizado_em" que a tela tinha ao abrir o formulário (nulo quando é novo).
-- Se alguém mudou o cadastro nesse meio tempo, nada é gravado.
create function privado.gravar_evento(p_colecao text, p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_atual timestamptz; v_nova timestamptz := clock_timestamp(); v_aviso text;
begin
  select atualizado_em into v_atual from public.registros where colecao = p_colecao and id = p_id for update;
  if v_atual is distinct from p_versao then
    raise exception 'Este cadastro mudou depois que você abriu. Feche e abra de novo para ver como está.'; end if;
  v_aviso := privado.choque(p_colecao, p_id, p_dados);
  if v_aviso is not null then raise exception '%', v_aviso; end if;
  insert into public.registros (colecao, id, dados, atualizado_em) values (p_colecao, p_id, p_dados, v_nova)
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em;
  return jsonb_build_object('dados', p_dados, 'versao', v_nova);
end $$;

-- Uma gravação da agenda de cada vez. É a mesma trava de supervisao_pedir: dois pedidos juntos não ficam com o mesmo horário.
create function privado.travar_agenda() returns void language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtext('supervisao'))
$$;

-- ---------- Serviços ----------
create function public.atendimento_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_antes jsonb; v_pac jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  v := privado.evento_conferido('atendimentos', p_id, p_dados);
  v_antes := coalesce(privado.dados_de('atendimentos', p_id), '{}');
  select dados into v_pac from public.registros where colecao = 'pacientes' and id = p_dados->>'paciente';
  if v_pac is null then raise exception 'Escolha um paciente cadastrado.'; end if;
  if p_dados->>'paciente' is distinct from v_antes->>'paciente' and v_pac->>'status' is distinct from 'Em tratamento' then
    raise exception 'Só pacientes em tratamento podem ser marcados.'; end if;
  if (p_dados->>'paciente' is distinct from v_antes->>'paciente' or v->>'clinica' is distinct from v_antes->>'clinica') and v_pac->>'clinica' is distinct from v->>'clinica' then
    raise exception 'O paciente não é desta clínica.'; end if;
  if coalesce(v_pac->>'inicio', '') = '' then
    raise exception 'Preencha o início do tratamento na ficha de % antes de marcar o atendimento.', v_pac->>'nome'; end if;
  if v->>'data' < v_pac->>'inicio' then
    raise exception 'A data do atendimento não pode ser anterior ao início do tratamento, %.', to_char((v_pac->>'inicio')::date, 'DD/MM/YYYY'); end if;
  if trim(coalesce(p_dados->>'psicologo', '')) = '' or length(p_dados->>'psicologo') > 300 then raise exception 'Informe o psicólogo encarregado.'; end if;
  if coalesce(p_dados->>'situacao', '') <> all (array['Agendado','Realizado','Faltou','Cancelado']) then raise exception 'Escolha a situação.'; end if;
  v := v || jsonb_build_object('paciente', p_dados->>'paciente', 'psicologo', trim(p_dados->>'psicologo'),
    'participa', p_dados->'participa' is distinct from 'false'::jsonb, 'situacao', p_dados->>'situacao');
  -- "Agendado" ou "Realizado" sai do horário, não do que a tela mandou.
  return privado.gravar_evento('atendimentos', p_id, v || jsonb_build_object('situacao', privado.situacao_atendimento(v)), p_versao);
end $$;

-- Troca só a situação. O resto do atendimento fica como está no banco, mesmo que a tela esteja desatualizada.
create function public.atendimento_situacao(p_id text, p_situacao text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_antes jsonb; v_nova timestamptz := clock_timestamp(); v_aviso text;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if coalesce(p_situacao, '') <> all (array['Agendado','Realizado','Faltou','Cancelado']) then raise exception 'Escolha a situação.'; end if;
  select dados into v_antes from public.registros where colecao = 'atendimentos' and id = p_id for update;
  if v_antes is null then raise exception 'Este atendimento não existe mais.'; end if;
  v := v_antes || jsonb_build_object('situacao', p_situacao);
  v := v || jsonb_build_object('situacao', privado.situacao_atendimento(v));
  -- Sair de "Cancelado" volta a ocupar o horário.
  if v_antes->>'situacao' = 'Cancelado' then
    v_aviso := privado.choque('atendimentos', p_id, v);
    if v_aviso is not null then raise exception '%', v_aviso; end if;
  end if;
  update public.registros set dados = v, atualizado_em = v_nova where colecao = 'atendimentos' and id = p_id;
  return jsonb_build_object('dados', v, 'versao', v_nova);
end $$;

create function public.supervisao_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  v := privado.evento_conferido('supervisoes', p_id, p_dados);
  if v->>'estagiario' = '' then raise exception 'Escolha o estagiário.'; end if;
  if coalesce(p_dados->>'forma', '') <> all (array['Presencial','On-line']) then raise exception 'Escolha a forma.'; end if;
  if coalesce(p_dados->>'situacao', '') <> all (array['Pedida','Confirmada','Recusada','Cancelada']) then raise exception 'Escolha a situação.'; end if;
  if length(coalesce(p_dados->>'resposta', '')) > 5000 then raise exception 'O texto passa de 5.000 letras.'; end if;
  return privado.gravar_evento('supervisoes', p_id, v || jsonb_build_object('forma', p_dados->>'forma', 'situacao', p_dados->>'situacao',
    'resposta', trim(coalesce(p_dados->>'resposta', ''))), p_versao);
end $$;

-- Resposta ao pedido do estagiário. Só vale enquanto ele ainda espera resposta.
create function public.supervisao_responder(p_id text, p_situacao text, p_resposta text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v public.registros;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if coalesce(p_situacao, '') <> all (array['Confirmada','Recusada']) then raise exception 'Confirme ou recuse o pedido.'; end if;
  if length(coalesce(p_resposta, '')) > 500 then raise exception 'Use até 500 letras no recado.'; end if;
  select * into v from public.registros where colecao = 'supervisoes' and id = p_id for update;
  if v.id is null then raise exception 'Este pedido não existe mais.'; end if;
  if v.dados->>'situacao' = 'Cancelada' then raise exception 'Este pedido foi cancelado e não pode mais ser respondido.'; end if;
  if v.dados->>'situacao' is distinct from 'Pedida' then raise exception 'Este pedido já foi respondido.'; end if;
  return privado.gravar_evento('supervisoes', p_id, v.dados || jsonb_build_object('situacao', p_situacao, 'resposta', trim(coalesce(p_resposta, ''))), v.atualizado_em);
end $$;

-- ---------- Quem pode chamar o quê ----------
revoke all on function privado.gente(text, jsonb), privado.choque(text, text, jsonb), privado.dados_de(text, text), privado.evento_conferido(text, text, jsonb),
  privado.gravar_evento(text, text, jsonb, timestamptz), privado.travar_agenda() from public, anon, authenticated;
revoke all on function public.atendimento_salvar(text, jsonb, timestamptz), public.atendimento_situacao(text, text),
  public.supervisao_salvar(text, jsonb, timestamptz), public.supervisao_responder(text, text, text) from public, anon;
grant execute on function public.atendimento_salvar(text, jsonb, timestamptz), public.atendimento_situacao(text, text),
  public.supervisao_salvar(text, jsonb, timestamptz), public.supervisao_responder(text, text, text) to authenticated;
notify pgrst, 'reload schema';
commit;
