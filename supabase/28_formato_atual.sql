-- Fim da compatibilidade com dados antigos: todo cadastro tem todos os campos do formato atual, e toda gravação confere todos eles.
-- Converte o que já está gravado, na mesma transação. Se sobrar um cadastro fora das regras, nada é aplicado.
-- O histórico guarda o que cada cadastro era e não muda. "Recuperar" segue as regras de hoje.
-- Rodar depois de 27_historico_campo_vazio.sql e antes de publicar o site que usa este formato.
begin;

-- ---------- Formato ----------
-- Um cadastro vazio, com todos os campos. Campo opcional sem valor fica vazio, nunca ausente.
create function privado.modelo(p_colecao text) returns jsonb language sql immutable set search_path = '' as $$
  select case p_colecao
    when 'atendimentos' then '{"clinica":"","data":"","hora":"","duracao":"","estagiario":"","obs":"","paciente":"","psicologo":"","participa":true,"situacao":""}'::jsonb
    when 'supervisoes' then '{"clinica":"","data":"","hora":"","duracao":"","estagiario":"","obs":"","forma":"","situacao":"","resposta":""}'
    when 'config' then '{"dias":[],"inicio":"","fim":"","duracao":""}'
    else (select jsonb_object_agg(campo, case tipo when 'marca' then 'true'::jsonb when 'lista' then '[]' when 'presentes' then '[]' when 'arquivo' then 'null' else '""' end) from privado.campos(p_colecao))
      || case p_colecao when 'pacientes' then '{"transferencias":[]}'::jsonb else '{}' end end
$$;
create function privado.formato_certo(p_colecao text, p jsonb) returns boolean language sql immutable set search_path = '' as $$
  select array(select jsonb_object_keys(p) order by 1) = array(select jsonb_object_keys(privado.modelo(p_colecao)) order by 1)
$$;
create function privado.conferir_formato() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not privado.formato_certo(new.colecao, new.dados) then raise exception 'O cadastro não está no formato atual (%).', new.colecao; end if;
  return new;
end $$;

-- ---------- Conferência ----------
-- "Agendado" ou "Realizado" sai do horário. Mesma regra de situacao() em app.js.
create or replace function privado.situacao_atendimento(p jsonb) returns text
  language sql stable set search_path = '' as $$
  select case when p->>'situacao' in ('Faltou', 'Cancelado') then p->>'situacao'
    when ((p->>'data') || ' ' || (p->>'hora'))::timestamp + (p->>'duracao')::numeric * interval '1 minute' <= now() at time zone 'America/Sao_Paulo' then 'Realizado'
    else 'Agendado' end
