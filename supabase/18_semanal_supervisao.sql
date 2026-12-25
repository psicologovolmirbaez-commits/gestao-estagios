-- Relatórios do estágio básico (semanal e seminário) e supervisão com horário marcado no estágio específico.
-- Rodar depois de 16_nota_nova_versao.sql. O número 17 está reservado para a cópia semanal.
begin;

-- ---------- Relatórios ----------
alter table public.relatorios drop constraint relatorios_tipo_check;
alter table public.relatorios add constraint relatorios_tipo_check
  check (tipo in ('Semanal','Seminário','Relatório','Atendimento','Parcial','Final','Resenha de estudo'));
-- Nomes de quem fez o relatório semanal junto. É só uma informação para o psicólogo: os colegas não ganham acesso ao relatório.
alter table public.relatorios add column colegas text check (length(colegas) <= 300);

-- Igual à versão anterior, mas cada tipo de estágio só cria os seus relatórios: semanal e seminário no básico, relatório no específico. Os antigos continuam aceitando novas versões.
create or replace function public.relatorio_reservar(p_relatorio uuid, p_tipo text, p_titulo text, p_periodo text, p_sem_pacientes boolean, p_ext text, p_mime text, p_tamanho integer) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v_est text := privado.meu_estagiario(); v public.relatorios; v_f jsonb; v_n integer; v_ver uuid; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_nome text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if p_relatorio is null and p_tipo is null then raise exception 'Escolha o tipo do relatório.'; end if;
  if p_sem_pacientes is not true then raise exception 'Confirme a orientação sobre citar pacientes.'; end if;
  if p_ext not in ('pdf','doc','docx') then raise exception 'Envie o arquivo em PDF ou Word.'; end if;
  if not privado.limitar('envio:' || v_est || ':' || v_hoje, 10, 86400) then
    return jsonb_build_object('erro', 'Você atingiu o limite de 10 envios por dia. Tente amanhã.'); end if;
  delete from public.relatorio_versoes w using public.relatorios r where w.relatorio = r.id and r.estagiario = v_est and w.drive_id is null and w.criada_em < now() - interval '10 minutes';
  delete from public.relatorios r where r.estagiario = v_est and r.situacao = 'Enviando' and not exists (select 1 from public.relatorio_versoes w where w.relatorio = r.id);
  if p_relatorio is null then
    if p_tipo <> all (case when (select dados->>'tipo' from public.registros where colecao = 'estagiarios' and id = v_est) = 'Estágio básico'
      then array['Semanal','Seminário'] else array['Relatório'] end) then
      raise exception 'Este tipo de relatório não é do seu estágio.'; end if;
    insert into public.relatorios (estagiario, tipo, titulo, periodo) values (v_est, p_tipo, trim(p_titulo), trim(p_periodo)) returning * into v;
  else
    select * into v from public.relatorios where id = p_relatorio and estagiario = v_est for update;
    if v.id is null or v.situacao not in ('Enviado','Devolvido') then raise exception 'Este relatório não aceita uma nova versão agora.'; end if;
    if exists (select 1 from public.relatorio_versoes where relatorio = v.id and drive_id is null) then raise exception 'Já há um envio deste relatório em andamento. Aguarde alguns minutos.'; end if;
  end if;
  select dados into v_f from public.registros where colecao = 'estagiarios' and id = v_est;
  select coalesce(max(numero), 0) + 1 into v_n from public.relatorio_versoes where relatorio = v.id;
  v_nome := v_hoje || '_' || trim(regexp_replace(v.titulo, '[\\/:*?"<>|[:cntrl:]]', '-', 'g')) || '_v' || v_n || '.' || p_ext;
  insert into public.relatorio_versoes (relatorio, numero, nome, mime, tamanho) values (v.id, v_n, v_nome, p_mime, p_tamanho) returning id into v_ver;
  return jsonb_build_object('versao', v_ver, 'relatorio', v.id, 'nome', v_nome, 'caminho', jsonb_build_array('Relatórios', v_f->>'clinica',
    extract(year from v.criado_em at time zone 'America/Sao_Paulo') || '-' || case when extract(month from v.criado_em at time zone 'America/Sao_Paulo') <= 6 then 1 else 2 end,
    regexp_replace((v_f->>'nome') || ' (' || (v_f->>'email') || ')', '[\\/:*?"<>|[:cntrl:]]', '-', 'g'), v.tipo));
end $$;

create function public.relatorio_colegas(p_id uuid, p_colegas text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(p_colegas)) > 300 then raise exception 'Use até 300 letras nos nomes dos colegas.'; end if;
  update public.relatorios set colegas = nullif(trim(p_colegas), '')
    where id = p_id and estagiario = privado.meu_estagiario() and tipo = 'Semanal' and situacao <> 'Enviando';
  if not found then raise exception 'Relatório não encontrado.'; end if;
end $$;

-- ---------- Supervisão ----------
alter table public.registros drop constraint registros_colecao_check;
alter table public.registros add constraint registros_colecao_check
  check (colecao in ('estagiarios','faculdades','horas','pacientes','atendimentos','supervisoes','reunioes','estudos','config'));

-- Dias, horário e duração da supervisão. O psicólogo muda no site; sem isso, vale o padrão daqui e de REGRA em relatorios.js.
create function privado.supervisao_regra() returns jsonb language sql stable security definer set search_path = '' as $$
  select '{"dias":["Segunda","Terça","Quarta","Quinta","Sexta"],"inicio":"08:00","fim":"18:00","duracao":50}'::jsonb
    || coalesce((select dados from public.registros where colecao = 'config' and id = 'supervisao'), '{}')
