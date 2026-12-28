-- Entre um compromisso em uma clínica e outro na outra, o intervalo mínimo passa de 20 minutos para 1 hora. Nenhum dado muda.
begin;
-- O número fica só aqui. Mudou, mude também TROCA em app.js.
create function privado.troca() returns interval language sql immutable set search_path = '' as $$ select interval '1 hour' $$;
revoke all on function privado.troca() from public, anon, authenticated;

-- Igual à versão da 28, com privado.troca().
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

-- Igual à versão da 18, com privado.troca().
create or replace function privado.livres(p_est text, p_de date, p_ate date, p_online boolean) returns table (ini timestamp)
  language sql stable security definer set search_path = '' as $$
  with g as (select privado.supervisao_regra() as r),
  c as (select (r->>'duracao')::int * interval '1 minute' as dura, (r->>'inicio')::time as abre, (r->>'fim')::time as fecha, r->'dias' as dias,
    case when not p_online then (select dados->>'clinica' from public.registros where colecao = 'estagiarios' and id = p_est) end as clinica from g),
  o as materialized (select * from privado.ocupado(p_est, p_de, p_ate))
  select v.ini from c, generate_series(p_de::timestamp, p_ate::timestamp, interval '1 day') d,
    generate_series(d + c.abre, d + c.fecha - c.dura, interval '30 minutes') v(ini)
  where c.dias ? (array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'])[extract(isodow from d)::int]
    and v.ini > now() at time zone 'America/Sao_Paulo'
    and not exists (select 1 from o cross join lateral (select case when o.clinica <> c.clinica then privado.troca() else interval '0' end as folga) f
      where v.ini < o.fim + f.folga and o.ini < v.ini + c.dura + f.folga)
$$;
commit;