$$;
-- Confere um cadastro inteiro e devolve só os campos conhecidos. O que já estava gravado não tem tratamento especial.
-- p_antes serve ao que depende do momento: quem já estava na reunião continua, e o material continua sem o arquivo que foi apagado.
-- p_antigo marca dados que já estiveram no sistema (histórico e cópia): aí não se exige que os cadastros ligados a eles ainda existam.
create or replace function privado.cadastro_conferido(p_colecao text, p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare c record; v jsonb := '{}'; x jsonb; t text; v_ok boolean; i text;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  for c in select * from privado.campos(p_colecao) loop
    x := p->c.campo; t := trim(coalesce(p->>c.campo, ''));
    if t in ('', '[]') and c.obrigatorio then raise exception 'Preencha o campo "%".', c.rotulo; end if;
    if c.tipo = 'marca' then
      if jsonb_typeof(x) is distinct from 'boolean' then raise exception 'Confira o campo "%".', c.rotulo; end if;
      v := v || jsonb_build_object(c.campo, x); continue;
    elsif c.tipo in ('lista', 'presentes') then
      x := coalesce(nullif(x, 'null'), '[]');
      if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) > 200 then raise exception 'Confira o campo "%".', c.rotulo; end if;
      for i in select * from jsonb_array_elements_text(x) loop
        if c.tipo = 'presentes' and p_antes->c.campo ? i then continue; end if;
        if c.tipo = 'lista' then v_ok := i = any (c.opcoes);
        else v_ok := exists (select 1 from public.registros where colecao = 'estagiarios' and id = i and dados->>'status' = 'Ativo' and dados->>'clinica' = p->>'clinica'); end if;
        if not v_ok then raise exception '%', case c.tipo when 'lista' then format('Confira o campo "%s".', c.rotulo) else 'Só estagiários ativos desta clínica podem ser marcados como presentes.' end; end if;
      end loop;
      v := v || jsonb_build_object(c.campo, x); continue;
    elsif c.tipo = 'arquivo' then
      v := v || jsonb_build_object(c.campo, null);
      if x is null or x = 'null' then continue; end if;
      if jsonb_typeof(x) <> 'object' or coalesce(x->>'tipo', '') <> all (array['application/pdf','video/mp4','video/webm']) or length(coalesce(x->>'nome', '')) not between 1 and 300 then raise exception 'Confira o arquivo.'; end if;
      if exists (select 1 from storage.objects where bucket_id = 'materiais' and name = x->>'id') then
        v := v || jsonb_build_object(c.campo, jsonb_build_object('id', x->>'id', 'nome', x->>'nome', 'tipo', x->>'tipo'));
      elsif not p_antigo and p_antes->c.campo is distinct from x then raise exception 'O arquivo não chegou ao sistema. Envie de novo.'; end if;
      continue;
    elsif c.tipo = 'numero' then
      if t = '' then v := v || jsonb_build_object(c.campo, ''); continue; end if;
      if jsonb_typeof(x) <> 'number' or (p->>c.campo)::numeric not between 0 and 5000 then raise exception 'Confira o campo "%".', c.rotulo; end if;
      v := v || jsonb_build_object(c.campo, x); continue;
    end if;
    -- Daqui em diante, tudo é texto.
    if x is not null and jsonb_typeof(x) not in ('string', 'null') then raise exception 'Confira o campo "%".', c.rotulo; end if;
    if length(t) > (case when c.tipo = 'area' then 5000 else 300 end) then raise exception 'O campo "%" está longo demais.', c.rotulo; end if;
    if t <> '' then
      v_ok := case c.tipo
        when 'data' then t ~ '^(19|20)\d\d-\d\d-\d\d$' and pg_input_is_valid(t, 'date')
        when 'hora' then t ~ '^([01]\d|2[0-3]):[0-5]\d$'
        when 'opcao' then t = any (c.opcoes)
        when 'link' then t ~ '^https://[^\s]+$'
        when 'email' then t ~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[A-Za-z]{2,}$'
        when 'faculdade' then p_antigo or exists (select 1 from public.registros where colecao = 'faculdades' and id = t)
        when 'estagiario' then p_antigo or exists (select 1 from public.registros where colecao = 'estagiarios' and id = t)
        else true end;
      if not v_ok then raise exception 'Confira o campo "%".', c.rotulo; end if;
    end if;
    if t <> '' and c.tipo in ('telefone','telefone0800','cep','ramal') and not privado.numero_valido(c.tipo, t) then
      raise exception 'Confira o campo "%".', c.rotulo || case c.tipo when 'cep' then ': 8 números' when 'ramal' then ': até 6 números' else ': DDD e número' end; end if;
    v := v || jsonb_build_object(c.campo, t);
  end loop;
  -- Mesmas contas de confereTempo() em ficha.js.
  if p_colecao = 'estagiarios' then
    if v->>'inicio' <> '' and v->>'fim' <> '' and v->>'fim' <= v->>'inicio' then raise exception 'O término precisa ser depois do início.'; end if;
    if nullif(v->>'semanal', '')::numeric > 40 then raise exception 'A carga horária semanal não pode passar de 40 horas.'; end if;
    if nullif(v->>'meta', '')::numeric > 0 and nullif(v->>'semanal', '')::numeric > nullif(v->>'meta', '')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
    -- Quem saiu tem a data real de término; quem não saiu, não.
    if privado.saiu(v) then perform privado.conferir_termino(v->>'inicio', v->>'encerrado');
    elsif v->>'encerrado' <> '' then raise exception 'Só estágio encerrado tem término real.'; end if;
  end if;
  -- As transferências entre clínicas só mudam por paciente_transferir.
  if p_colecao = 'pacientes' then v := v || jsonb_build_object('transferencias', coalesce(p_antes->'transferencias', '[]')); end if;
  return v;