$$;

-- O que ocupa o psicólogo ou o estagiário em um período. Reunião não tem duração no cadastro: conta como 1 hora.
-- Encontro on-line fica sem clínica, porque não exige deslocamento. Mesmas regras de ocupacoes() em app.js.
create function privado.ocupado(p_est text, p_de date, p_ate date) returns table (ini timestamp, fim timestamp, clinica text)
  language sql stable security definer set search_path = '' as $$
  select t.ini, t.ini + case when r.colecao = 'reunioes' then interval '60 minutes'
      when jsonb_typeof(r.dados->'duracao') = 'number' then (r.dados->>'duracao')::numeric * interval '1 minute' else interval '50 minutes' end,
    case when r.dados->>'forma' = 'On-line' then null else r.dados->>'clinica' end
  from public.registros r
  cross join lateral (select case when pg_input_is_valid(concat(r.dados->>'data', ' ', nullif(r.dados->>'hora', '')), 'timestamp') and r.dados->>'hora' <> ''
    then concat(r.dados->>'data', ' ', r.dados->>'hora')::timestamp end as ini) t
  where r.dados->>'data' between p_de::text and p_ate::text and t.ini is not null and (
    (r.colecao = 'atendimentos' and r.dados->>'situacao' is distinct from 'Cancelado' and (r.dados->>'estagiario' = p_est
      or (lower(trim(coalesce(nullif(r.dados->>'psicologo', ''), 'Volmir Baez'))) = 'volmir baez'
        and (coalesce(r.dados->>'estagiario', '') = '' or r.dados->'participa' is distinct from 'false'::jsonb))))
    or r.colecao = 'reunioes'
    or (r.colecao = 'supervisoes' and r.dados->>'situacao' in ('Pedida', 'Confirmada')))
$$;

create function privado.livres(p_est text, p_de date, p_ate date, p_online boolean) returns table (ini timestamp)
  language sql stable security definer set search_path = '' as $$
  with g as (select privado.supervisao_regra() as r),
  c as (select (r->>'duracao')::int * interval '1 minute' as dura, (r->>'inicio')::time as abre, (r->>'fim')::time as fecha, r->'dias' as dias,
    case when not p_online then (select dados->>'clinica' from public.registros where colecao = 'estagiarios' and id = p_est) end as clinica from g),
  o as materialized (select * from privado.ocupado(p_est, p_de, p_ate))
  select v.ini from c, generate_series(p_de::timestamp, p_ate::timestamp, interval '1 day') d,
    generate_series(d + c.abre, d + c.fecha - c.dura, interval '30 minutes') v(ini)
  where c.dias ? (array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'])[extract(isodow from d)::int]
    and v.ini > now() at time zone 'America/Sao_Paulo'
    and not exists (select 1 from o cross join lateral (select case when o.clinica <> c.clinica then interval '20 minutes' else interval '0' end as folga) f
      where v.ini < o.fim + f.folga and o.ini < v.ini + c.dura + f.folga)
$$;

create function privado.meu_especifico() returns text language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not exists (select 1 from public.registros where colecao = 'estagiarios' and id = v_est and dados->>'tipo' = 'Estágio específico') then
    raise exception 'O pedido de supervisão é só para o estágio específico.'; end if;
  return v_est;
end $$;

-- Duas semanas de horários livres. Devolve só os horários de início, nunca o motivo de um horário não aparecer.
create function public.supervisao_horarios(p_de date, p_online boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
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

create function public.supervisao_pedir(p_data date, p_hora text, p_online boolean, p_obs text) returns void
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

create function public.supervisao_cancelar(p_id text) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  update public.registros set dados = dados || '{"situacao":"Cancelada"}', atualizado_em = now()
    where colecao = 'supervisoes' and id = p_id and dados->>'estagiario' = privado.meu_especifico() and dados->>'situacao' in ('Pedida', 'Confirmada')
      and concat(dados->>'data', ' ', dados->>'hora') > to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI');
  if not found then raise exception 'Esta supervisão não pode mais ser cancelada.'; end if;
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
      from public.registros where colecao = 'reunioes' and jsonb_typeof(dados->'presentes') = 'array' and dados->'presentes' ? v_est and dados->>'data' between v_de and v_ate),
    -- As supervisões da semana e todas as que ainda vão acontecer, para acompanhar os pedidos.
    'supervisoes', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'hora', dados->>'hora', 'duracao', dados->'duracao', 'clinica', dados->>'clinica',
        'forma', dados->>'forma', 'situacao', dados->>'situacao', 'resposta', coalesce(dados->>'resposta', '')) order by dados->>'data', dados->>'hora'), '[]')
      from public.registros where colecao = 'supervisoes' and dados->>'estagiario' = v_est
        and (dados->>'data' between v_de and v_ate or dados->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text)));
end $$;

-- ---------- Quem pode chamar o quê ----------
revoke all on function privado.supervisao_regra(), privado.ocupado(text, date, date), privado.livres(text, date, date, boolean), privado.meu_especifico() from public, anon, authenticated;
revoke all on function public.relatorio_colegas(uuid, text), public.supervisao_horarios(date, boolean), public.supervisao_pedir(date, text, boolean, text), public.supervisao_cancelar(text) from public, anon;
grant execute on function public.relatorio_colegas(uuid, text), public.supervisao_horarios(date, boolean), public.supervisao_pedir(date, text, boolean, text), public.supervisao_cancelar(text) to authenticated;
commit;
