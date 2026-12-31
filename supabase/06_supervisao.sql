-- Supervisão com horário marcado, do estágio específico.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

-- Dias, horário e duração da supervisão. O psicólogo muda no site; sem isso, vale o padrão daqui e de REGRA em telas/horarios-supervisao.js.
create or replace function privado.supervisao_regra() returns jsonb language sql stable security definer set search_path = '' as $$
  select '{"dias":["Segunda","Terça","Quarta","Quinta","Sexta"],"inicio":"08:00","fim":"18:00","duracao":50}'::jsonb
    || coalesce((select dados from public.registros where colecao = 'config' and id = 'supervisao'), '{}')
$$;

create or replace function public.supervisao_regra_salvar(p_dados jsonb, p_versao timestamptz) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if privado.versao_de('config', 'supervisao') is distinct from p_versao then raise exception 'Os horários mudaram depois que você abriu. Feche e abra de novo para ver como estão.'; end if;
  insert into public.registros (colecao, id, dados) values ('config', 'supervisao', privado.regra_conferida(p_dados))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = clock_timestamp();
end $$;

-- O que ocupa o psicólogo ou o estagiário em um período. Reunião sem duração informada conta como 1 hora. Ela não impede marcar, mas o aluno não recebe o horário dela como livre.
-- Encontro on-line fica sem clínica, porque não exige deslocamento.
create or replace function privado.ocupado(p_est text, p_de date, p_ate date) returns table (ini timestamp, fim timestamp, clinica text)
  language sql stable security definer set search_path = '' as $$
  select t.ini, t.ini + coalesce(nullif(r.dados->>'duracao', '')::numeric, 60) * interval '1 minute',
    case when r.dados->>'forma' = 'On-line' then null else r.dados->>'clinica' end
  from public.registros r
  cross join lateral (select case when r.dados->>'hora' <> '' then ((r.dados->>'data') || ' ' || (r.dados->>'hora'))::timestamp end as ini) t
  where r.dados->>'data' between p_de::text and p_ate::text and t.ini is not null and (
    (r.colecao = 'atendimentos' and r.dados->>'situacao' <> 'Cancelado' and (r.dados->>'estagiario' = p_est
      or (lower(trim(r.dados->>'psicologo')) = (select lower(privado.responsavel()))
        and (r.dados->>'estagiario' = '' or r.dados->'participa' = 'true'))))
    or r.colecao = 'reunioes'
    or (r.colecao = 'supervisoes' and r.dados->>'situacao' in ('Pedida', 'Confirmada')))
$$;

-- Os horários livres de um período, já com o intervalo entre as clínicas.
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

create or replace function privado.meu_especifico() returns text language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not exists (select 1 from public.registros where colecao = 'estagiarios' and id = v_est and dados->>'tipo' = 'Estágio específico') then
    raise exception 'O pedido de supervisão é só para o estágio específico.'; end if;
  return v_est;
end $$;

-- Duas semanas de horários livres. Devolve só os horários de início, nunca o motivo de um horário não aparecer. "volatile" deixa a API gravar o contador do limite de uso.
create or replace function public.supervisao_horarios(p_de date, p_online boolean) returns jsonb
  language plpgsql volatile security definer set search_path = '' as $$