end $$;
create or replace function privado.atendimento_conferido(p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.evento_conferido(p_antes, p, p_antigo); v_pac jsonb;
begin
  if not p_antigo then
    select dados into v_pac from public.registros where colecao = 'pacientes' and id = p->>'paciente';
    if v_pac is null then raise exception 'Escolha um paciente cadastrado.'; end if;
    if p->>'paciente' is distinct from p_antes->>'paciente' and v_pac->>'status' is distinct from 'Em tratamento' then
      raise exception 'Só pacientes em tratamento podem ser marcados.'; end if;
    if (p->>'paciente' is distinct from p_antes->>'paciente' or v->>'clinica' is distinct from p_antes->>'clinica') and v_pac->>'clinica' is distinct from v->>'clinica' then
      raise exception 'O paciente não é desta clínica.'; end if;
    if v->>'data' < v_pac->>'inicio' then
      raise exception 'A data do atendimento não pode ser anterior ao início do tratamento, %.', to_char((v_pac->>'inicio')::date, 'DD/MM/YYYY'); end if;
  end if;
  if coalesce(p->>'paciente', '') = '' then raise exception 'Escolha um paciente cadastrado.'; end if;
  if trim(coalesce(p->>'psicologo', '')) = '' or length(p->>'psicologo') > 300 then raise exception 'Informe o psicólogo encarregado.'; end if;
  if coalesce(p->>'situacao', '') <> all (array['Agendado','Realizado','Faltou','Cancelado']) then raise exception 'Escolha a situação.'; end if;
  if jsonb_typeof(p->'participa') is distinct from 'boolean' then raise exception 'Informe se o psicólogo participa.'; end if;
  v := v || jsonb_build_object('paciente', p->>'paciente', 'psicologo', trim(p->>'psicologo'), 'participa', p->'participa', 'situacao', p->>'situacao');
  -- "Agendado" ou "Realizado" sai do horário, não do que a tela mandou.
  return v || jsonb_build_object('situacao', privado.situacao_atendimento(v));
end $$;
-- Os dados que o cadastro tem agora. O que foi excluído volta por exclusao_desfazer ou historico_recuperar.
create or replace function privado.dados_de(p_colecao text, p_id text) returns jsonb language sql stable security definer set search_path = '' as $$
  select dados from public.registros where colecao = p_colecao and id = p_id
$$;

-- ---------- Agenda ----------
create or replace function privado.gente(p_colecao text, p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with nomes as (
    select x.id, coalesce((select dados->>'nome' from public.registros where colecao = 'estagiarios' and id = x.id), 'Cadastro excluído') as nome, x.n
    from (select p->>'estagiario' as id, 1::bigint as n where p_colecao <> 'reunioes' and p->>'estagiario' <> ''
      union all select t.v, t.n from jsonb_array_elements_text(case when p_colecao = 'reunioes' then p->'presentes' else '[]' end) with ordinality t(v, n)) x),
  psi as (select case when p_colecao = 'atendimentos' then p->>'psicologo' else 'Volmir Baez' end as nome
    where p_colecao <> 'atendimentos' or p->>'estagiario' = '' or p->'participa' = 'true')
  select coalesce(jsonb_agg(jsonb_build_array(chave, nome) order by ordem), '[]') from (
    select id as chave, nome, n as ordem from nomes
    union all select 'psi:' || lower(trim(nome)), nome, case when p_colecao = 'reunioes' then 0 else 2 end from psi) t
$$;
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
create or replace function privado.ocupado(p_est text, p_de date, p_ate date) returns table (ini timestamp, fim timestamp, clinica text)
  language sql stable security definer set search_path = '' as $$
  select t.ini, t.ini + case when r.colecao = 'reunioes' then interval '60 minutes'
      else (r.dados->>'duracao')::numeric * interval '1 minute' end,
    case when r.dados->>'forma' = 'On-line' then null else r.dados->>'clinica' end
  from public.registros r
  cross join lateral (select case when r.dados->>'hora' <> '' then ((r.dados->>'data') || ' ' || (r.dados->>'hora'))::timestamp end as ini) t
  where r.dados->>'data' between p_de::text and p_ate::text and t.ini is not null and (
    (r.colecao = 'atendimentos' and r.dados->>'situacao' <> 'Cancelado' and (r.dados->>'estagiario' = p_est
      or (lower(r.dados->>'psicologo') = 'volmir baez'
        and (r.dados->>'estagiario' = '' or r.dados->'participa' = 'true'))))
    or r.colecao = 'reunioes'
    or (r.colecao = 'supervisoes' and r.dados->>'situacao' in ('Pedida', 'Confirmada')))
$$;
create or replace function privado.saida(p_id text) returns table (colecao text, id text, dados jsonb, atualizado_em timestamptz, efeito text)
  language sql stable security definer set search_path = '' as $$
  select r.colecao, r.id, r.dados, r.atualizado_em, case r.colecao when 'reunioes' then 'sai' when 'supervisoes' then 'cancela'
      else case when r.dados->'participa' = 'true' then 'fica' else 'cancela' end end
  from public.registros r
  where (r.colecao = 'atendimentos' and r.dados->>'estagiario' = p_id and privado.situacao_atendimento(r.dados) = 'Agendado')
    or (r.colecao = 'supervisoes' and r.dados->>'estagiario' = p_id and r.dados->>'situacao' in ('Pedida', 'Confirmada') and privado.situacao_atendimento(r.dados - 'situacao') = 'Agendado')
    or (r.colecao = 'reunioes' and r.dados->'presentes' ? p_id and r.dados->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text)
$$;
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
        'participa', a.dados->'participa', 'paciente', p.dados->>'nome')), '[]')
      from public.registros a left join public.registros p on p.colecao = 'pacientes' and p.id = a.dados->>'paciente'
      where a.colecao = 'atendimentos' and a.dados->>'estagiario' = v_est and a.dados->>'data' between v_de and v_ate),
    'reunioes', (select coalesce(jsonb_agg(jsonb_build_object('data', dados->>'data', 'hora', dados->>'hora', 'clinica', dados->>'clinica', 'tipo', dados->>'tipo')), '[]')
      from public.registros where colecao = 'reunioes' and dados->'presentes' ? v_est and dados->>'data' between v_de and v_ate),
    -- As supervisões da semana e todas as que ainda vão acontecer, para acompanhar os pedidos.
    'supervisoes', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'hora', dados->>'hora', 'duracao', dados->'duracao', 'clinica', dados->>'clinica',
        'forma', dados->>'forma', 'situacao', dados->>'situacao', 'resposta', dados->>'resposta') order by dados->>'data', dados->>'hora'), '[]')
      from public.registros where colecao = 'supervisoes' and dados->>'estagiario' = v_est
        and (dados->>'data' between v_de and v_ate or dados->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text)));
