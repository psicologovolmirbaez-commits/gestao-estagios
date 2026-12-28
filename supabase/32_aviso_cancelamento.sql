-- O estagiário passa a saber quando a supervisão foi cancelada por outra pessoa. Excluir é para cadastro errado e não avisa. Nenhum dado muda: só a leitura da agenda.
-- "volatile" devolve a esta consulta o limite de uso da 19, que a 28 tinha desligado ao recriar a função como "stable".
begin;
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
        and (dados->>'data' between v_de and v_ate or dados->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text)));
end $$;
commit;
