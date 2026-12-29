-- Limites de horas, datas do estágio e registros de horas.
-- O aluno informa datas e horas, e o psicólogo confere. Depois da conferência, a mudança do aluno espera nos campos "novo...".
set check_function_bodies = off; -- uma função pode usar outra que vem depois

create or replace function privado.tempo_texto(p_minutos numeric) returns text language sql immutable set search_path = '' as $$
  select case when m = 0 then '0 h' else concat_ws(' ', case when m >= 60 then m / 60 || ' h' end, case when m % 60 > 0 then m % 60 || ' min' end) end from (select round(p_minutos)::integer m) x
$$;

-- A carga da ficha, pelos limites da Lei 11.788, art. 10: 6 horas por dia e 30 por semana. O administrador pode liberar 8 e 40 ("ampliada"), para o caso do § 1º.
-- Sem dias marcados, só o limite da semana é conferido. Mesma regra de confereTempo() em regras/tempo.js.
create or replace function privado.conferir_carga(p_semanal numeric, p_dias jsonb, p_ampliada boolean) returns void language plpgsql immutable set search_path = '' as $$
declare v_n integer := (select count(distinct d) from jsonb_array_elements_text(p_dias) d); v_dia integer := case when p_ampliada then 8 else 6 end; v_semana integer := case when p_ampliada then 40 else 30 end;
begin
  if p_semanal > v_semana then raise exception 'A carga horária semanal não pode passar de % horas.', v_semana; end if;
  if v_n > 0 and p_semanal > v_dia * v_n then
    raise exception 'Com % em %, são % por dia, e o limite é de % h. Marque mais dias ou diminua a carga semanal.', privado.tempo_texto(p_semanal * 60), case v_n when 1 then '1 dia' else v_n || ' dias' end, privado.tempo_texto(p_semanal * 60 / v_n), v_dia; end if;
end $$;

-- O que o estagiário já tem no dia e na semana, de segunda a domingo: os registros de horas e os atendimentos realizados.
create or replace function privado.conferir_jornada(p_estagiario text, p_data date, p_id text, p_minutos integer) returns void language plpgsql stable security definer set search_path = '' as $$
declare v_seg date := date_trunc('week', p_data)::date; v_dia numeric; v_semana numeric; v_ampliada boolean := coalesce((select dados->'ampliada' = 'true' from public.registros where colecao = 'estagiarios' and id = p_estagiario), false);
  v_max_dia integer := case when v_ampliada then 8 else 6 end; v_max_semana integer := case when v_ampliada then 40 else 30 end;
begin
  select coalesce(sum(m) filter (where d = p_data), 0), coalesce(sum(m), 0) into v_dia, v_semana from (
    select (dados->>'data')::date d, round((dados->>'horas')::numeric * 60) m from public.registros where colecao = 'horas' and dados->>'estagiario' = p_estagiario and id <> p_id
    union all select (dados->>'data')::date, (dados->>'duracao')::numeric from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = p_estagiario and privado.situacao_atendimento(dados) = 'Realizado') x
    where d between v_seg and v_seg + 6;
  if v_dia + p_minutos > v_max_dia * 60 then raise exception 'O limite é de % h por dia.%', v_max_dia, case when v_dia > 0 then format(' Em %s você já tem %s, contando os atendimentos da agenda.', to_char(p_data, 'DD/MM/YYYY'), privado.tempo_texto(v_dia)) else '' end; end if;
  if v_semana + p_minutos > v_max_semana * 60 then raise exception 'O limite é de % h por semana. Na semana de %, você já tem %, contando os atendimentos da agenda.', v_max_semana, to_char(v_seg, 'DD/MM/YYYY'), privado.tempo_texto(v_semana); end if;
end $$;

create or replace function privado.tempo_de(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('inicio', coalesce(p->>'inicio', ''), 'fim', coalesce(p->>'fim', ''), 'meta', coalesce(p->'meta', '""'), 'semanal', coalesce(p->'semanal', '""'), 'dias', coalesce(p->'dias', '[]'))
$$;

-- A mudança que espera a conferência, com os nomes dos campos da ficha. Nulo quando não há.
create or replace function privado.tempo_novo(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when coalesce(p->>'novoInicio', '') <> '' then privado.tempo_de(jsonb_build_object('inicio', p->'novoInicio', 'fim', p->'novoFim', 'meta', p->'novoMeta', 'semanal', p->'novoSemanal', 'dias', p->'novoDias')) end
$$;

create or replace function privado.sem_novo() returns jsonb language sql immutable set search_path = '' as $$ select '{"novoInicio":"","novoFim":"","novoMeta":"","novoSemanal":"","novoDias":[]}'::jsonb $$;

-- As mesmas regras no cadastro, em "Meus dados" e na correção do administrador. A tela repete em confereTempo(), de regras/tempo.js.
create or replace function privado.tempo_conferido(p jsonb, p_ampliada boolean) returns jsonb language plpgsql immutable set search_path = '' as $$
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
  perform privado.conferir_carga((v->>'semanal')::numeric, v_l, p_ampliada);
  return v || jsonb_build_object('dias', v_l);
end $$;

-- O estagiário só alcança as próprias horas, sempre por estas funções. Dos atendimentos, recebe apenas a soma.
-- "estudo" diz se a faculdade dele conta estudo e relatórios.
create or replace function public.minhas_horas() returns jsonb
  language plpgsql volatile security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'meta', (select dados->'meta' from public.registros where colecao = 'estagiarios' and id = v_est),
    'ampliada', (select dados->'ampliada' from public.registros where colecao = 'estagiarios' and id = v_est),
    'inicio', (select dados->>'inicio' from public.registros where colecao = 'estagiarios' and id = v_est),
    'fim', (select dados->>'fim' from public.registros where colecao = 'estagiarios' and id = v_est),
    'estudo', not exists (select 1 from public.registros e join public.registros f on f.colecao = 'faculdades' and f.id = e.dados->>'faculdade'
      where e.colecao = 'estagiarios' and e.id = v_est and f.dados->'estudo' = 'false'::jsonb),
    'atendimentos', (select coalesce(sum((dados->>'duracao')::numeric), 0) / 60
      from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = v_est and privado.situacao_atendimento(dados) = 'Realizado'),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'horas', dados->'horas', 'atividade', dados->>'atividade', 'obs', dados->>'obs', 'conferido', dados->>'conferido')
      order by dados->>'data' desc, atualizado_em desc), '[]') from public.registros where colecao = 'horas' and dados->>'estagiario' = v_est));