end $$;

-- ---------- Horas ----------
create or replace function public.horas_salvar(p_id text, p_data date, p_minutos integer, p_atividade text, p_obs text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_id text := coalesce(p_id, 'h' || gen_random_uuid()); v_dia numeric;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('horas:' || v_est, 100, 3600) then raise exception 'Muitos registros em pouco tempo. Tente de novo em uma hora.'; end if;
  if p_data is null or p_data < date '2020-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  if p_minutos is null or p_minutos not between 5 and 1440 or p_minutos % 5 <> 0 then raise exception 'Confira o tempo. Ele precisa ser maior que zero, de até 24 horas, com minutos de 5 em 5.'; end if;
  if length(coalesce(p_obs, '')) > 500 then raise exception 'As observações passam de 500 caracteres.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || v_est));
  if p_id is not null and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est) then
    raise exception 'Registro não encontrado.'; end if;
  if exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'conferido' <> '') then raise exception 'Este registro já foi conferido e não muda mais. Se houver erro, fale com Volmir Baez.'; end if;
  if coalesce(p_atividade, '') <> all (array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios']) then raise exception 'Escolha a atividade.'; end if;
  select coalesce(sum(round((dados->>'horas')::numeric * 60)), 0) into v_dia from public.registros
    where colecao = 'horas' and dados->>'estagiario' = v_est and dados->>'data' = p_data::text and id <> v_id;
  if v_dia + p_minutos > 1440 then raise exception 'Os registros deste dia passam de 24 horas.'; end if;
  insert into public.registros (colecao, id, dados) values ('horas', v_id, jsonb_build_object(
    'estagiario', v_est, 'data', p_data::text, 'horas', p_minutos / 60.0, 'atividade', p_atividade, 'obs', trim(coalesce(p_obs, '')), 'conferido', ''))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;
create or replace function public.minhas_horas() returns jsonb
  language plpgsql volatile security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'meta', (select dados->'meta' from public.registros where colecao = 'estagiarios' and id = v_est),
    'estudo', not exists (select 1 from public.registros e join public.registros f on f.colecao = 'faculdades' and f.id = e.dados->>'faculdade'
      where e.colecao = 'estagiarios' and e.id = v_est and f.dados->'estudo' = 'false'::jsonb),
    'atendimentos', (select coalesce(sum((dados->>'duracao')::numeric), 0) / 60
      from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = v_est and privado.situacao_atendimento(dados) = 'Realizado'),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'horas', dados->'horas', 'atividade', dados->>'atividade', 'obs', dados->>'obs', 'conferido', dados->>'conferido')
      order by dados->>'data' desc, atualizado_em desc), '[]') from public.registros where colecao = 'horas' and dados->>'estagiario' = v_est));
