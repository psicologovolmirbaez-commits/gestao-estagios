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

-- Ninguém falta antes da hora marcada. A tela só oferece "Faltou" a partir dela, em opcoesDeSituacao(), de regras/atendimento.js.
create or replace function privado.conferir_falta(p jsonb) returns void language plpgsql stable set search_path = '' as $$
begin
  if p->>'situacao' = 'Faltou' and ((p->>'data') || ' ' || (p->>'hora'))::timestamp > now() at time zone 'America/Sao_Paulo' then
    raise exception '"Faltou" só pode ser marcado a partir do horário do atendimento.'; end if;
end $$;

-- Quem fica ocupado por um evento, em pares [chave, nome]. Mesma regra de regras/conflito.js.
create or replace function privado.gente(p_colecao text, p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with nomes as (
    select x.id, coalesce((select dados->>'nome' from privado.fichas where id = x.id), 'Cadastro excluído') as nome, x.n
    from (select p->>'estagiario' as id, 1 as n where p->>'estagiario' <> '') x),
  psi as (select case when p_colecao = 'atendimentos' then p->>'psicologo' else privado.responsavel() end as nome
    where p_colecao <> 'atendimentos' or p->>'estagiario' = '' or p->'participa' = 'true')
  select coalesce(jsonb_agg(jsonb_build_array(chave, nome) order by ordem), '[]') from (
    select id as chave, nome, n as ordem from nomes
    union all select 'psi:' || lower(trim(nome)), nome, 2 from psi) t
$$;

-- Primeiro choque de horário de um atendimento ou de uma supervisão, já com o aviso para a pessoa. Nulo quando está livre.
-- Cancelado não ocupa. Supervisão só ocupa depois de confirmada. Entre clínicas, sobra o intervalo de privado.troca(); on-line não exige deslocamento.
-- Reunião nunca impede: a tela só avisa, em avisoReuniao(), de regras/conflito.js. Olha só os dias vizinhos, porque um evento dura no máximo 24 horas.
-- A tela repete em conflito(), de regras/conflito.js. Mudou aqui, mude também lá.
create or replace function privado.choque(p_colecao text, p_id text, p jsonb) returns text language sql stable security definer set search_path = '' as $$
  with eu as (select ini, ini + (p->>'duracao')::numeric * interval '1 minute' as fim, privado.gente(p_colecao, p) as gente,
      case when p_colecao = 'supervisoes' and p->>'forma' = 'On-line' then '' else p->>'clinica' end as local
    from (select concat(p->>'data', ' ', p->>'hora')::timestamp as ini) t
    where case when p_colecao = 'supervisoes' then p->>'situacao' = 'Confirmada' else p->>'situacao' <> 'Cancelado' end),
  outros as (select r.colecao, r.id, r.dados, t.ini,
      t.ini + (r.dados->>'duracao')::numeric * interval '1 minute' as fim,
      case when r.colecao = 'supervisoes' and r.dados->>'forma' = 'On-line' then '' else r.dados->>'clinica' end as local
    from public.registros r
    cross join lateral (select case when r.dados->>'hora' <> '' then ((r.dados->>'data') || ' ' || (r.dados->>'hora'))::timestamp end as ini) t
    where r.dados->>'data' between ((p->>'data')::date - 2)::text and ((p->>'data')::date + 2)::text and t.ini is not null and not (r.colecao = p_colecao and r.id = p_id) and (
      (r.colecao = 'atendimentos' and r.dados->>'situacao' <> 'Cancelado')
      or (r.colecao = 'supervisoes' and r.dados->>'situacao' = 'Confirmada'))),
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
        else 'na supervisão de ' || (privado.gente(colecao, dados)->0->>1) end end
    || ' em ' || to_char(ini, 'DD/MM/YYYY') || ', das ' || to_char(ini, 'HH24:MI') || ' às ' || to_char(fim, 'HH24:MI') || ', ' || case when local = '' then 'on-line' else 'em ' || local end || '.'
    || case when cruza then '' else ' Entre uma clínica e outra, deixe pelo menos ' || (extract(epoch from privado.troca()) / 60)::int || ' minutos.' end
  from (select a.*, coalesce((select dados->>'nome' from public.registros where colecao = 'pacientes' and id = a.dados->>'paciente'), 'Cadastro excluído') as nome_paciente from achado a) a
  where mesmo_paciente or pessoa is not null
  order by array_position(array['atendimentos','supervisoes'], colecao), ini desc, id limit 1
$$;

create or replace function public.atendimento_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('atendimentos', p_id, p_dados, p_versao) $$;

-- Troca só a situação. O resto do atendimento fica como está no banco, mesmo que a tela esteja desatualizada.
create or replace function public.atendimento_situacao(p_id text, p_situacao text, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_antes jsonb; v_nova timestamptz := clock_timestamp(); v_aviso text;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if coalesce(p_situacao, '') <> all (array['Agendado','Realizado','Faltou','Cancelado']) then raise exception 'Escolha a situação.'; end if;
  select dados into v_antes from public.registros where colecao = 'atendimentos' and id = p_id for update;
  if v_antes is null then raise exception 'Este atendimento não existe mais.'; end if;
  perform privado.conferir_versao('atendimentos', p_id, p_versao);
  v := v_antes || jsonb_build_object('situacao', p_situacao);
  perform privado.conferir_falta(v);
  v := v || jsonb_build_object('situacao', privado.situacao_atendimento(v));
  -- Sair de "Cancelado" volta a ocupar o horário.
  if v_antes->>'situacao' = 'Cancelado' then
    perform privado.conferir_reativacao('atendimentos', v_antes, v);
    v_aviso := privado.choque('atendimentos', p_id, v);
    if v_aviso is not null then raise exception '%', v_aviso; end if;
  end if;
  update public.registros set dados = v, atualizado_em = v_nova where colecao = 'atendimentos' and id = p_id;
  return jsonb_build_object('dados', v, 'versao', v_nova);
end $$;

-- Atendimento que se repete: cada data é um atendimento comum, e os da mesma repetição têm o mesmo código em "serie".
-- O código começa com "r", ou com "d" quando a repetição tem vários dias por semana, que vai só até 2 meses.
-- Grava todas as datas ou nenhuma. A tela mostra antes as que têm conflito, e a pessoa escolhe. Mesmo limite de limiteRepetir() em regras/repeticao.js.
create or replace function public.atendimento_repetir(p_dados jsonb, p_datas date[]) returns integer language plpgsql security definer set search_path = '' as $$
declare d date; v_datas date[] := array(select distinct x from unnest(p_datas) x where x is not null order by x); v_varios boolean; v_serie text; v jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if jsonb_typeof(p_dados) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  if cardinality(v_datas) < 2 or cardinality(v_datas) is distinct from cardinality(p_datas) then raise exception 'Escolha pelo menos duas datas.'; end if;
  v_varios := exists (select 1 from unnest(v_datas) x where (x - v_datas[1]) % 7 <> 0);
  v_serie := case when v_varios then 'd' else 'r' end || gen_random_uuid();
  if v_varios and v_datas[cardinality(v_datas)] > v_datas[1] + interval '2 months' then raise exception 'Com vários dias por semana, a repetição vai até 2 meses depois da primeira data.'; end if;
  if v_datas[cardinality(v_datas)] > v_datas[1] + interval '6 months' then raise exception 'A repetição vai até 6 meses depois da primeira data.'; end if;
  foreach d in array v_datas loop
    v := privado.conferido('atendimentos', '{}', p_dados || jsonb_build_object('data', d::text, 'situacao', 'Agendado'), false) || jsonb_build_object('serie', v_serie);
    perform privado.gravar_evento('atendimentos', 'i' || gen_random_uuid(), v, null);
  end loop;
  return cardinality(v_datas);
end $$;

-- Os próximos da mesma repetição que ainda vão acontecer. Mesma regra de seguintes() em regras/repeticao.js.
create or replace function privado.serie_seguintes(p_id text) returns setof public.registros language sql stable security definer set search_path = '' as $$
  select r.* from public.registros a join public.registros r on r.colecao = 'atendimentos' and r.id <> a.id and r.dados->>'serie' = a.dados->>'serie'
  where a.colecao = 'atendimentos' and a.id = p_id and a.dados->>'serie' <> '' and privado.situacao_atendimento(r.dados) = 'Agendado'
    and concat(r.dados->>'data', ' ', r.dados->>'hora') > concat(a.dados->>'data', ' ', a.dados->>'hora')
  order by r.dados->>'data', r.dados->>'hora', r.id
$$;

-- Aplica a mudança de um atendimento também aos seguintes da repetição, ou a nenhum. Só passa adiante o que mudou neste: o que já era diferente nos outros fica.
-- Mudar a data empurra os seguintes pelo mesmo número de dias, menos com vários dias por semana: a sexta iria para o sábado. "Faltou" é só deste; "Cancelado" vale para todos.
create or replace function public.atendimento_serie_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb; v jsonb; v_muda jsonb; v_dias integer; v_ids text[]; i text; v_dado jsonb; v_aviso text;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  v_antes := privado.dados_de('atendimentos', p_id);
  if v_antes is null then raise exception 'Este atendimento não existe mais.'; end if;
  perform privado.conferir_versao('atendimentos', p_id, p_versao);
  v := privado.conferido('atendimentos', v_antes, p_dados, false);
  v_dias := (v->>'data')::date - (v_antes->>'data')::date;
  if v_dias <> 0 and v_antes->>'serie' like 'd%' then raise exception 'Nesta repetição, a data só muda em um atendimento por vez.'; end if;
  select coalesce(jsonb_object_agg(key, value), '{}') into v_muda from jsonb_each(v) where key not in ('data', 'situacao') and value is distinct from v_antes->key;
  if v->>'situacao' = 'Cancelado' and v_antes->>'situacao' <> 'Cancelado' then v_muda := v_muda || '{"situacao":"Cancelado"}'; end if;
  v_ids := array(select id from privado.serie_seguintes(p_id));
  update public.registros set dados = v, atualizado_em = clock_timestamp() where colecao = 'atendimentos' and id = p_id;
  foreach i in array v_ids loop
    v_dado := privado.dados_de('atendimentos', i);
    v_dado := privado.conferido('atendimentos', v_dado, v_dado || v_muda || jsonb_build_object('data', ((v_dado->>'data')::date + v_dias)::text), false);
    update public.registros set dados = v_dado, atualizado_em = clock_timestamp() where colecao = 'atendimentos' and id = i;
  end loop;
  -- O horário é conferido só depois de todos mudarem, para um não esbarrar no lugar antigo do outro.
  foreach i in array p_id || v_ids loop
    v_aviso := privado.choque('atendimentos', i, privado.dados_de('atendimentos', i));
    if v_aviso is not null then raise exception 'Nada foi alterado. %', v_aviso; end if;
  end loop;
  return 1 + cardinality(v_ids);
end $$;

create or replace function public.atendimento_serie_excluir(p_id text, p_versao timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids text[];
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if p_versao is null then raise exception 'Este cadastro mudou depois que você abriu. Feche e abra de novo para ver como está.'; end if;
  perform privado.conferir_versao('atendimentos', p_id, p_versao);
  v_ids := p_id || array(select id from privado.serie_seguintes(p_id));
  delete from public.registros where colecao = 'atendimentos' and id = any (v_ids);
  return cardinality(v_ids);
end $$;
