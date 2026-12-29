-- Atendimentos e choque de horário.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

-- Intervalo entre um compromisso em uma clínica e outro na outra. No banco, o número fica só aqui. Mudou, mude também TROCA em regras/conflito.js.
create or replace function privado.troca() returns interval language sql immutable set search_path = '' as $$ select interval '1 hour' $$;

-- O atendimento passa de "Agendado" a "Realizado" sozinho quando o horário termina, no fuso de São Paulo. O psicólogo só marca as exceções. Mesma regra de situacao() em regras/atendimento.js.
create or replace function privado.situacao_atendimento(p jsonb) returns text
  language sql stable set search_path = '' as $$
  select case when p->>'situacao' in ('Faltou', 'Cancelado') then p->>'situacao'
    when ((p->>'data') || ' ' || (p->>'hora'))::timestamp + (p->>'duracao')::numeric * interval '1 minute' <= now() at time zone 'America/Sao_Paulo' then 'Realizado'
    else 'Agendado' end
$$;

-- Quem fica ocupado por um evento, em pares [chave, nome]. Mesma regra de regras/conflito.js.
create or replace function privado.gente(p_colecao text, p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with nomes as (
    select x.id, coalesce((select dados->>'nome' from privado.fichas where id = x.id), 'Cadastro excluído') as nome, x.n
    from (select p->>'estagiario' as id, 1::bigint as n where p_colecao <> 'reunioes' and p->>'estagiario' <> ''
      union all select t.v, t.n from jsonb_array_elements_text(case when p_colecao = 'reunioes' then p->'presentes' else '[]' end) with ordinality t(v, n)) x),
  psi as (select case when p_colecao = 'atendimentos' then p->>'psicologo' else privado.responsavel() end as nome
    where p_colecao <> 'atendimentos' or p->>'estagiario' = '' or p->'participa' = 'true')
  select coalesce(jsonb_agg(jsonb_build_array(chave, nome) order by ordem), '[]') from (
    select id as chave, nome, n as ordem from nomes
    union all select 'psi:' || lower(trim(nome)), nome, case when p_colecao = 'reunioes' then 0 else 2 end from psi) t
$$;

-- Primeiro choque de horário de um atendimento ou de uma supervisão, já com o aviso para a pessoa. Nulo quando está livre.
-- Cancelado não ocupa. Supervisão só ocupa depois de confirmada. Entre clínicas, sobra o intervalo de privado.troca(); on-line não exige deslocamento.
-- Reunião não tem duração: conta como 1 hora, e só para a supervisão. Olha só os dias vizinhos, porque um evento dura no máximo 24 horas.
-- A tela repete em conflito(), de regras/conflito.js. Mudou aqui, mude também lá.
create or replace function privado.choque(p_colecao text, p_id text, p jsonb) returns text language sql stable security definer set search_path = '' as $$
  with eu as (select ini, ini + (p->>'duracao')::numeric * interval '1 minute' as fim, privado.gente(p_colecao, p) as gente,
      case when p_colecao = 'supervisoes' and p->>'forma' = 'On-line' then '' else p->>'clinica' end as local
    from (select concat(p->>'data', ' ', p->>'hora')::timestamp as ini) t
    where case when p_colecao = 'supervisoes' then p->>'situacao' = 'Confirmada' else p->>'situacao' <> 'Cancelado' end),
  outros as (select r.colecao, r.id, r.dados, t.ini,
      t.ini + case when r.colecao = 'reunioes' then 60 else (r.dados->>'duracao')::numeric end * interval '1 minute' as fim,
      case when r.colecao = 'supervisoes' and r.dados->>'forma' = 'On-line' then '' else r.dados->>'clinica' end as local
    from public.registros r
    cross join lateral (select case when r.dados->>'hora' <> '' then ((r.dados->>'data') || ' ' || (r.dados->>'hora'))::timestamp end as ini) t
    where r.dados->>'data' between ((p->>'data')::date - 2)::text and ((p->>'data')::date + 2)::text and t.ini is not null and not (r.colecao = p_colecao and r.id = p_id) and (
      (r.colecao = 'atendimentos' and r.dados->>'situacao' <> 'Cancelado')
      or (r.colecao = 'supervisoes' and r.dados->>'situacao' = 'Confirmada')
      or (r.colecao = 'reunioes' and p_colecao = 'supervisoes'))),
  achado as (select o.*, eu.ini < o.fim and o.ini < eu.fim as cruza,
      p_colecao = 'atendimentos' and o.colecao = 'atendimentos' and o.dados->>'paciente' = p->>'paciente' as mesmo_paciente,
      (select g->>1 from jsonb_array_elements(privado.gente(o.colecao, o.dados)) with ordinality x(g, n)
        where exists (select 1 from jsonb_array_elements(eu.gente) m where m->>0 = g->>0) order by n limit 1) as pessoa
    from eu join outros o on true
    cross join lateral (select case when o.local <> '' and eu.local <> '' and o.local <> eu.local then privado.troca() else interval '0' end as folga) t
    where eu.ini < o.fim + t.folga and o.ini < eu.fim + t.folga)
  select case when cruza then 'Conflito de horário: ' else 'Intervalo curto entre as clínicas: ' end
    || case when mesmo_paciente then nome_paciente || ' já tem atendimento com ' || (select string_agg(g->>1, ' e ' order by n) from jsonb_array_elements(privado.gente(colecao, dados)) with ordinality x(g, n))
      else pessoa || ' já está ' || case colecao when 'atendimentos' then 'no atendimento de ' || nome_paciente
        when 'supervisoes' then 'na supervisão de ' || (privado.gente(colecao, dados)->0->>1) else 'na reunião ' || lower(dados->>'tipo') end end
    || ' em ' || to_char(ini, 'DD/MM/YYYY') || ', das ' || to_char(ini, 'HH24:MI') || ' às ' || to_char(fim, 'HH24:MI') || ', ' || case when local = '' then 'on-line' else 'em ' || local end || '.'
    || case when cruza then '' else ' Entre uma clínica e outra, deixe pelo menos ' || (extract(epoch from privado.troca()) / 60)::int || ' minutos.' end
  from (select a.*, coalesce((select dados->>'nome' from public.registros where colecao = 'pacientes' and id = a.dados->>'paciente'), 'Cadastro excluído') as nome_paciente from achado a) a
  where mesmo_paciente or pessoa is not null
  order by array_position(array['atendimentos','supervisoes','reunioes'], colecao), ini desc, id limit 1
$$;

create or replace function public.atendimento_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('atendimentos', p_id, p_dados, p_versao) $$;

-- Troca só a situação. O resto do atendimento fica como está no banco, mesmo que a tela esteja desatualizada.
create or replace function public.atendimento_situacao(p_id text, p_situacao text) returns jsonb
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
