-- Quem é quem, quem entra e o limite de uso.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

-- E-mail da sessão, aceito somente quando a conta entrou pelo Google.
create or replace function privado.email_google() returns text language sql stable set search_path = '' as $$
  select case when coalesce(auth.jwt()->'app_metadata'->'providers', '[]'::jsonb) ? 'google'
    then lower(auth.jwt()->>'email') end
$$;

create or replace function privado.eh_adm() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privado.administradores a where a.email = privado.email_google())
$$;

-- O nome do psicólogo responsável. No banco, ele fica só em privado.administradores.
create or replace function privado.responsavel() returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select nome from privado.administradores where responsavel), 'Psicólogo responsável')
$$;

-- Os nomes que a tela mostra: o de quem entrou, se for administrador, e o do responsável.
create or replace function public.nomes() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nome', coalesce((select a.nome from privado.administradores a where a.email = privado.email_google()), ''), 'responsavel', privado.responsavel())
$$;

-- Corrigir o nome de um psicólogo corrige também os pacientes e atendimentos dele, porque a agenda reconhece a pessoa pelo nome.
-- Para trocar o responsável por outra pessoa, mude a marca "responsavel", não o nome: assim o que já passou continua com quem atendeu.
create or replace function privado.nome_corrigido() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.registros set dados = dados || jsonb_build_object('psicologo', new.nome), atualizado_em = clock_timestamp()
    where colecao in ('pacientes', 'atendimentos') and lower(trim(dados->>'psicologo')) = lower(old.nome);
  return null;
end $$;

-- Enquanto a entrada dos estagiários estiver desligada, só o administrador entra.
create or replace function privado.portal_ligado() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privado.ajustes where chave = 'portal_estagiarios' and ligado)
$$;

create or replace function privado.politica_atual() returns integer language sql stable security definer set search_path = '' as $$
  select max(versao) from public.politicas
$$;

create or replace function privado.ficha_minha(p_status text) returns text language sql stable security definer set search_path = '' as $$
  select r.id from privado.fichas r where privado.portal_ligado()
    and lower(trim(r.dados->>'email')) = privado.email_google() and r.dados->>'status' = p_status order by r.id limit 1
$$;

-- O estágio encerrado que este e-mail ainda alcança, dentro do prazo. Com outro estágio em aberto, vale só o aberto.
create or replace function privado.encerrado_de(p_email text) returns text language sql stable security definer set search_path = '' as $$
  select e.id from public.acessos a join privado.fichas e on e.id = a.estagiario
    where a.ate >= privado.hoje()::date and privado.saiu(e.dados) and lower(trim(e.dados->>'email')) = p_email
      and not exists (select 1 from public.registros o where o.colecao = 'estagiarios' and o.dados->>'pessoa' = e.dados->>'pessoa' and not privado.saiu(o.dados))
    order by a.ate desc, e.id limit 1
$$;

-- O estágio que a conta alcança: o ativo ou, sem ele, o encerrado que ainda está no prazo.
create or replace function privado.ficha_com_acesso() returns text language sql stable security definer set search_path = '' as $$
  select coalesce(privado.ficha_minha('Ativo'), case when privado.portal_ligado() then privado.encerrado_de(privado.email_google()) end)
$$;

-- Quem já aceitou a versão atual da política. É a porta do que continua depois do encerramento: horas, relatórios, materiais e a leitura dos próprios dados.
-- O resto (agenda, supervisão, mudança de dados) usa meu_estagiario, que só vale para o estágio ativo.
create or replace function privado.meu_estagio() returns text language sql stable security definer set search_path = '' as $$
  select privado.ficha_com_acesso() where exists (
    select 1 from public.aceites a where a.email = privado.email_google() and a.versao = privado.politica_atual())
$$;

create or replace function privado.eh_estagiario() returns boolean language sql stable security definer set search_path = '' as $$
  select privado.meu_estagio() is not null
$$;

-- Estagiário ativo que já aceitou a versão atual da política. Fora disso, devolve nulo.
create or replace function privado.meu_estagiario() returns text language sql stable security definer set search_path = '' as $$
  select privado.ficha_minha('Ativo') where exists (
    select 1 from public.aceites a where a.email = privado.email_google() and a.versao = privado.politica_atual())
$$;

create or replace function public.meu_papel() returns text language sql stable set search_path = '' as $$
  select case
    when privado.eh_adm() then 'adm'
    when privado.eh_estagiario() then 'estagiario'
    when privado.ficha_com_acesso() is not null and privado.politica_atual() is not null then 'aceite'
    when privado.ficha_minha('Aguardando o aluno') is not null and privado.politica_atual() is not null then 'novo_estagio'
    when privado.ficha_minha('Aguardando autorização') is not null then 'aguardando' end
$$;

-- Só para quem já encerrou e ainda está no prazo: a tela mostra a data e esconde o que não vale mais. Nulo no estágio ativo.
create or replace function public.meu_acesso() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ate', a.ate, 'encerrado', r.dados->>'encerrado', 'tipo', r.dados->>'tipo')
    from public.acessos a join public.registros r on r.colecao = 'estagiarios' and r.id = a.estagiario
    where a.estagiario = privado.meu_estagio() and privado.saiu(r.dados)
$$;

-- O Supabase chama antes de criar uma conta: só entra quem é administrador, tem ficha ou tem convite pendente.
create or replace function privado.antes_de_criar_usuario(event jsonb) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(trim(event->'user'->>'email'));
begin
  if event->'user'->'app_metadata'->>'provider' = 'google' and (
    exists (select 1 from privado.administradores a where a.email = v_email)
    or (privado.portal_ligado() and (
      exists (select 1 from privado.fichas r where lower(trim(r.dados->>'email')) = v_email
        and r.dados->>'status' in ('Ativo','Aguardando autorização','Aguardando o aluno'))
      or privado.encerrado_de(v_email) is not null
      -- Convite sem e-mail: a conta pode ser criada, mas não vê nada sem o token e a autorização.
      or exists (select 1 from public.convites c where (c.email is null or c.email = v_email)
        and c.concluido_em is null and c.cancelado_em is null and c.expira_em > now())))
  ) then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Conta sem acesso.'));
end $$;

create or replace function privado.quem() returns text language sql stable security definer set search_path = '' as $$
  select coalesce(privado.email_google(), nullif(current_setting('app.quem', true), ''), 'painel do Supabase')
$$;

create or replace function privado.so_adm() returns void language plpgsql stable set search_path = '' as $$
begin if not privado.eh_adm() then raise exception 'Só o administrador pode fazer isso.' using errcode = '42501'; end if; end $$;

-- Conta os usos de uma chave em uma janela de tempo e recusa o que passar do limite.
create or replace function privado.limitar(p_chave text, p_max integer, p_segundos integer) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  insert into privado.uso as u (chave) values (p_chave)
  on conflict (chave) do update set
    n = case when u.inicio < now() - make_interval(secs => p_segundos) then 1 else u.n + 1 end,
    inicio = case when u.inicio < now() - make_interval(secs => p_segundos) then now() else u.inicio end
  returning n into v_n;
  if random() < 0.01 then delete from privado.uso where inicio < now() - interval '2 days'; end if;
  return v_n <= p_max;
end $$;

-- Roda antes de cada chamada à API, por conta (ou por endereço, sem login): 120 gravações por minuto. As consultas da agenda, das horas e dos horários de supervisão têm um contador próprio, de 300, para a visão do mês não gastar o limite das gravações.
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
