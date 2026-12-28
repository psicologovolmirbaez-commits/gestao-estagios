-- Excluir supervisão é só para o que o psicólogo marcou por engano. O pedido do estagiário se recusa ou se cancela, e isso já avisa.
-- Quem já tinha visto uma supervisão excluída recebe o aviso de erro de registro. Nenhum dado muda.
begin;
-- O código do cadastro diz de quem ele veio e nunca muda: supervisao_pedir cria com "s" e as telas do psicólogo com "i". Mesma regra de pedidaPeloAluno() em app.js.
create function privado.pedida_pelo_estagiario(p_id text) returns boolean language sql immutable set search_path = '' as $$ select p_id ~ '^s[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' $$;
revoke all on function privado.pedida_pelo_estagiario(text) from public, anon, authenticated;

-- Igual à versão da 29, com a trava da supervisão.
create or replace function public.cadastro_excluir(p_colecao text, p_id text, p_versao timestamptz, p_marca text default null, p_cancelar text[] default '{}') returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; v_saida jsonb := '{}';
begin
  perform privado.so_adm();
  if coalesce(p_colecao, '') <> all (array['estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos']) then raise exception 'Este cadastro não pode ser excluído aqui.'; end if;
  perform privado.travar_agenda();
  if p_versao is null then raise exception 'Este cadastro mudou depois que você abriu. Feche e abra de novo para ver como está.'; end if;
  perform privado.conferir_versao(p_colecao, p_id, p_versao);
  if p_colecao = 'supervisoes' and privado.pedida_pelo_estagiario(p_id) then
    raise exception 'Esta supervisão foi pedida pelo estagiário e não pode ser excluída. Recuse o pedido ou mude a situação para “Cancelada”: ele recebe o aviso.'; end if;
  if p_colecao = 'faculdades' then
    select count(*) into v_n from public.registros where colecao = 'estagiarios' and dados->>'faculdade' = p_id;
    if v_n > 0 then raise exception 'Esta faculdade não pode ser excluída, porque tem %.', case v_n when 1 then '1 estagiário vinculado' else v_n || ' estagiários vinculados' end; end if;
  end if;
  if p_colecao = 'estagiarios' then
    perform privado.conferir_exclusao(p_id);
    v_saida := privado.sair(p_id, p_marca, p_cancelar);
  end if;
  if p_colecao = 'pacientes' then
    update public.registros set dados = dados || '{"situacao":"Cancelado"}', atualizado_em = clock_timestamp()
      where colecao = 'atendimentos' and dados->>'paciente' = p_id and privado.situacao_atendimento(dados) = 'Agendado';
    get diagnostics v_n = row_count;
  end if;
  if p_colecao = 'estagiarios' then perform privado.estagio_excluir(p_id); else delete from public.registros where colecao = p_colecao and id = p_id; end if;
  return jsonb_build_object('cancelados', v_n) || v_saida;
end $$;

-- Igual à versão da 32, com as excluídas.
create or replace function public.minha_semana(p_inicio date) returns jsonb
  language plpgsql volatile security definer set search_path = '' as $$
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
        'forma', dados->>'forma', 'situacao', dados->>'situacao', 'resposta', dados->>'resposta',
        -- Cancelada por outra pessoa: só essa vira aviso. Quem cancelou sai do histórico.
        'avisar', dados->>'situacao' = 'Cancelada' and coalesce((select h.quem <> privado.quem() from public.historico h where h.colecao = 'supervisoes' and h.registro = s.id
          and h.acao = 'alterou' and h.depois->>'situacao' = 'Cancelada' and h.antes->>'situacao' <> 'Cancelada' order by h.id desc limit 1), false)) order by dados->>'data', dados->>'hora'), '[]')
      from public.registros s where colecao = 'supervisoes' and dados->>'estagiario' = v_est
        and (dados->>'data' between v_de and v_ate or dados->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text))
      -- As que ainda iam acontecer e o psicólogo excluiu, só com data e hora. A tela só avisa se já tinham aparecido para o estagiário. Desfeita a exclusão, saem daqui.
      || (select coalesce(jsonb_agg(jsonb_build_object('id', x.registro, 'data', x.antes->>'data', 'hora', x.antes->>'hora', 'situacao', 'Excluída')), '[]') from (
        select distinct on (h.registro) h.registro, h.antes from public.historico h where h.colecao = 'supervisoes' and h.acao = 'excluiu' and not privado.pedida_pelo_estagiario(h.registro)
          and not exists (select 1 from public.registros s where s.colecao = 'supervisoes' and s.id = h.registro) order by h.registro, h.id desc) x
        where x.antes->>'estagiario' = v_est and x.antes->>'situacao' in ('Pedida', 'Confirmada') and x.antes->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text));
end $$;
commit;
