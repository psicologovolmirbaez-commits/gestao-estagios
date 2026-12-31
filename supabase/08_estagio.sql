-- A vida do estágio: ficha, autorização, encerramento, reabertura e novo estágio da mesma pessoa.
-- "pessoas" guarda quem é o aluno; "estagiarios" guarda cada estágio e aponta para a pessoa.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

-- Uma pessoa só tem um estágio aberto por vez.
create or replace function privado.conferir_sem_aberto(p_id text, p jsonb) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.registros where colecao = 'estagiarios' and id <> p_id and dados->>'pessoa' = p->>'pessoa' and not privado.saiu(dados)) then
    raise exception 'Este estagiário já tem outro estágio em aberto.'; end if;
end $$;

-- Pela ficha não se volta mais para Ativo: reabrir tem serviço próprio, porque mexe na agenda.
create or replace function public.estagiario_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb; v_fora text[] := array['Concluído','Afastado']; v_era boolean; v jsonb; v_pessoa text;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  perform privado.conferir_versao('estagiarios', p_id, p_versao);
  v_antes := coalesce((select dados from privado.fichas where id = p_id), '{}');
  v_pessoa := coalesce(v_antes->>'pessoa', 'p' || gen_random_uuid());
  v_era := coalesce(v_antes->>'status' = any (v_fora), false);
  -- A pessoa do estágio nunca vem da tela.
  -- A conferência também não: mudar datas ou horas por aqui já vale como conferido, e o que o aluno tinha pedido sai.
  if jsonb_typeof(p_dados) = 'object' then
    p_dados := p_dados || privado.sem_novo() || privado.so_campos(v_antes, array['novoInicio','novoFim','novoMeta','novoSemanal','novoDias'])
      || jsonb_build_object('pessoa', v_pessoa, 'conferido', coalesce(v_antes->>'conferido', ''), 'mudou', coalesce(v_antes->>'mudou', ''));
    if privado.tempo_de(p_dados) <> privado.tempo_de(v_antes) then p_dados := p_dados || privado.sem_novo() || jsonb_build_object('conferido', privado.hoje()); end if;
  end if;
  if p_dados->>'status' = 'Aguardando o aluno' and v_antes->>'status' is distinct from 'Aguardando o aluno' then raise exception 'Para um novo estágio, use "Novo estágio" na ficha encerrada.'; end if;
  if v_era and p_dados->>'status' = 'Ativo' then raise exception 'Para corrigir um encerramento feito por engano, use "Reabrir estágio".'; end if;
  if p_dados->>'status' = any (v_fora) then
    if not v_era then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
  else
    if v_antes->>'status' = 'Ativo' and p_dados->>'status' = 'Aguardando autorização' then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
    if jsonb_typeof(p_dados) = 'object' then p_dados := p_dados || '{"encerrado":""}'; end if;
  end if;
  perform privado.pessoa_gravar(v_pessoa, p_dados);
  v := privado.salvar('estagiarios', p_id, p_dados, privado.versao_de('estagiarios', p_id));
  -- O convite que foi para o endereço antigo deixa de valer.
  if v_antes->>'status' = 'Aguardando o aluno' and lower(trim(v_antes->>'email')) <> lower(trim(v->'dados'->>'email')) then
    update public.convites set cancelado_em = now() where email = lower(trim(v_antes->>'email')) and concluido_em is null and cancelado_em is null; end if;
  return v;
end $$;