declare v_est text := privado.meu_especifico(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_de date := greatest(coalesce(p_de, v_hoje), v_hoje);
begin
  if v_de > v_hoje + 60 then raise exception 'Escolha uma data nos próximos dois meses.'; end if;
  return jsonb_build_object('de', v_de, 'duracao', privado.supervisao_regra()->'duracao',
    'clinica', (select dados->>'clinica' from public.registros where colecao = 'estagiarios' and id = v_est),
    'dias', (select coalesce(jsonb_agg(jsonb_build_object('data', d::date, 'horas', (select coalesce(jsonb_agg(to_char(l.ini, 'HH24:MI') order by l.ini), '[]')
        from privado.livres(v_est, d::date, d::date, coalesce(p_online, false)) l)) order by d), '[]')
      from generate_series(v_de::timestamp, v_de + 13, interval '1 day') d
      where privado.supervisao_regra()->'dias' ? (array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'])[extract(isodow from d)::int]));
end $$;

create or replace function public.supervisao_pedir(p_data date, p_hora text, p_online boolean, p_obs text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_especifico(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_data is null or p_data not between v_hoje and v_hoje + 74 or coalesce(p_hora, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Escolha o dia e o horário.'; end if;
  if length(p_obs) > 500 then raise exception 'Use até 500 letras no assunto.'; end if;
  if not privado.limitar('supervisao:' || v_est, 20, 86400) then raise exception 'Muitos pedidos em um dia. Tente amanhã.'; end if;
  -- Um pedido de cada vez, para dois estagiários não ficarem com o mesmo horário.
  perform pg_advisory_xact_lock(hashtext('supervisao'));
  if (select count(*) from public.registros where colecao = 'supervisoes' and dados->>'estagiario' = v_est and dados->>'situacao' = 'Pedida' and dados->>'data' >= v_hoje::text) >= 3 then
    raise exception 'Você já tem 3 pedidos esperando resposta.'; end if;
  if not exists (select 1 from privado.livres(v_est, p_data, p_data, coalesce(p_online, false)) where to_char(ini, 'HH24:MI') = p_hora) then
    raise exception 'Este horário não está mais livre. Escolha outro.'; end if;
  insert into public.registros (colecao, id, dados) values ('supervisoes', 's' || gen_random_uuid(), jsonb_build_object('estagiario', v_est,
    'clinica', (select dados->>'clinica' from public.registros where colecao = 'estagiarios' and id = v_est), 'data', p_data::text, 'hora', p_hora,
    'duracao', privado.supervisao_regra()->'duracao', 'forma', case when p_online then 'On-line' else 'Presencial' end, 'situacao', 'Pedida', 'obs', trim(coalesce(p_obs, '')), 'resposta', ''));
end $$;

-- Quem é do básico não pede, mas pode cancelar a que o psicólogo marcou. p_versao vem de minha_semana: se o horário mudou, o aluno vê o novo antes de cancelar.
create or replace function public.supervisao_cancelar(p_id text, p_versao timestamptz) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v public.registros;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  select * into v from public.registros where colecao = 'supervisoes' and id = p_id and dados->>'estagiario' = v_est for update;
  if v.id is null or v.dados->>'situacao' not in ('Pedida', 'Confirmada')
    or concat(v.dados->>'data', ' ', v.dados->>'hora') <= to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') then
    raise exception 'Esta supervisão não pode mais ser cancelada.'; end if;
  if v.atualizado_em is distinct from p_versao then raise exception 'Esta supervisão mudou depois que você abriu. Veja como está agora.'; end if;
  update public.registros set dados = dados || '{"situacao":"Cancelada"}', atualizado_em = clock_timestamp() where colecao = 'supervisoes' and id = p_id;
end $$;

-- O código do cadastro diz de quem ele veio e nunca muda: supervisao_pedir cria com "s" e as telas do psicólogo com "i". Mesma regra de pedidaPeloAluno() em regras/atendimento.js.
create or replace function privado.pedida_pelo_estagiario(p_id text) returns boolean language sql immutable set search_path = '' as $$ select p_id ~ '^s[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' $$;

create or replace function public.supervisao_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('supervisoes', p_id, p_dados, p_versao) $$;

-- Resposta ao pedido do estagiário. Só vale enquanto ele ainda espera resposta.
create or replace function public.supervisao_responder(p_id text, p_situacao text, p_resposta text, p_versao timestamptz) returns jsonb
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
  return privado.gravar_evento('supervisoes', p_id, v.dados || jsonb_build_object('situacao', p_situacao, 'resposta', trim(coalesce(p_resposta, ''))), p_versao);
end $$;
