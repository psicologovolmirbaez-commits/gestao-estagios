-- Limites da Lei 11.788, art. 10: 6 horas por dia e 30 por semana, na carga horária da ficha e nos registros de horas.
-- Rodar depois de 29_pessoa_e_estagio.sql e antes de publicar o site que usa estes limites.
-- Se um cadastro ou registro já gravado passar dos limites, nada é aplicado e o aviso diz qual é.
begin;

create function privado.tempo_texto(p_minutos numeric) returns text language sql immutable set search_path = '' as $$
  select case when m = 0 then '0 h' else concat_ws(' ', case when m >= 60 then m / 60 || ' h' end, case when m % 60 > 0 then m % 60 || ' min' end) end from (select round(p_minutos)::integer m) x
$$;
-- A carga da ficha. Sem dias marcados, só o limite da semana é conferido. Mesma regra de confereTempo() em ficha.js.
create function privado.conferir_carga(p_semanal numeric, p_dias jsonb) returns void language plpgsql immutable set search_path = '' as $$
declare v_n integer := (select count(distinct d) from jsonb_array_elements_text(p_dias) d);
begin
  if p_semanal > 30 then raise exception 'A carga horária semanal não pode passar de 30 horas.'; end if;
  if v_n > 0 and p_semanal > 6 * v_n then
    raise exception 'Com % em %, são % por dia, e o limite é de 6 h. Marque mais dias ou diminua a carga semanal.', privado.tempo_texto(p_semanal * 60), case v_n when 1 then '1 dia' else v_n || ' dias' end, privado.tempo_texto(p_semanal * 60 / v_n); end if;
end $$;
-- O que o estagiário já tem no dia e na semana, de segunda a domingo: os registros de horas e os atendimentos realizados.
create function privado.conferir_jornada(p_estagiario text, p_data date, p_id text, p_minutos integer) returns void language plpgsql stable security definer set search_path = '' as $$
declare v_seg date := date_trunc('week', p_data)::date; v_dia numeric; v_semana numeric;
begin
  select coalesce(sum(m) filter (where d = p_data), 0), coalesce(sum(m), 0) into v_dia, v_semana from (
    select (dados->>'data')::date d, round((dados->>'horas')::numeric * 60) m from public.registros where colecao = 'horas' and dados->>'estagiario' = p_estagiario and id <> p_id
    union all select (dados->>'data')::date, (dados->>'duracao')::numeric from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = p_estagiario and privado.situacao_atendimento(dados) = 'Realizado') x
    where d between v_seg and v_seg + 6;
  if v_dia + p_minutos > 360 then raise exception 'O limite é de 6 h por dia.%', case when v_dia > 0 then format(' Em %s você já tem %s, contando os atendimentos da agenda.', to_char(p_data, 'DD/MM/YYYY'), privado.tempo_texto(v_dia)) else '' end; end if;
  if v_semana + p_minutos > 1800 then raise exception 'O limite é de 30 h por semana. Na semana de %, você já tem %, contando os atendimentos da agenda.', to_char(v_seg, 'DD/MM/YYYY'), privado.tempo_texto(v_semana); end if;
end $$;