end $$;
create or replace function public.horas_excluir(p_id text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est and dados->>'conferido' <> '') then raise exception 'Este registro já foi conferido e não pode ser excluído. Se houver erro, fale com Volmir Baez.'; end if;
  delete from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est and dados->>'conferido' = '';
  if not found then raise exception 'Registro não encontrado.'; end if;
end $$;

-- ---------- Ficha, convite e relatório ----------
create or replace function public.estagiario_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb; v_fora text[] := array['Concluído','Afastado']; v_era boolean; v jsonb;
begin
  perform privado.so_adm();
  v_antes := coalesce(privado.dados_de('estagiarios', p_id), '{}');
  v_era := coalesce(v_antes->>'status' = any (v_fora), false);
  -- A ligação entre os estágios da mesma pessoa nunca vem da tela.
  -- A conferência também não: mudar datas ou horas por aqui já vale como conferido, e o que o aluno tinha pedido sai.
  if jsonb_typeof(p_dados) = 'object' then
    p_dados := p_dados || privado.sem_novo() || privado.so_campos(v_antes, array['novoInicio','novoFim','novoMeta','novoSemanal','novoDias'])
      || jsonb_build_object('pessoa', coalesce(v_antes->>'pessoa', ''), 'conferido', coalesce(v_antes->>'conferido', ''), 'mudou', coalesce(v_antes->>'mudou', ''));
    if privado.tempo_de(p_dados) <> privado.tempo_de(v_antes) then p_dados := p_dados || privado.sem_novo() || jsonb_build_object('conferido', privado.hoje()); end if;
  end if;
  if p_dados->>'status' = 'Aguardando o aluno' and v_antes->>'status' is distinct from 'Aguardando o aluno' then raise exception 'Para um novo estágio, use "Novo estágio" na ficha encerrada.'; end if;
  if v_era and p_dados->>'status' = 'Ativo' then perform privado.conferir_sem_aberto(p_id, v_antes); end if;
  if p_dados->>'status' = any (v_fora) then
    if not v_era then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
  else
    if v_antes->>'status' = 'Ativo' and p_dados->>'status' = 'Aguardando autorização' then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
    if jsonb_typeof(p_dados) = 'object' then p_dados := p_dados || '{"encerrado":""}'; end if;
  end if;
  v := privado.salvar('estagiarios', p_id, p_dados, p_versao);
  -- O convite que foi para o endereço antigo deixa de valer.
  if v_antes->>'status' = 'Aguardando o aluno' and lower(trim(v_antes->>'email')) <> lower(trim(v->'dados'->>'email')) then
    update public.convites set cancelado_em = now() where email = lower(trim(v_antes->>'email')) and concluido_em is null and cancelado_em is null; end if;
  perform privado.igualar_pessoa(p_id);
  return v;
