-- Limite de uso também para as consultas da agenda, das horas e dos horários de supervisão.
-- Elas têm um contador próprio, de 300 por minuto por conta, para a visão do mês não gastar o limite das gravações (120).
-- As três funções continuam só lendo. "volatile" faz a API abrir uma transação que aceita gravar o contador.
begin;
alter function public.minha_semana(date) volatile;
alter function public.minhas_horas() volatile;
alter function public.supervisao_horarios(date, boolean) volatile;

create or replace function public.limite_de_uso() returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_cab json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  v_conta text := nullif(current_setting('request.jwt.claims', true), '')::json->>'sub';
  v_consulta boolean := coalesce(current_setting('request.path', true), '') ~ '/rpc/(minha_semana|minhas_horas|supervisao_horarios)$';
begin
  if current_setting('transaction_read_only') = 'on' or current_setting('role', true) = 'service_role' then return; end if;
  if not privado.limitar(case when v_consulta then 'ler:' else 'api:' end
      || coalesce(v_conta, v_cab->>'cf-connecting-ip', split_part(v_cab->>'x-forwarded-for', ',', 1), 'sem endereço'),
      case when v_consulta then 300 else 120 end, 60) then
    raise sqlstate 'PGRST' using
      message = '{"code":"429","message":"Muitas ações em pouco tempo. Aguarde um minuto e tente de novo."}',
      detail = '{"status":429,"status_text":"Too Many Requests","headers":{"Retry-After":"60"}}';
  end if;
end $$;

-- Função interna do Supabase (liga as regras em tabelas novas): ninguém precisa chamá-la pela API.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