-- Iguais às versões da 24, da 29, da 28 e da 29, com os limites novos.
create or replace function privado.tempo_conferido(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb := '{}'; v_l jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  foreach k in array array['inicio','fim'] loop
    if coalesce(p->>k, '') !~ '^20\d\d-\d\d-\d\d$' or not pg_input_is_valid(p->>k, 'date') then raise exception 'Confira as datas.'; end if;
    v := v || jsonb_build_object(k, p->>k);
  end loop;
  if v->>'fim' <= v->>'inicio' then raise exception 'O término precisa ser depois do início.'; end if;
  foreach k in array array['meta','semanal'] loop
    if jsonb_typeof(p->k) is distinct from 'number' or (p->>k)::numeric not between 0.5 and 5000 then raise exception 'Confira as horas.'; end if;
    v := v || jsonb_build_object(k, p->k);
  end loop;
  if (v->>'semanal')::numeric > (v->>'meta')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
  v_l := coalesce(p->'dias', '[]');
  if jsonb_typeof(v_l) <> 'array' or not '["Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]' @> v_l or jsonb_array_length(v_l) > 6 then raise exception 'Confira os dias do estágio.'; end if;
  perform privado.conferir_carga((v->>'semanal')::numeric, v_l);
  return v || jsonb_build_object('dias', v_l);
end $$;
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
        when 'pessoa' then exists (select 1 from public.registros where colecao = 'pessoas' and id = t)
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
    perform privado.conferir_carga(nullif(v->>'semanal', '')::numeric, v->'dias');
    if nullif(v->>'meta', '')::numeric > 0 and nullif(v->>'semanal', '')::numeric > nullif(v->>'meta', '')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
    -- Quem saiu tem a data real de término; quem não saiu, não.
    if privado.saiu(v) then perform privado.conferir_termino(v->>'inicio', v->>'encerrado');
    elsif v->>'encerrado' <> '' then raise exception 'Só estágio encerrado tem término real.'; end if;
  end if;
  if p_colecao = 'horas' and (v->>'horas')::numeric > 6 then raise exception 'O limite é de 6 h por dia.'; end if;
  -- As transferências entre clínicas só mudam por paciente_transferir.
  if p_colecao = 'pacientes' then v := v || jsonb_build_object('transferencias', coalesce(p_antes->'transferencias', '[]')); end if;
  return v;
end $$;
create or replace function public.horas_salvar(p_id text, p_data date, p_minutos integer, p_atividade text, p_obs text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_id text := coalesce(p_id, 'h' || gen_random_uuid());
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('horas:' || v_est, 100, 3600) then raise exception 'Muitos registros em pouco tempo. Tente de novo em uma hora.'; end if;
  if p_data is null or p_data < date '2020-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  if p_minutos is null or p_minutos < 5 or p_minutos % 5 <> 0 then raise exception 'Confira o tempo. Ele precisa ser maior que zero, com minutos de 5 em 5.'; end if;
  if length(coalesce(p_obs, '')) > 500 then raise exception 'As observações passam de 500 caracteres.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || v_est));
  if p_id is not null and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est) then
    raise exception 'Registro não encontrado.'; end if;
  if exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'conferido' <> '') then raise exception 'Este registro já foi conferido e não muda mais. Se houver erro, fale com Volmir Baez.'; end if;
  if coalesce(p_atividade, '') <> all (array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios']) then raise exception 'Escolha a atividade.'; end if;
  perform privado.conferir_jornada(v_est, p_data, v_id, p_minutos);
  insert into public.registros (colecao, id, dados) values ('horas', v_id, jsonb_build_object(
    'estagiario', v_est, 'data', p_data::text, 'horas', p_minutos / 60.0, 'atividade', p_atividade, 'obs', trim(coalesce(p_obs, '')), 'conferido', ''))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;
create or replace function public.historico_recuperar(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h public.historico; v jsonb; v_atual timestamptz;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into h from public.historico where id = p_id;
  if h.antes is null or h.colecao not in ('pessoas','estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas') then raise exception 'Este registro não pode ser recuperado.'; end if;
  if h.colecao = 'pessoas' and privado.dados_de('pessoas', h.registro) is null then raise exception 'Recupere o estágio desta pessoa. Os dados pessoais voltam junto.'; end if;
  if h.colecao = 'estagiarios' then perform privado.pessoa_voltar(h.antes->>'pessoa'); end if;
  v_atual := privado.versao_de(h.colecao, h.registro);
  v := privado.conferido(h.colecao, h.antes, h.antes, true);
  if h.colecao = 'horas' then
    perform pg_advisory_xact_lock(hashtext('horas:' || (v->>'estagiario')));
    perform privado.conferir_jornada(v->>'estagiario', (v->>'data')::date, h.registro, round((v->>'horas')::numeric * 60)::integer);
  end if;
  perform privado.gravar_evento(h.colecao, h.registro, v, v_atual);
  return jsonb_build_object('sem_arquivo', h.antes->>'arquivo' is not null and v->>'arquivo' is null);
end $$;

-- ---------- O que já está gravado ----------
do $$ declare r record; begin
  for r in select id, dados from public.registros where colecao = 'estagiarios' loop
    begin perform privado.conferir_carga(nullif(r.dados->>'semanal', '')::numeric, r.dados->'dias'); perform privado.conferir_carga(nullif(r.dados->>'novoSemanal', '')::numeric, r.dados->'novoDias');
    exception when others then raise exception 'Corrija antes de aplicar: estagiarios/%: %', r.id, sqlerrm; end;
  end loop;
  select string_agg(distinct x.quem, ', ') as l into r from (
    select dados->>'estagiario' || ' em ' || (dados->>'data') quem from public.registros where colecao = 'horas' group by dados->>'estagiario', dados->>'data' having sum((dados->>'horas')::numeric) > 6
    union all select dados->>'estagiario' || ' na semana de ' || date_trunc('week', (dados->>'data')::date)::date from public.registros where colecao = 'horas' group by dados->>'estagiario', date_trunc('week', (dados->>'data')::date) having sum((dados->>'horas')::numeric) > 30) x;
  if r.l is not null then raise exception 'Corrija antes de aplicar os registros de horas acima do limite: %', r.l; end if;
end $$;
revoke all on function privado.tempo_texto(numeric), privado.conferir_carga(numeric, jsonb), privado.conferir_jornada(text, date, text, integer) from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
