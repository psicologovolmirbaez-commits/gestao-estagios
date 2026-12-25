-- Horas registradas e duração dos atendimentos são sempre números maiores que zero. O estagiário informa horas e minutos.
-- Rodar depois de 13_agenda.sql.
-- Vale para qualquer caminho de gravação: site, funções, recuperação pelo histórico e cópia de segurança.
begin;
alter table public.registros add constraint registros_horas_positivas check (case colecao
  when 'horas' then case when jsonb_typeof(dados->'horas') = 'number' then (dados->>'horas')::numeric > 0 else false end
  when 'atendimentos' then case when jsonb_typeof(dados->'duracao') = 'number' then (dados->>'duracao')::numeric > 0 else false end
  else true end);

-- O tempo chega em minutos inteiros e continua guardado em horas, como os registros antigos. As somas arredondam ao minuto.
drop function public.horas_salvar(text, date, numeric, text, text);
create function public.horas_salvar(p_id text, p_data date, p_minutos integer, p_atividade text, p_obs text) returns void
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
  -- Um registro antigo pode manter a atividade que já tinha.
  if p_atividade is null or (p_atividade <> all (array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios'])
    and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'atividade' = p_atividade)) then raise exception 'Escolha a atividade.'; end if;
  select coalesce(sum(round((dados->>'horas')::numeric * 60)), 0) into v_dia from public.registros
    where colecao = 'horas' and dados->>'estagiario' = v_est and dados->>'data' = p_data::text and id <> v_id;
  if v_dia + p_minutos > 1440 then raise exception 'Os registros deste dia passam de 24 horas.'; end if;
  insert into public.registros (colecao, id, dados) values ('horas', v_id, jsonb_build_object(
    'estagiario', v_est, 'data', p_data::text, 'horas', p_minutos / 60.0, 'atividade', p_atividade, 'obs', trim(coalesce(p_obs, ''))))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;
revoke all on function public.horas_salvar(text, date, integer, text, text) from public, anon;
grant execute on function public.horas_salvar(text, date, integer, text, text) to authenticated;
commit;
