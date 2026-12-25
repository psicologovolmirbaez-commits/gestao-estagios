-- O atendimento passa de "Agendado" a "Realizado" sozinho quando o horário termina, no fuso de São Paulo.
-- O psicólogo só marca as exceções: "Faltou" e "Cancelado". Mesma regra de situacao() em app.js.
-- Rodar depois de 14_horas_minutos.sql.
begin;
create function privado.situacao_atendimento(p jsonb) returns text
  language sql stable set search_path = '' as $$
  select case when p->>'situacao' in ('Faltou', 'Cancelado') then p->>'situacao'
    when pg_input_is_valid(concat(p->>'data', ' ', p->>'hora'), 'timestamp') and jsonb_typeof(p->'duracao') = 'number' then
      case when concat(p->>'data', ' ', p->>'hora')::timestamp + (p->>'duracao')::numeric * interval '1 minute' <= now() at time zone 'America/Sao_Paulo'
        then 'Realizado' else 'Agendado' end
    else 'Agendado' end;
$$;
revoke all on function privado.situacao_atendimento(jsonb) from public, anon, authenticated;

create or replace function public.minhas_horas() returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'meta', (select dados->'meta' from public.registros where colecao = 'estagiarios' and id = v_est),
    'estudo', not exists (select 1 from public.registros e join public.registros f on f.colecao = 'faculdades' and f.id = e.dados->>'faculdade'
      where e.colecao = 'estagiarios' and e.id = v_est and f.dados->'estudo' = 'false'::jsonb),
    'atendimentos', (select coalesce(sum(case when jsonb_typeof(dados->'duracao') = 'number' then (dados->>'duracao')::numeric end), 0) / 60
      from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = v_est and privado.situacao_atendimento(dados) = 'Realizado'),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'horas', dados->'horas', 'atividade', dados->>'atividade', 'obs', coalesce(dados->>'obs', ''))
      order by dados->>'data' desc, atualizado_em desc), '[]') from public.registros where colecao = 'horas' and dados->>'estagiario' = v_est));
end $$;

create or replace function public.minha_semana(p_inicio date) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_de text; v_ate text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if p_inicio is null or p_inicio not between date '2020-01-01' and date '2100-01-01' then raise exception 'Confira a data da semana.'; end if;
  v_de := p_inicio::text; v_ate := (p_inicio + 6)::text;
  return jsonb_build_object(
    'tipo', (select dados->>'tipo' from public.registros where colecao = 'estagiarios' and id = v_est),
    'atendimentos', (select coalesce(jsonb_agg(jsonb_build_object('data', a.dados->>'data', 'hora', a.dados->>'hora', 'duracao', a.dados->'duracao',
        'clinica', a.dados->>'clinica', 'situacao', privado.situacao_atendimento(a.dados), 'psicologo', a.dados->>'psicologo',
        'participa', a.dados->'participa' is distinct from 'false'::jsonb, 'paciente', p.dados->>'nome')), '[]')
      from public.registros a left join public.registros p on p.colecao = 'pacientes' and p.id = a.dados->>'paciente'
      where a.colecao = 'atendimentos' and a.dados->>'estagiario' = v_est and a.dados->>'data' between v_de and v_ate),
    'reunioes', (select coalesce(jsonb_agg(jsonb_build_object('data', dados->>'data', 'hora', dados->>'hora', 'clinica', dados->>'clinica', 'tipo', dados->>'tipo')), '[]')
      from public.registros where colecao = 'reunioes' and jsonb_typeof(dados->'presentes') = 'array' and dados->'presentes' ? v_est and dados->>'data' between v_de and v_ate));
end $$;

commit;