-- Autorizar e recusar valem só enquanto o cadastro espera a resposta.
create or replace function public.estagiario_autorizar(p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.registros;
begin
  perform privado.so_adm();
  select * into v from public.registros where colecao = 'estagiarios' and id = p_id for update;
  if v.id is null or v.dados->>'status' is distinct from 'Aguardando autorização' then raise exception 'Este cadastro não está mais esperando autorização.'; end if;
  return privado.gravar_evento('estagiarios', p_id, v.dados || '{"status":"Ativo"}', privado.versao_de('estagiarios', p_id));
end $$;

create or replace function public.estagiario_recusar(p_id text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  perform privado.conferir_exclusao(p_id);
  if privado.dados_de('estagiarios', p_id)->>'status' is distinct from 'Aguardando autorização' then raise exception 'Este cadastro não está mais esperando autorização.'; end if;
  perform privado.estagio_excluir(p_id);
end $$;

-- A reunião passou quando termina. Sem duração, conta 1 hora, como na agenda. Sem horário, a de hoje já conta como passada: tirar um nome a mais é mais fácil que recuperar uma presença.
create or replace function privado.reuniao_passou(p jsonb) returns boolean language sql stable set search_path = '' as $$
  select case when coalesce(p->>'hora', '') = '' then p->>'data' <= privado.hoje()
    else ((p->>'data') || ' ' || (p->>'hora'))::timestamp + coalesce(nullif(p->>'duracao', '')::numeric, 60) * interval '1 minute' <= now() at time zone 'America/Sao_Paulo' end
$$;

-- O que o estagiário ainda tem pela frente e o que acontece com cada coisa quando sai. A ausência dele não mexe na agenda do psicólogo:
-- o que é em conjunto fica só com o psicólogo, que já estava ocupado naquele horário, e o que era só do estagiário é cancelado.
create or replace function privado.saida(p_id text) returns table (colecao text, id text, dados jsonb, atualizado_em timestamptz, efeito text)
  language sql stable security definer set search_path = '' as $$
  select r.colecao, r.id, r.dados, r.atualizado_em, case r.colecao when 'reunioes' then 'sai' when 'supervisoes' then 'cancela'
      else case when r.dados->'participa' = 'true' then 'fica' else 'cancela' end end
  from public.registros r
  where (r.colecao = 'atendimentos' and r.dados->>'estagiario' = p_id and privado.situacao_atendimento(r.dados) = 'Agendado')
    or (r.colecao = 'supervisoes' and r.dados->>'estagiario' = p_id and r.dados->>'situacao' in ('Pedida', 'Confirmada') and privado.situacao_atendimento(r.dados - 'situacao') = 'Agendado')
    or (r.colecao = 'reunioes' and r.dados->'presentes' ? p_id and not privado.reuniao_passou(r.dados))
$$;

-- Identifica o que foi mostrado na tela. Se a agenda mudar antes da confirmação, a marca muda e é preciso conferir de novo.
create or replace function privado.saida_marca(p_id text) returns text language sql stable security definer set search_path = '' as $$
  select md5(string_agg(concat_ws('|', colecao, id, atualizado_em, efeito), ';' order by colecao, id)) from privado.saida(p_id)
$$;

-- O que já aconteceu com o estagiário, contado por tipo. Vazio quando a ficha pode ser excluída.
create or replace function privado.saida_historico(p_id text) returns text[] language sql stable security definer set search_path = '' as $$
  with n (ordem, n, um, varios) as (
    select 1, count(*), 'atendimento', 'atendimentos' from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = p_id and privado.situacao_atendimento(dados) in ('Realizado', 'Faltou')
    union all select 2, count(*), 'supervisão', 'supervisões' from public.registros where colecao = 'supervisoes' and dados->>'estagiario' = p_id and dados->>'situacao' = 'Confirmada' and privado.situacao_atendimento(dados - 'situacao') = 'Realizado'
    union all select 3, count(*), 'reunião', 'reuniões' from public.registros where colecao = 'reunioes' and dados->'presentes' ? p_id and privado.reuniao_passou(dados)
    union all select 4, count(*), 'registro de horas', 'registros de horas' from public.registros where colecao = 'horas' and dados->>'estagiario' = p_id
    union all select 5, count(*), 'relatório', 'relatórios' from public.relatorios where estagiario = p_id)
  select coalesce(array_agg(n || ' ' || case n when 1 then um else varios end order by ordem), '{}') from n where n > 0
$$;

-- A data real de término fica em "encerrado". O campo "fim" continua com o término previsto.
create or replace function privado.conferir_termino(p_inicio text, p_data text) returns void language plpgsql stable set search_path = '' as $$
begin
  if coalesce(p_data, '') !~ '^20\d\d-\d\d-\d\d$' or not pg_input_is_valid(p_data, 'date') then raise exception 'Confira a data de término.'; end if;
  if p_data > (now() at time zone 'America/Sao_Paulo')::date::text then raise exception 'A data de término não pode ser futura.'; end if;
  if p_data < p_inicio then raise exception 'A data de término não pode ser anterior ao início do estágio.'; end if;
end $$;

-- Aplica a saída, só depois de confirmada. "p_cancelar" traz os atendimentos em conjunto que o administrador preferiu cancelar.
create or replace function privado.sair(p_id text, p_marca text, p_cancelar text[]) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare r record; v_marca text := privado.saida_marca(p_id); v_ficam integer := 0; v_canc integer := 0; v_sup integer := 0; v_reu integer := 0; v jsonb;
begin
  if v_marca is not null and p_marca is null then raise exception 'Este estagiário tem compromissos pela frente. Confira o que muda e confirme.'; end if;
  if v_marca is distinct from p_marca and p_marca is not null then raise exception 'A agenda deste estagiário mudou. Confira de novo antes de confirmar.'; end if;
  for r in select * from privado.saida(p_id) loop
    if r.colecao = 'reunioes' then v := jsonb_build_object('presentes', (r.dados->'presentes') - p_id); v_reu := v_reu + 1;
    elsif r.colecao = 'supervisoes' then v := '{"situacao":"Cancelada"}'; v_sup := v_sup + 1;
    elsif r.efeito = 'cancela' or r.id = any (coalesce(p_cancelar, '{}')) then v := '{"situacao":"Cancelado"}'; v_canc := v_canc + 1;
    else v := '{"estagiario":""}'; v_ficam := v_ficam + 1; end if;
    update public.registros g set dados = g.dados || v, atualizado_em = clock_timestamp() where g.colecao = r.colecao and g.id = r.id;
  end loop;
  return jsonb_build_object('ficam', v_ficam, 'cancelados', v_canc, 'supervisoes', v_sup, 'reunioes', v_reu);
end $$;

-- O que muda se o estagiário sair. Só consulta: a tela mostra e pede a confirmação.
create or replace function public.estagiario_saida(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  return jsonb_build_object('historico', privado.saida_historico(p_id), 'marca', privado.saida_marca(p_id), 'itens', (
    select coalesce(jsonb_agg(jsonb_build_object('colecao', s.colecao, 'id', s.id, 'efeito', s.efeito, 'data', s.dados->>'data', 'hora', s.dados->>'hora',
      'paciente', (select p.dados->>'nome' from public.registros p where p.colecao = 'pacientes' and p.id = s.dados->>'paciente')) order by s.dados->>'data', s.dados->>'hora', s.id), '[]') from privado.saida(p_id) s));
end $$;

-- Com p_apagar, os dados pessoais saem na mesma transação: ou acontece tudo, ou nada.
create or replace function public.estagiario_encerrar(p_id text, p_versao timestamptz, p_situacao text, p_data text, p_marca text default null, p_cancelar text[] default '{}', p_apagar boolean default false) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_novo jsonb; v_saida jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  v := privado.dados_de('estagiarios', p_id);
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if v->>'status' is distinct from 'Ativo' then raise exception 'Só estágios ativos podem ser encerrados.'; end if;
  if coalesce(p_situacao, '') <> all (array['Concluído','Afastado']) then raise exception 'Escolha a situação.'; end if;
  perform privado.conferir_termino(v->>'inicio', p_data);
  v_novo := privado.gravar_evento('estagiarios', p_id, v || jsonb_build_object('status', p_situacao, 'encerrado', p_data), p_versao);
  v_saida := privado.sair(p_id, p_marca, p_cancelar);
  if p_apagar then v_novo := public.estagiario_apagar_dados(p_id, privado.versao_de('estagiarios', p_id)); end if;
  delete from public.pedidos_exclusao where estagiario = p_id;
  -- Três semanas, contadas de hoje e não da data de término, que pode ser antiga. Quem pediu para apagar os dados perde o acesso na hora.
  if not p_apagar then
    delete from public.acessos where estagiario = p_id;
    insert into public.acessos (estagiario, ate) values (p_id, privado.hoje()::date + 21); end if;
  return v_novo || jsonb_build_object('saida', v_saida);
end $$;

-- Muda até quando o aluno entra depois do encerramento, ou devolve o acesso que terminou.
create or replace function public.acesso_salvar(p_id text, p_ate date) returns date language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_hoje date := privado.hoje()::date;
begin
  perform privado.so_adm();
  select dados into v from privado.fichas where id = p_id;
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if not privado.saiu(v) then raise exception 'Este estágio não está encerrado.'; end if;
  perform privado.conferir_sem_aberto(p_id, v);
  if coalesce(trim(v->>'email'), '') = '' then raise exception 'Preencha o e-mail na ficha antes. É com ele que o aluno entra no sistema.'; end if;
  if p_ate is null or p_ate not between v_hoje and v_hoje + 365 then raise exception 'Escolha uma data entre hoje e um ano.'; end if;
  -- Na última semana, o aviso da mudança já diz a data: o lembrete não vai de novo.
  insert into public.acessos (estagiario, ate, lembrado) values (p_id, p_ate, case when p_ate <= v_hoje + 7 then p_ate end)
    on conflict (estagiario) do update set ate = excluded.ate, lembrado = excluded.lembrado where public.acessos.ate <> excluded.ate;
  return p_ate;
end $$;

-- O que o último encerramento mudou na agenda. "motivo" diz por que o compromisso não pode voltar; vazio quando pode.
-- As mudanças de uma mesma transação têm o mesmo "quando" no histórico.
create or replace function privado.reabertura(p_id text) returns table (colecao text, id text, antes jsonb, depois jsonb, atualizado_em timestamptz, motivo text)
  language sql stable security definer set search_path = '' as $$
  with fim as (select h.quando from public.historico h where h.colecao = 'estagiarios' and h.registro = p_id and h.acao = 'alterou'
      and h.antes->>'status' = 'Ativo' and privado.saiu(h.depois) order by h.id desc limit 1),
  mudou as (select h.colecao, h.registro as id, h.antes, h.depois, r.dados, r.atualizado_em, privado.dados_de('estagiarios', p_id)->>'clinica' as clinica,
      (select p.dados from public.registros p where p.colecao = 'pacientes' and p.id = h.antes->>'paciente') as paciente
    from fim join public.historico h on h.quando = fim.quando left join public.registros r on r.colecao = h.colecao and r.id = h.registro
    where h.acao = 'alterou' and h.colecao in ('atendimentos', 'supervisoes', 'reunioes') and (h.antes->>'estagiario' = p_id or h.antes->'presentes' ? p_id))
  select m.colecao, m.id, m.antes, m.depois, m.atualizado_em, coalesce(case
    when m.dados is null then 'Foi excluído depois do encerramento.'
    when case when m.colecao = 'reunioes' then privado.reuniao_passou(m.antes) else privado.situacao_atendimento(m.antes - 'situacao') <> 'Agendado' end then 'A data já passou.'
    -- Na reunião, o nome de outro estagiário ou a pauta podem ter mudado: só este nome volta.
    when case when m.colecao = 'reunioes' then m.dados->'presentes' ? p_id or m.dados - array['presentes','pauta','encaminhamentos'] <> m.depois - array['presentes','pauta','encaminhamentos'] else m.dados <> m.depois end then 'Foi alterado depois do encerramento.'
    when m.clinica <> m.antes->>'clinica' then 'O estagiário mudou de clínica.'
    when m.colecao = 'atendimentos' and m.paciente is null then 'O paciente foi excluído.'
    when m.colecao = 'atendimentos' and m.paciente->>'status' <> 'Em tratamento' then 'O paciente não está mais em tratamento.'
    when m.colecao = 'atendimentos' and m.paciente->>'clinica' <> m.antes->>'clinica' then 'O paciente mudou de clínica.'
    -- O pedido de supervisão ainda sem resposta também só volta em horário livre.
    when m.colecao <> 'reunioes' then privado.choque(m.colecao, m.id, case m.colecao when 'supervisoes' then m.antes || '{"situacao":"Confirmada"}' else m.antes end) end, '')
  from mudou m
$$;

-- Identifica o que foi mostrado na tela. Se a agenda mudar antes da confirmação, é preciso conferir de novo.
create or replace function privado.reabertura_marca(p_id text) returns text language sql stable security definer set search_path = '' as $$
  select md5(string_agg(concat_ws('|', colecao, id, atualizado_em, motivo), ';' order by colecao, id)) from privado.reabertura(p_id)
$$;

create or replace function privado.conferir_reabertura(p_id text) returns void language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.dados_de('estagiarios', p_id);
begin
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if not privado.saiu(v) then raise exception 'Este estágio não está encerrado.'; end if;
  perform privado.conferir_sem_aberto(p_id, v);
end $$;

-- O que pode voltar se o estágio for reaberto, por data. Só consulta: a tela mostra e pede a confirmação.
create or replace function public.estagiario_reabertura(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  perform privado.conferir_reabertura(p_id);
  return jsonb_build_object('marca', privado.reabertura_marca(p_id), 'itens', (
    select coalesce(jsonb_agg(jsonb_build_object('colecao', r.colecao, 'id', r.id, 'data', r.antes->>'data', 'hora', r.antes->>'hora', 'motivo', r.motivo,
      'tipo', r.antes->>'tipo', 'situacao', r.antes->>'situacao', 'cancelado', r.depois->>'situacao' = 'Cancelado',
      'paciente', (select p.dados->>'nome' from public.registros p where p.colecao = 'pacientes' and p.id = r.antes->>'paciente')) order by r.antes->>'data', r.antes->>'hora', r.colecao, r.id), '[]') from privado.reabertura(p_id) r));
end $$;

-- Reabre e devolve só o que foi escolhido, em "colecao/id". Tudo na mesma transação.
create or replace function public.estagiario_reabrir(p_id text, p_versao timestamptz, p_marca text default null, p_devolver text[] default '{}') returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb; v_marca text; v_n integer := 0; v_total integer;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  perform privado.conferir_reabertura(p_id);
  v_marca := privado.reabertura_marca(p_id);
  if v_marca is distinct from p_marca then raise exception 'A agenda mudou. Confira de novo antes de confirmar.'; end if;
  select count(distinct x) into v_total from unnest(p_devolver) x;
  -- A lista é lida antes de o estágio mudar, porque a reabertura também entra no histórico.
  for r in select x.* from privado.reabertura(p_id) x where x.colecao || '/' || x.id = any (p_devolver) and x.motivo = '' loop
    v := case r.colecao when 'reunioes' then jsonb_build_object('presentes', (privado.dados_de('reunioes', r.id)->'presentes') || to_jsonb(p_id)) else r.antes end;
    update public.registros g set dados = g.dados || v, atualizado_em = clock_timestamp() where g.colecao = r.colecao and g.id = r.id;
    v_n := v_n + 1;
  end loop;
  if v_n <> v_total then raise exception 'Um dos compromissos escolhidos não pode voltar. Confira de novo antes de confirmar.'; end if;
  delete from public.acessos where estagiario = p_id;
  return privado.gravar_evento('estagiarios', p_id, privado.dados_de('estagiarios', p_id) || '{"status":"Ativo","encerrado":""}', p_versao) || jsonb_build_object('voltaram', v_n);
end $$;

-- O psicólogo escolhe só tipo e clínica. Os dados da pessoa e da faculdade vêm da ficha encerrada, para o aluno conferir.
create or replace function public.estagiario_novo_estagio(p_de text, p_id text, p_tipo text, p_clinica text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select dados into v from privado.fichas where id = p_de;
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if not privado.saiu(v) then raise exception 'Encerre o estágio atual antes de abrir outro.'; end if;
  perform privado.conferir_sem_aberto(p_de, v);
  if coalesce(trim(v->>'email'), '') = '' then raise exception 'Preencha o e-mail na ficha antes. É com ele que o aluno entra no sistema.'; end if;
  return privado.gravar_evento('estagiarios', p_id, privado.conferido('estagiarios', v,
    privado.so_campos(v, array['pessoa','faculdade','semestre','modalidade'])
      || jsonb_build_object('tipo', p_tipo, 'clinica', p_clinica, 'status', 'Aguardando o aluno'), true), null);
end $$;

-- O que não comprova o estágio e sai quando a pessoa pede a exclusão. Nome, e-mail e o resto ficam pelo prazo da política. Mudou aqui, mude também CAMPOS_APAGAVEIS em regras/campos.js.
create or replace function privado.campos_apagaveis(p_colecao text) returns text[] language sql immutable set search_path = '' as $$
  select case p_colecao when 'pessoas' then array(select campo from privado.campos('pessoas') where campo not in ('nome', 'email'))
    when 'estagiarios' then array['supDia','supHora','supDia2','supHora2','supForma','pendencias','info','obs'] end
$$;

-- Apaga os dados pessoais de quem já saiu, em todos os estágios da pessoa e também no histórico. Não tem volta.
create or replace function public.estagiario_apagar_dados(p_id text, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_pessoa text; r record; v_vazio jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  perform privado.conferir_versao('estagiarios', p_id, p_versao);
  v_pessoa := privado.dados_de('estagiarios', p_id)->>'pessoa';
  if v_pessoa is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if exists (select 1 from public.registros where colecao = 'estagiarios' and dados->>'pessoa' = v_pessoa and not privado.saiu(dados)) then
    raise exception 'Esta pessoa tem um estágio em aberto. Encerre-o antes de apagar os dados pessoais.'; end if;
  -- Entram também os estágios já excluídos, que só existem no histórico.
  for r in select 'pessoas' as colecao, v_pessoa as id union select 'estagiarios', id from public.registros where colecao = 'estagiarios' and dados->>'pessoa' = v_pessoa
      union select 'estagiarios', registro from public.historico where colecao = 'estagiarios' and coalesce(antes, depois)->>'pessoa' = v_pessoa loop
    v_vazio := privado.so_campos(privado.modelo(r.colecao), privado.campos_apagaveis(r.colecao));
    update public.registros set dados = dados || v_vazio, atualizado_em = clock_timestamp() where colecao = r.colecao and id = r.id and dados <> dados || v_vazio;
    update public.historico set antes = antes || v_vazio, depois = depois || v_vazio where colecao = r.colecao and registro = r.id;
    -- A linha que o gatilho acabou de anotar ficou sem nada a mostrar.
    delete from public.historico where colecao = r.colecao and registro = r.id and acao = 'alterou' and antes = depois;
    insert into privado.apagados (colecao, id, campos) values (r.colecao, r.id, privado.campos_apagaveis(r.colecao))
      on conflict (colecao, id) do update set campos = excluded.campos, quando = excluded.quando where privado.apagados.campos is not null;
  end loop;
  delete from public.acessos where estagiario in (select id from public.registros where colecao = 'estagiarios' and dados->>'pessoa' = v_pessoa);
  insert into public.historico (quem, acao, colecao, registro, depois) values (privado.quem(), 'apagou', 'pessoas', v_pessoa, privado.dados_de('pessoas', v_pessoa));
  return (select jsonb_build_object('dados', dados, 'versao', atualizado_em) from privado.fichas where id = p_id);
end $$;

-- Apaga de vez um estagiário já excluído, que até aqui continuava no histórico. Só sai quem não teve histórico no estágio, porque os outros não podem ser excluídos.
-- Se a pessoa ainda tem outro estágio, sai só este.
create or replace function public.estagiario_apagar_de_vez(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare v_pessoa text; v_ids text[] := array[p_id]; v_emails text[] := '{}'; v_ligados text[];
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if privado.dados_de('estagiarios', p_id) is not null then raise exception 'Este estagiário ainda está cadastrado.'; end if;
  select antes->>'pessoa' into v_pessoa from public.historico where colecao = 'estagiarios' and registro = p_id and acao = 'excluiu' order by id desc limit 1;
  if v_pessoa is null then raise exception 'Este cadastro não está mais no histórico.'; end if;
  if privado.saida_historico(p_id) <> '{}' then raise exception 'Este cadastro tem histórico (%) e não pode ser apagado.', array_to_string(privado.saida_historico(p_id), ', '); end if;
  if privado.dados_de('pessoas', v_pessoa) is null then
    select array_agg(distinct registro) into v_ids from public.historico where colecao = 'estagiarios' and coalesce(antes, depois)->>'pessoa' = v_pessoa;
    -- Se a pessoa voltou com outro cadastro, o que está ligado ao e-mail continua sendo dela.
    select coalesce(array_agg(distinct e), '{}') into v_emails from (select lower(trim(x->>'email')) e from public.historico h, unnest(array[h.antes, h.depois]) x
      where h.colecao = 'pessoas' and h.registro = v_pessoa) y where e <> '' and not exists (select 1 from public.registros where colecao = 'pessoas' and lower(trim(dados->>'email')) = e);
  end if;
  -- Supervisões canceladas e o que mais apontava só para ele.
  delete from public.registros where colecao = 'supervisoes' and dados->>'estagiario' = any (v_ids);
  delete from public.aceites where estagiario = any (v_ids) or email = any (v_emails);
  delete from public.convites where estagiario = any (v_ids) or email = any (v_emails);
  select array_agg(distinct colecao || '/' || registro) into v_ligados from public.historico
    where (colecao = 'estagiarios' and registro = any (v_ids)) or (colecao = 'pessoas' and registro = v_pessoa and privado.dados_de('pessoas', v_pessoa) is null)
      or (colecao in ('supervisoes', 'horas', 'relatorios', 'pedidos_exclusao', 'acessos') and coalesce(depois, antes)->>'estagiario' = any (v_ids))
      or (colecao = 'convites' and (coalesce(depois, antes)->>'estagiario' = any (v_ids) or coalesce(depois, antes)->>'email' = any (v_emails)));
  delete from public.historico where colecao || '/' || registro = any (v_ligados)
    -- Uma supervisão que passou para outro estagiário continua com ele.
    and not exists (select 1 from public.registros r where r.colecao = historico.colecao and r.id = historico.registro);
  update public.historico set quem = 'cadastro apagado' where quem = any (v_emails);
  insert into privado.apagados (colecao, id) select 'estagiarios', unnest(v_ids) union all select 'pessoas', v_pessoa where privado.dados_de('pessoas', v_pessoa) is null
    on conflict (colecao, id) do update set campos = null, quando = excluded.quando;
  insert into public.historico (quem, acao, colecao, registro, depois) select privado.quem(), 'apagou', 'estagiarios', i, '{}' from unnest(v_ids) i;
end $$;