end $$;
create or replace function public.convite_concluir(p_token text, p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean, p_manual text default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v public.convites; v_email text := privado.email_google(); v_id text := 'i' || gen_random_uuid(); v_status text;
  v_d jsonb;
begin
  if not privado.limitar('token:' || coalesce(auth.uid()::text, ''), 20, 900) then
    return jsonb_build_object('erro', 'Muitas tentativas. Aguarde 15 minutos.'); end if;
  select * into v from public.convites where id = privado.convite_valido(p_token) for update;
  if v.id is null or v.concluido_em is not null or v.cancelado_em is not null then
    return jsonb_build_object('erro', 'Este convite não vale para esta conta, já foi usado ou venceu.'); end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as confirmações para concluir.'; end if;
  if coalesce(p_manual, '') !~ '^\d{4}-\d\d-\d\d$' then raise exception 'Confirme a leitura do manual. Se a opção não aparecer, abra o link do convite de novo.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra o link de novo para ler a versão atual.'; end if;
  v_d := privado.ficha_do_aluno(p_dados);
  perform pg_advisory_xact_lock(hashtext('ficha:' || v_email));
  if privado.eh_adm() or exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email) then
    raise exception 'Esta conta já tem cadastro no sistema. Para um novo estágio, peça ao Volmir para abrir pela sua ficha.'; end if;
  -- Com e-mail pré-cadastrado o acesso é imediato; sem ele, espera a autorização manual.
  v_status := case when v.email is not null then 'Ativo' else 'Aguardando autorização' end;
  insert into public.registros (colecao, id, dados) values ('estagiarios', v_id, privado.conferido('estagiarios', '{}', v_d || jsonb_build_object(
    'email', v_email, 'status', v_status), false));
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, convite, manual)
    values (v_email, v_id, p_versao, true, true, v.id, p_manual);
  update public.convites set concluido_em = now(), estagiario = v_id where id = v.id;
  return jsonb_build_object('status', v_status);
end $$;
alter table public.convites drop column clinica, drop column tipo, drop column grupo;
alter table public.relatorios drop constraint relatorios_tipo_check;
alter table public.relatorios add constraint relatorios_tipo_check check (tipo in ('Semanal','Seminário','Relatório'));

