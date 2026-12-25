-- Agenda semanal do estagiário, só para consulta. Rodar depois de 12_horas.sql.
-- Devolve apenas os atendimentos dele e as reuniões em que está entre os presentes. Do paciente, só o nome:
-- observações, pauta e encaminhamentos não saem daqui, porque podem citar pacientes de outros.
begin;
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
        'clinica', a.dados->>'clinica', 'situacao', a.dados->>'situacao', 'psicologo', a.dados->>'psicologo',
        'participa', a.dados->'participa' is distinct from 'false'::jsonb, 'paciente', p.dados->>'nome')), '[]')
      from public.registros a left join public.registros p on p.colecao = 'pacientes' and p.id = a.dados->>'paciente'
      where a.colecao = 'atendimentos' and a.dados->>'estagiario' = v_est and a.dados->>'data' between v_de and v_ate),
    'reunioes', (select coalesce(jsonb_agg(jsonb_build_object('data', dados->>'data', 'hora', dados->>'hora', 'clinica', dados->>'clinica', 'tipo', dados->>'tipo')), '[]')
      from public.registros where colecao = 'reunioes' and jsonb_typeof(dados->'presentes') = 'array' and dados->'presentes' ? v_est and dados->>'data' between v_de and v_ate));
end $$;
revoke all on function public.minha_semana(date) from public, anon;
grant execute on function public.minha_semana(date) to authenticated;
commit;
