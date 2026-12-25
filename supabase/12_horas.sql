-- Horas em quatro atividades, iguais para os dois tipos de estágio, e faculdades que não contam estudo e relatórios.
-- Rodar depois de 11_revisao.sql.
begin;
-- Registros com os nomes antigos passam para os novos. "Outra" não tem equivalente: fica como está até alguém editar.
update public.registros set dados = jsonb_set(dados, '{atividade}', to_jsonb(case dados->>'atividade'
    when 'Grupo terapêutico' then 'Grupo de atendimento' when 'Observação' then 'Observação da rotina'
    when 'Estudo' then 'Estudo e relatórios' else 'Supervisão e reuniões' end))
  where colecao = 'horas' and dados->>'atividade' in ('Supervisão', 'Reunião', 'Grupo terapêutico', 'Observação', 'Estudo');

-- "estudo" diz se a faculdade do próprio estagiário conta estudo e relatórios. Sem marcação, conta.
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
      from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = v_est and dados->>'situacao' = 'Realizado'),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'horas', dados->'horas', 'atividade', dados->>'atividade', 'obs', coalesce(dados->>'obs', ''))
      order by dados->>'data' desc, atualizado_em desc), '[]') from public.registros where colecao = 'horas' and dados->>'estagiario' = v_est));
end $$;

create or replace function public.horas_salvar(p_id text, p_data date, p_horas numeric, p_atividade text, p_obs text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_id text := coalesce(p_id, 'h' || gen_random_uuid()); v_dia numeric;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('horas:' || v_est, 100, 3600) then raise exception 'Muitos registros em pouco tempo. Tente de novo em uma hora.'; end if;
  if p_data is null or p_data < date '2020-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  if p_horas is null or p_horas not between 0.25 and 24 or p_horas * 4 <> trunc(p_horas * 4) then raise exception 'Confira a quantidade de horas. Use partes de 15 minutos, como 0,25 ou 1,5.'; end if;
  if length(coalesce(p_obs, '')) > 500 then raise exception 'As observações passam de 500 caracteres.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || v_est));
  if p_id is not null and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est) then
    raise exception 'Registro não encontrado.'; end if;
  -- Um registro antigo pode manter a atividade que já tinha.
  if p_atividade is null or (p_atividade <> all (array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios'])
    and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'atividade' = p_atividade)) then raise exception 'Escolha a atividade.'; end if;
  select coalesce(sum((dados->>'horas')::numeric), 0) into v_dia from public.registros
    where colecao = 'horas' and dados->>'estagiario' = v_est and dados->>'data' = p_data::text and id <> v_id;
  if v_dia + p_horas > 24 then raise exception 'Os registros deste dia passam de 24 horas.'; end if;
  insert into public.registros (colecao, id, dados) values ('horas', v_id, jsonb_build_object(
    'estagiario', v_est, 'data', p_data::text, 'horas', p_horas, 'atividade', p_atividade, 'obs', trim(coalesce(p_obs, ''))))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;
commit;