-- ---------- Histórico e cópia ----------
create or replace function public.historico_recuperar(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h public.historico; v jsonb; v_atual timestamptz;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into h from public.historico where id = p_id;
  if h.antes is null or h.colecao not in ('estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas') then raise exception 'Este registro não pode ser recuperado.'; end if;
  select atualizado_em into v_atual from public.registros where colecao = h.colecao and id = h.registro for update;
  v := privado.conferido(h.colecao, h.antes, h.antes, true);
  perform privado.gravar_evento(h.colecao, h.registro, v, v_atual);
  return jsonb_build_object('sem_arquivo', h.antes->>'arquivo' is not null and v->>'arquivo' is null);
end $$;
create or replace function public.copia_restaurar(p_registros jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb; v_n integer := 0; v_eventos text[] := '{}';
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if jsonb_typeof(p_registros) is distinct from 'array' then raise exception 'Este arquivo não é uma cópia de segurança válida.'; end if;
  for r in select x->>'colecao' as colecao, x->>'id' as id, x->'dados' as dados from jsonb_array_elements(p_registros) x loop
    if r.colecao is null or r.id is null or r.id !~ '^[A-Za-z0-9_-]{1,80}$' or r.colecao not in ('estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas','config')
      or (r.colecao = 'config' and r.id <> 'supervisao') then raise exception 'A cópia tem um cadastro que o sistema não reconhece. Nada foi restaurado.'; end if;
    if jsonb_typeof(r.dados) is distinct from 'object' or not privado.formato_certo(r.colecao, r.dados) then raise exception 'Esta cópia é de outra versão do sistema. Nada foi restaurado.'; end if;
    begin
      v := privado.conferido(r.colecao, r.dados, r.dados, true);
      insert into public.registros (colecao, id, dados, atualizado_em) values (r.colecao, r.id, v, clock_timestamp())
        on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em;
    exception
      when unique_violation then raise exception 'Nada foi restaurado. O e-mail de "%" já está em outra ficha.', r.dados->>'nome';
      when raise_exception or check_violation then raise exception 'Nada foi restaurado. Problema em "%", de %: %', coalesce(r.dados->>'nome', r.dados->>'titulo', r.dados->>'data', r.id), r.colecao, case when sqlstate = 'P0001' then sqlerrm else 'dados inválidos.' end;
    end;
    v_n := v_n + 1;
    if r.colecao in ('atendimentos', 'supervisoes') and v->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text then v_eventos := v_eventos || (r.colecao || '/' || r.id); end if;
  end loop;
  return jsonb_build_object('total', v_n, 'choques', (select count(*) from public.registros where colecao || '/' || id = any (v_eventos) and privado.choque(colecao, id, dados) is not null));
end $$;

-- ---------- O que já está gravado ----------
alter table public.registros disable trigger user;
-- A atividade "Outra" saiu do sistema.
update public.registros set dados = dados || '{"atividade":"Observação da rotina"}' where colecao = 'horas' and dados->>'atividade' = 'Outra';
-- Quem saiu antes de existir a data real fica com o término previsto.
update public.registros set dados = dados || jsonb_build_object('encerrado', dados->>'fim') where colecao = 'estagiarios' and privado.saiu(dados) and coalesce(dados->>'encerrado', '') = '';
do $$ declare r record; v jsonb; begin
  for r in select colecao, id, dados from public.registros loop
    v := privado.modelo(r.colecao) || r.dados;
    begin
      v := privado.conferido(r.colecao, v, v, true) || case r.colecao when 'atendimentos' then jsonb_build_object('situacao', r.dados->'situacao') else '{}' end;
    exception when others then raise exception 'Corrija antes de aplicar: %/%: %', r.colecao, r.id, sqlerrm; end;
    update public.registros g set dados = v where g.colecao = r.colecao and g.id = r.id and g.dados <> v;
  end loop;
end $$;
alter table public.registros enable trigger user;
create trigger formato_atual before insert or update on public.registros for each row execute function privado.conferir_formato();

revoke all on function privado.modelo(text), privado.formato_certo(text, jsonb), privado.conferir_formato() from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
