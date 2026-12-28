-- Reabrir um estágio encerrado por engano e devolver os compromissos que mudaram com o encerramento.
-- Quem volta para outro estágio usa "Novo estágio" (24_novo_estagio.sql), não este serviço.
-- Rodar depois de 30_limite_horas.sql e antes de publicar o site que mostra "Reabrir estágio".
begin;

-- O que o último encerramento mudou na agenda. "motivo" diz por que o compromisso não pode voltar; vazio quando pode.
-- As mudanças de uma mesma transação têm o mesmo "quando" no histórico.
create function privado.reabertura(p_id text) returns table (colecao text, id text, antes jsonb, depois jsonb, atualizado_em timestamptz, motivo text)
  language sql stable security definer set search_path = '' as $$
  with fim as (select h.quando from public.historico h where h.colecao = 'estagiarios' and h.registro = p_id and h.acao = 'alterou'
      and h.antes->>'status' = 'Ativo' and privado.saiu(h.depois) order by h.id desc limit 1),
  mudou as (select h.colecao, h.registro as id, h.antes, h.depois, r.dados, r.atualizado_em, privado.dados_de('estagiarios', p_id)->>'clinica' as clinica,
      (select p.dados from public.registros p where p.colecao = 'pacientes' and p.id = h.antes->>'paciente') as paciente
    from fim join public.historico h on h.quando = fim.quando left join public.registros r on r.colecao = h.colecao and r.id = h.registro
    where h.acao = 'alterou' and h.colecao in ('atendimentos', 'supervisoes', 'reunioes') and (h.antes->>'estagiario' = p_id or h.antes->'presentes' ? p_id))
  select m.colecao, m.id, m.antes, m.depois, m.atualizado_em, coalesce(case
    when m.dados is null then 'Foi excluído depois do encerramento.'
    when case when m.colecao = 'reunioes' then m.antes->>'data' < privado.hoje() else privado.situacao_atendimento(m.antes - 'situacao') <> 'Agendado' end then 'A data já passou.'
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
create function privado.reabertura_marca(p_id text) returns text language sql stable security definer set search_path = '' as $$
  select md5(string_agg(concat_ws('|', colecao, id, atualizado_em, motivo), ';' order by colecao, id)) from privado.reabertura(p_id)
$$;
create function privado.conferir_reabertura(p_id text) returns void language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.dados_de('estagiarios', p_id);
begin
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if not privado.saiu(v) then raise exception 'Este estágio não está encerrado.'; end if;
  perform privado.conferir_sem_aberto(p_id, v);
end $$;

-- O que pode voltar se o estágio for reaberto, por data. Só consulta: a tela mostra e pede a confirmação.
create function public.estagiario_reabertura(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  perform privado.conferir_reabertura(p_id);
  return jsonb_build_object('marca', privado.reabertura_marca(p_id), 'itens', (
    select coalesce(jsonb_agg(jsonb_build_object('colecao', r.colecao, 'id', r.id, 'data', r.antes->>'data', 'hora', r.antes->>'hora', 'motivo', r.motivo,
      'tipo', r.antes->>'tipo', 'situacao', r.antes->>'situacao', 'cancelado', r.depois->>'situacao' = 'Cancelado',
      'paciente', (select p.dados->>'nome' from public.registros p where p.colecao = 'pacientes' and p.id = r.antes->>'paciente')) order by r.antes->>'data', r.antes->>'hora', r.colecao, r.id), '[]') from privado.reabertura(p_id) r));
end $$;
-- Reabre e devolve só o que foi escolhido, em "colecao/id". Tudo na mesma transação.
create function public.estagiario_reabrir(p_id text, p_versao timestamptz, p_marca text default null, p_devolver text[] default '{}') returns jsonb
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
  return privado.gravar_evento('estagiarios', p_id, privado.dados_de('estagiarios', p_id) || '{"status":"Ativo","encerrado":""}', p_versao) || jsonb_build_object('voltaram', v_n);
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

revoke all on function privado.reabertura(text), privado.reabertura_marca(text), privado.conferir_reabertura(text) from public, anon, authenticated;
revoke all on function public.estagiario_reabertura(text), public.estagiario_reabrir(text, timestamptz, text, text[]) from public, anon;
grant execute on function public.estagiario_reabertura(text), public.estagiario_reabrir(text, timestamptz, text, text[]) to authenticated;
notify pgrst, 'reload schema';
commit;