end $$;

-- O tempo chega em minutos inteiros e fica guardado em horas. As somas arredondam ao minuto. O que já foi conferido não muda mais.
create or replace function public.horas_salvar(p_id text, p_data date, p_minutos integer, p_atividade text, p_obs text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_id text := coalesce(p_id, 'h' || gen_random_uuid()); v_inicio text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('horas:' || v_est, 100, 3600) then raise exception 'Muitos registros em pouco tempo. Tente de novo em uma hora.'; end if;
  if p_data is null or p_data < date '2020-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  -- Mesma regra de antesDoInicio() em regras/tempo.js.
  v_inicio := privado.dados_de('estagiarios', v_est)->>'inicio';
  if p_data::text < v_inicio then raise exception 'Esta data é anterior ao início do estágio, %. Se o início está errado, corrija em “Meus dados”.', to_char(v_inicio::date, 'DD/MM/YYYY'); end if;
  if p_minutos is null or p_minutos < 5 or p_minutos % 5 <> 0 then raise exception 'Confira o tempo. Ele precisa ser maior que zero, com minutos de 5 em 5.'; end if;
  if length(coalesce(p_obs, '')) > 500 then raise exception 'As observações passam de 500 caracteres.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || v_est));
  if p_id is not null and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est) then
    raise exception 'Registro não encontrado.'; end if;
  if exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'conferido' <> '') then raise exception 'Este registro já foi conferido e não muda mais. Se houver erro, fale com %.', privado.responsavel(); end if;
  if coalesce(p_atividade, '') <> all (array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios']) then raise exception 'Escolha a atividade.'; end if;
  perform privado.conferir_jornada(v_est, p_data, v_id, p_minutos);
  insert into public.registros (colecao, id, dados) values ('horas', v_id, jsonb_build_object(
    'estagiario', v_est, 'data', p_data::text, 'horas', p_minutos / 60.0, 'atividade', p_atividade, 'obs', trim(coalesce(p_obs, '')), 'conferido', ''))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;

create or replace function public.horas_excluir(p_id text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est and dados->>'conferido' <> '') then raise exception 'Este registro já foi conferido e não pode ser excluído. Se houver erro, fale com %.', privado.responsavel(); end if;
  delete from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est and dados->>'conferido' = '';
  if not found then raise exception 'Registro não encontrado.'; end if;
end $$;

-- p_registros traz a versão de cada registro como a tela mostrou: {"id": "versão"}. Se o aluno mexeu em algum, nada é conferido.
create or replace function public.horas_conferir(p_estagiario text, p_registros jsonb, p_conferido boolean) returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform privado.so_adm();
  if jsonb_typeof(p_registros) is distinct from 'object' or p_registros = '{}' or p_conferido is null then raise exception 'Escolha os registros.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || p_estagiario));
  update public.registros r set dados = r.dados || jsonb_build_object('conferido', case when p_conferido then privado.hoje() else '' end), atualizado_em = clock_timestamp()
    from jsonb_each_text(p_registros) x where r.colecao = 'horas' and r.id = x.key and r.atualizado_em = x.value::timestamptz and r.dados->>'estagiario' = p_estagiario;
  get diagnostics v_n = row_count;
  if v_n <> (select count(*) from jsonb_object_keys(p_registros)) then raise exception 'Os registros mudaram depois que você abriu. Veja como estão e confira de novo.'; end if;
  return v_n;
end $$;

-- Sem p_dados, aceita o que o aluno informou. Com p_dados, grava a correção. Nos dois casos, fica conferido.
create or replace function public.estagiario_conferir(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_ampliada jsonb;
begin
  perform privado.so_adm();
  v := privado.dados_de('estagiarios', p_id);
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if privado.saiu(v) or v->>'status' = 'Aguardando o aluno' then raise exception 'Só estágios em andamento podem ser conferidos.'; end if;
  v_ampliada := coalesce(p_dados->'ampliada', v->'ampliada');
  if jsonb_typeof(v_ampliada) <> 'boolean' then raise exception 'Confira a liberação de horas.'; end if;
  return privado.gravar_evento('estagiarios', p_id, v || privado.sem_novo() || privado.tempo_conferido(coalesce(p_dados, privado.tempo_novo(v), v), v_ampliada = 'true') || jsonb_build_object('conferido', privado.hoje(), 'ampliada', v_ampliada), p_versao);
end $$;
