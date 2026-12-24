-- Etapa 2: convites de uso único, política de uso, relatórios e limite de uso.
-- Regras gerais: o navegador só lê tabelas filtradas por RLS; toda gravação passa pelas funções abaixo.
begin;

-- ---------- Limite de uso (rate limit) ----------
create unlogged table privado.uso (chave text primary key, inicio timestamptz not null default now(), n integer not null default 1);
alter table privado.uso enable row level security;

create function privado.limitar(p_chave text, p_max integer, p_segundos integer) returns boolean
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

-- Roda antes de cada chamada à API: 120 gravações por minuto por conta (ou por endereço, sem login).
create function public.limite_de_uso() returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_cab json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  v_conta text := nullif(current_setting('request.jwt.claims', true), '')::json->>'sub';
begin
  if current_setting('transaction_read_only') = 'on' or current_setting('role', true) = 'service_role' then return; end if;
  if not privado.limitar('api:' || coalesce(v_conta, v_cab->>'cf-connecting-ip', split_part(v_cab->>'x-forwarded-for', ',', 1), 'sem endereço'), 120, 60) then
    raise sqlstate 'PGRST' using
      message = '{"code":"429","message":"Muitas ações em pouco tempo. Aguarde um minuto e tente de novo."}',
      detail = '{"status":429,"status_text":"Too Many Requests","headers":{"Retry-After":"60"}}';
  end if;
end $$;
revoke all on function public.limite_de_uso() from public;
grant execute on function public.limite_de_uso() to anon, authenticated, service_role;

-- ---------- Tabelas ----------
create table public.politicas (
  versao integer primary key,
  texto text not null check (length(texto) between 200 and 40000),
  publicada_em timestamptz not null default now(),
  publicada_por text not null
);
create table public.convites (
  id uuid primary key default gen_random_uuid(),
  resumo bytea not null unique, -- sha256 do token; o link em si nunca é guardado
  email text check (email = lower(email)),
  clinica text not null check (clinica in ('Cachoeirinha','Canoas')),
  tipo text not null check (tipo in ('Estágio básico','Estágio específico')),
  grupo text,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '7 days',
  concluido_em timestamptz,
  cancelado_em timestamptz,
  estagiario text
);
create table public.aceites (
  id bigint generated always as identity primary key,
  email text not null,
  estagiario text not null,
  versao integer not null references public.politicas,
  confirmou_envio boolean not null check (confirmou_envio),
  aceitou_politica boolean not null check (aceitou_politica),
  quando timestamptz not null default now(),
  convite uuid references public.convites,
  unique (email, versao)
);
create table public.relatorios (
  id uuid primary key default gen_random_uuid(),
  estagiario text not null,
  tipo text not null check (tipo in ('Atendimento','Parcial','Final','Resenha de estudo')),
  titulo text not null check (length(titulo) between 3 and 120),
  periodo text not null check (length(periodo) <= 60),
  situacao text not null default 'Enviando' check (situacao in ('Enviando','Enviado','Em avaliação','Devolvido','Aprovado')),
  nota numeric(4,2) check (nota between 0 and 10),
  comentario text check (length(comentario) <= 5000),
  criado_em timestamptz not null default now(),
  enviado_em timestamptz,
  avaliado_em timestamptz
);
create index relatorios_estagiario on public.relatorios (estagiario);
create table public.relatorio_versoes (
  id uuid primary key default gen_random_uuid(),
  relatorio uuid not null references public.relatorios on delete cascade,
  numero integer not null,
  nome text not null,
  mime text not null,
  tamanho integer not null check (tamanho between 1 and 10485760),
  drive_id text,
  comentario text,
  criada_em timestamptz not null default now(),
  unique (relatorio, numero)
);

-- ---------- Quem é quem ----------
create function privado.portal_ligado() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privado.ajustes where chave = 'portal_estagiarios' and ligado)
$$;
create function privado.ficha_minha(p_status text) returns text language sql stable security definer set search_path = '' as $$
  select r.id from public.registros r where privado.portal_ligado() and r.colecao = 'estagiarios'
    and lower(trim(r.dados->>'email')) = privado.email_google() and r.dados->>'status' = p_status order by r.id limit 1
$$;
create function privado.politica_atual() returns integer language sql stable security definer set search_path = '' as $$
  select max(versao) from public.politicas
$$;
-- Estagiário ativo que já aceitou a versão atual da política. Fora disso, devolve nulo.
create function privado.meu_estagiario() returns text language sql stable security definer set search_path = '' as $$
  select privado.ficha_minha('Ativo') where exists (
    select 1 from public.aceites a where a.email = privado.email_google() and a.versao = privado.politica_atual())
$$;
create or replace function privado.eh_estagiario() returns boolean language sql stable security definer set search_path = '' as $$
  select privado.meu_estagiario() is not null
$$;
create or replace function public.meu_papel() returns text language sql stable set search_path = '' as $$
  select case
    when privado.eh_adm() then 'adm'
    when privado.eh_estagiario() then 'estagiario'
    when privado.ficha_minha('Ativo') is not null and privado.politica_atual() is not null then 'aceite'
    when privado.ficha_minha('Aguardando autorização') is not null then 'aguardando' end
$$;
create or replace function privado.quem() returns text language sql stable security definer set search_path = '' as $$
  select coalesce(privado.email_google(), nullif(current_setting('app.quem', true), ''), 'painel do Supabase')
$$;
create function privado.so_adm() returns void language plpgsql stable set search_path = '' as $$
begin if not privado.eh_adm() then raise exception 'Só o administrador pode fazer isso.' using errcode = '42501'; end if; end $$;

-- ---------- Leitura ----------
alter table public.politicas enable row level security;
alter table public.convites enable row level security;
alter table public.aceites enable row level security;
alter table public.relatorios enable row level security;
alter table public.relatorio_versoes enable row level security;
revoke all on public.politicas, public.convites, public.aceites, public.relatorios, public.relatorio_versoes from public, anon, authenticated;
grant select on public.politicas, public.aceites, public.relatorios to authenticated;
grant select (id, email, clinica, tipo, grupo, criado_em, expira_em, concluido_em, cancelado_em, estagiario) on public.convites to authenticated;
grant select (id, relatorio, numero, nome, mime, tamanho, comentario, criada_em) on public.relatorio_versoes to authenticated;

create policy "leitura" on public.politicas for select to authenticated using (true);
create policy "leitura do adm" on public.convites for select to authenticated using ((select privado.eh_adm()));
create policy "leitura" on public.aceites for select to authenticated
  using ((select privado.eh_adm()) or email = (select privado.email_google()));
create policy "leitura" on public.relatorios for select to authenticated
  using (situacao <> 'Enviando' and ((select privado.eh_adm()) or estagiario = (select privado.meu_estagiario())));
create function privado.versao_pronta(p_versao uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.relatorio_versoes where id = p_versao and drive_id is not null)
$$;
create policy "leitura" on public.relatorio_versoes for select to authenticated
  using (privado.versao_pronta(id) and exists (select 1 from public.relatorios r where r.id = relatorio));

-- O estagiário deixa de ler 'config': o link antigo de envio saiu do sistema.
drop policy "leitura" on public.registros;
create policy "leitura" on public.registros for select to authenticated
  using ((select privado.eh_adm()) or (colecao = 'estudos' and (select privado.eh_estagiario())));

-- ---------- Histórico das tabelas novas ----------
create or replace function privado.anotar_historico() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare v_quem text := privado.quem();
begin
  if tg_op = 'INSERT' then
    insert into public.historico (quem, acao, colecao, registro, depois) values (v_quem, 'incluiu', new.colecao, new.id, new.dados);
  elsif tg_op = 'DELETE' then
    insert into public.historico (quem, acao, colecao, registro, antes) values (v_quem, 'excluiu', old.colecao, old.id, old.dados);
  elsif (old.colecao, old.id) is distinct from (new.colecao, new.id) then
    raise exception 'O identificador de um cadastro não muda.';
  elsif old.dados is distinct from new.dados then
    insert into public.historico (quem, acao, colecao, registro, antes, depois) values (v_quem, 'alterou', new.colecao, new.id, old.dados, new.dados);
  end if;
  return null;
end $$;
create function privado.anotar_tabela() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  v_a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'resumo' end;
  v_d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'resumo' end;
begin
  -- Relatório ainda subindo não conta; ao ficar pronto, entra como inclusão.
  if v_a->>'situacao' = 'Enviando' then v_a := null; end if;
  if v_d->>'situacao' = 'Enviando' then v_d := null; end if;
  if v_a is not distinct from v_d then return null; end if;
  insert into public.historico (quem, acao, colecao, registro, antes, depois)
    values (privado.quem(), case when v_a is null then 'incluiu' when v_d is null then 'excluiu' else 'alterou' end,
      tg_table_name, coalesce(v_d, v_a)->>tg_argv[0], v_a, v_d);
  return null;
end $$;
create trigger anotar after insert or update or delete on public.convites for each row execute function privado.anotar_tabela('id');
create trigger anotar after insert or update or delete on public.relatorios for each row execute function privado.anotar_tabela('id');
create trigger anotar after insert or update or delete on public.politicas for each row execute function privado.anotar_tabela('versao');

-- ---------- Política de uso ----------
create function public.politica_publicar(p_texto text) returns integer
  language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  perform privado.so_adm();
  lock table public.politicas in share row exclusive mode;
  insert into public.politicas (versao, texto, publicada_por)
    values (coalesce(privado.politica_atual(), 0) + 1, trim(p_texto), privado.email_google()) returning versao into v;
  return v;
end $$;
create function public.politica_aceitar(p_versao integer, p_confirma boolean, p_aceita boolean) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_ficha text := privado.ficha_minha('Ativo');
begin
  if v_ficha is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as duas confirmações para continuar.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra a página de novo para ler a versão atual.'; end if;
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica)
    values (privado.email_google(), v_ficha, p_versao, true, true) on conflict do nothing;
end $$;

-- Liga ou desliga a entrada dos estagiários. Só liga com a política publicada.
create function public.entrada_ligada() returns boolean language sql stable security definer set search_path = '' as $$
  select privado.eh_adm() and privado.portal_ligado()
$$;
create function public.entrada_mudar(p_ligada boolean) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  if p_ligada and privado.politica_atual() is null then raise exception 'Publique a política de uso antes de ligar a entrada.'; end if;
  update privado.ajustes set ligado = coalesce(p_ligada, false) where chave = 'portal_estagiarios';
  insert into public.historico (quem, acao, colecao, registro, depois)
    values (privado.quem(), 'alterou', 'entrada', 'estagiarios', jsonb_build_object('ligada', coalesce(p_ligada, false)));
end $$;

-- ---------- Convites ----------
create function public.convite_criar(p_email text, p_clinica text, p_tipo text, p_grupo text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v_email text := nullif(lower(trim(p_email)), '');
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v public.convites;
begin
  perform privado.so_adm();
  if privado.politica_atual() is null then raise exception 'Publique a política de uso antes de convidar.'; end if;
  if not privado.limitar('convite:' || privado.email_google(), 30, 3600) then raise exception 'Limite de 30 convites por hora atingido. Tente mais tarde.'; end if;
  if v_email !~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$' or length(v_email) > 200 then raise exception 'Confira o e-mail do estagiário.'; end if;
  if nullif(p_grupo, '') is not null and not exists (select 1 from public.registros where colecao = 'grupos' and id = p_grupo and dados->>'clinica' = p_clinica) then
    raise exception 'O grupo não é desta clínica.'; end if;
  if v_email is not null then
    if exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email) then
      raise exception 'Já existe uma ficha com este e-mail.'; end if;
    update public.convites set cancelado_em = now() where email = v_email and concluido_em is null and cancelado_em is null;
  end if;
  insert into public.convites (resumo, email, clinica, tipo, grupo)
    values (sha256(convert_to(v_token, 'UTF8')), v_email, p_clinica, p_tipo, nullif(p_grupo, '')) returning * into v;
  return jsonb_build_object('id', v.id, 'token', v_token, 'email', v.email, 'expira_em', v.expira_em);
end $$;
create function public.convite_cancelar(p_id uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  update public.convites set cancelado_em = now() where id = p_id and concluido_em is null and cancelado_em is null;
end $$;
-- Gera um link novo com os mesmos dados; o anterior deixa de valer.
create function public.convite_reenviar(p_id uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v public.convites;
begin
  perform privado.so_adm();
  select * into v from public.convites where id = p_id and concluido_em is null for update;
  if v.id is null then raise exception 'Este convite já foi usado.'; end if;
  perform public.convite_cancelar(p_id);
  return public.convite_criar(v.email, v.clinica, v.tipo, v.grupo);
end $$;

-- Convite pendente que a conta atual pode usar. Nulo em qualquer outro caso, sem dizer o motivo.
create function privado.convite_valido(p_token text) returns uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.convites c
  where privado.portal_ligado() and p_token ~ '^[0-9a-f]{64}$' and c.resumo = sha256(convert_to(p_token, 'UTF8'))
    and c.concluido_em is null and c.cancelado_em is null and c.expira_em > now()
    and privado.email_google() is not null and (c.email is null or c.email = privado.email_google())
$$;
create function public.convite_ver(p_token text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v public.convites;
begin
  if not privado.limitar('token:' || coalesce(auth.uid()::text, ''), 20, 900) then
    return jsonb_build_object('erro', 'Muitas tentativas. Aguarde 15 minutos.'); end if;
  select * into v from public.convites where id = privado.convite_valido(p_token);
  if v.id is null then return jsonb_build_object('erro', 'Este convite não vale para esta conta, já foi usado ou venceu.'); end if;
  return jsonb_build_object('clinica', v.clinica, 'tipo', v.tipo, 'direto', v.email is not null,
    'grupo', (select dados->>'nome' from public.registros where colecao = 'grupos' and id = v.grupo),
    'politica', (select jsonb_build_object('versao', versao, 'texto', texto) from public.politicas where versao = privado.politica_atual()));
end $$;
-- Grava a ficha, o aceite e o uso do token juntos: ou tudo, ou nada.
create function public.convite_concluir(p_token text, p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v public.convites; v_email text := privado.email_google(); v_id text := 'i' || gen_random_uuid(); v_status text;
  k text; v_d jsonb := '{}';
begin
  if not privado.limitar('token:' || coalesce(auth.uid()::text, ''), 20, 900) then
    return jsonb_build_object('erro', 'Muitas tentativas. Aguarde 15 minutos.'); end if;
  select * into v from public.convites where id = privado.convite_valido(p_token) for update;
  if v.id is null or v.concluido_em is not null or v.cancelado_em is not null then
    return jsonb_build_object('erro', 'Este convite não vale para esta conta, já foi usado ou venceu.'); end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as duas confirmações para concluir.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra o link de novo para ler a versão atual.'; end if;
  foreach k in array array['nome','telefone','endereco','faculdade','semestre','urgNome','urgTel','urgPar'] loop
    if length(coalesce(p_dados->>k, '')) > 300 then raise exception 'Um dos campos está longo demais.'; end if;
    v_d := v_d || jsonb_build_object(k, trim(coalesce(p_dados->>k, '')));
    if v_d->>k = '' and k <> 'endereco' then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  end loop;
  if v_d->>'semestre' !~ '^([1-9]|1[0-2])º$' then raise exception 'Escolha o semestre.'; end if;
  perform pg_advisory_xact_lock(hashtext('ficha:' || v_email));
  if privado.eh_adm() or exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email) then
    raise exception 'Esta conta já tem cadastro no sistema.'; end if;
  -- Com e-mail pré-cadastrado o acesso é imediato; sem ele, espera a autorização manual.
  v_status := case when v.email is not null then 'Ativo' else 'Aguardando autorização' end;
  insert into public.registros (colecao, id, dados) values ('estagiarios', v_id, v_d || jsonb_build_object(
    'email', v_email, 'clinica', v.clinica, 'tipo', v.tipo, 'grupo', coalesce(v.grupo, ''), 'status', v_status, 'dias', '[]'::jsonb));
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, convite)
    values (v_email, v_id, p_versao, true, true, v.id)
    on conflict (email, versao) do update set estagiario = excluded.estagiario, quando = now(), convite = excluded.convite;
  update public.convites set concluido_em = now(), estagiario = v_id where id = v.id;
  return jsonb_build_object('status', v_status);
end $$;

-- ---------- Relatórios ----------
-- Confere quem envia e reserva o lugar. A função do servidor chama com o login do estagiário, guarda o arquivo e confirma.
create function public.relatorio_reservar(p_relatorio uuid, p_tipo text, p_titulo text, p_periodo text, p_sem_pacientes boolean, p_ext text, p_mime text, p_tamanho integer) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v_est text := privado.meu_estagiario(); v public.relatorios; v_f jsonb; v_n integer; v_ver uuid; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_nome text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if p_sem_pacientes is not true then raise exception 'Confirme que o relatório não identifica pacientes.'; end if;
  if p_ext not in ('pdf','doc','docx') then raise exception 'Envie o arquivo em PDF ou Word.'; end if;
  if not privado.limitar('envio:' || v_est || ':' || v_hoje, 10, 86400) then
    return jsonb_build_object('erro', 'Você atingiu o limite de 10 envios por dia. Tente amanhã.'); end if;
  delete from public.relatorio_versoes w using public.relatorios r where w.relatorio = r.id and r.estagiario = v_est and w.drive_id is null and w.criada_em < now() - interval '10 minutes';
  delete from public.relatorios r where r.estagiario = v_est and r.situacao = 'Enviando' and not exists (select 1 from public.relatorio_versoes w where w.relatorio = r.id);
  if p_relatorio is null then
    insert into public.relatorios (estagiario, tipo, titulo, periodo) values (v_est, p_tipo, trim(p_titulo), trim(p_periodo)) returning * into v;
  else
    select * into v from public.relatorios where id = p_relatorio and estagiario = v_est for update;
    if v.id is null or v.situacao not in ('Enviado','Devolvido') then raise exception 'Este relatório não aceita uma nova versão agora.'; end if;
    if exists (select 1 from public.relatorio_versoes where relatorio = v.id and drive_id is null) then raise exception 'Já há um envio deste relatório em andamento. Aguarde alguns minutos.'; end if;
  end if;
  select dados into v_f from public.registros where colecao = 'estagiarios' and id = v_est;
  select coalesce(max(numero), 0) + 1 into v_n from public.relatorio_versoes where relatorio = v.id;
  v_nome := v_hoje || '_' || trim(regexp_replace(v.titulo, '[\\/:*?"<>|[:cntrl:]]', '-', 'g')) || '_v' || v_n || '.' || p_ext;
  insert into public.relatorio_versoes (relatorio, numero, nome, mime, tamanho) values (v.id, v_n, v_nome, p_mime, p_tamanho) returning id into v_ver;
  return jsonb_build_object('versao', v_ver, 'relatorio', v.id, 'nome', v_nome, 'caminho', jsonb_build_array('Relatórios', v_f->>'clinica',
    extract(year from v.criado_em at time zone 'America/Sao_Paulo') || '-' || case when extract(month from v.criado_em at time zone 'America/Sao_Paulo') <= 6 then 1 else 2 end,
    regexp_replace((v_f->>'nome') || ' (' || (v_f->>'email') || ')', '[\\/:*?"<>|[:cntrl:]]', '-', 'g'), v.tipo));
end $$;
create function privado.assinar_como_dono(p_relatorio uuid) returns void language sql volatile security definer set search_path = '' as $$
  select set_config('app.quem', coalesce((select r.dados->>'email' from public.relatorios x join public.registros r on r.colecao = 'estagiarios' and r.id = x.estagiario where x.id = p_relatorio), ''), true)
$$;
-- As quatro funções seguintes só rodam no servidor (service_role), nunca pelo navegador.
create function public.relatorio_confirmar(p_versao uuid, p_drive text) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select r.id into v from public.relatorios r join public.relatorio_versoes w on w.relatorio = r.id
    where w.id = p_versao and w.drive_id is null and r.situacao in ('Enviando','Enviado','Devolvido') for update of r;
  if v is null or coalesce(p_drive, '') = '' then return false; end if;
  perform privado.assinar_como_dono(v);
  update public.relatorio_versoes set drive_id = p_drive where id = p_versao;
  update public.relatorios set situacao = 'Enviado', enviado_em = now() where id = v;
  return true;
end $$;
create function public.relatorio_desistir(p_versao uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  delete from public.relatorio_versoes where id = p_versao and drive_id is null returning relatorio into v;
  delete from public.relatorios where id = v and situacao = 'Enviando';
end $$;
create function public.arquivo_local(p_versao uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('drive', drive_id, 'nome', nome, 'mime', mime) from public.relatorio_versoes where id = p_versao and drive_id is not null
$$;
create function public.relatorio_apagar(p_id uuid, p_quem text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform set_config('app.quem', p_quem, true);
  select coalesce(jsonb_agg(drive_id) filter (where drive_id is not null), '[]') into v from public.relatorio_versoes where relatorio = p_id;
  delete from public.relatorios where id = p_id;
  return v;
end $$;
-- Só quem enviou e o administrador recebem 'ok'. A recusa é igual para arquivo alheio e inexistente.
create function public.arquivo_autorizar(p_versao uuid) returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  if not privado.limitar('abrir:' || coalesce(auth.uid()::text, ''), 60, 600) then return jsonb_build_object('erro', 'Muitos arquivos abertos em pouco tempo. Aguarde 10 minutos.'); end if;
  if exists (select 1 from public.relatorio_versoes w join public.relatorios r on r.id = w.relatorio
    where w.id = p_versao and w.drive_id is not null and (privado.eh_adm() or r.estagiario = privado.meu_estagiario())) then
    return jsonb_build_object('ok', true); end if;
  return jsonb_build_object('erro', 'Arquivo não disponível.');
end $$;
create function public.relatorio_avaliar(p_id uuid, p_situacao text, p_nota numeric, p_comentario text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v public.relatorios; v_c text := nullif(trim(p_comentario), '');
begin
  perform privado.so_adm();
  select * into v from public.relatorios where id = p_id and situacao <> 'Enviando' for update;
  if v.id is null then raise exception 'Relatório não encontrado.'; end if;
  if p_situacao not in ('Em avaliação','Devolvido','Aprovado') then raise exception 'Situação inválida.'; end if;
  if p_situacao = 'Em avaliação' then
    update public.relatorios set situacao = p_situacao where id = p_id;
    return;
  end if;
  if p_situacao = 'Devolvido' and v_c is null then raise exception 'Escreva o que precisa ser corrigido.'; end if;
  update public.relatorios set situacao = p_situacao, nota = p_nota, comentario = v_c, avaliado_em = now() where id = p_id;
  update public.relatorio_versoes set comentario = v_c where relatorio = p_id and drive_id is not null
    and numero = (select max(numero) from public.relatorio_versoes where relatorio = p_id and drive_id is not null);
end $$;

-- ---------- Entrada de contas ----------
create or replace function privado.antes_de_criar_usuario(event jsonb) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(trim(event->'user'->>'email'));
begin
  if event->'user'->'app_metadata'->>'provider' = 'google' and (
    exists (select 1 from privado.administradores a where a.email = v_email)
    or (privado.portal_ligado() and (
      exists (select 1 from public.registros r where r.colecao = 'estagiarios' and lower(trim(r.dados->>'email')) = v_email
        and r.dados->>'status' in ('Ativo','Aguardando autorização'))
      -- Convite sem e-mail: a conta pode ser criada, mas não vê nada sem o token e a autorização.
      or exists (select 1 from public.convites c where (c.email is null or c.email = v_email)
        and c.concluido_em is null and c.cancelado_em is null and c.expira_em > now())))
  ) then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Conta sem acesso.'));
end $$;

-- ---------- Quem pode chamar o quê ----------
revoke all on all functions in schema privado from public, anon, authenticated;
grant execute on function privado.email_google(), privado.eh_adm(), privado.eh_estagiario(), privado.meu_estagiario(), privado.portal_ligado(),
  privado.ficha_minha(text), privado.politica_atual(), privado.versao_pronta(uuid) to authenticated;
grant execute on function privado.antes_de_criar_usuario(jsonb) to supabase_auth_admin;
revoke all on function public.entrada_ligada(), public.entrada_mudar(boolean), public.politica_publicar(text), public.politica_aceitar(integer, boolean, boolean), public.convite_criar(text, text, text, text),
  public.convite_cancelar(uuid), public.convite_reenviar(uuid), public.convite_ver(text), public.convite_concluir(text, jsonb, integer, boolean, boolean),
  public.relatorio_reservar(uuid, text, text, text, boolean, text, text, integer), public.arquivo_autorizar(uuid), public.relatorio_avaliar(uuid, text, numeric, text),
  public.relatorio_confirmar(uuid, text), public.relatorio_desistir(uuid), public.arquivo_local(uuid), public.relatorio_apagar(uuid, text)
  from public, anon, authenticated;
grant execute on function public.entrada_ligada(), public.entrada_mudar(boolean), public.politica_publicar(text), public.politica_aceitar(integer, boolean, boolean), public.convite_criar(text, text, text, text),
  public.convite_cancelar(uuid), public.convite_reenviar(uuid), public.convite_ver(text), public.convite_concluir(text, jsonb, integer, boolean, boolean),
  public.relatorio_reservar(uuid, text, text, text, boolean, text, text, integer), public.arquivo_autorizar(uuid), public.relatorio_avaliar(uuid, text, numeric, text)
  to authenticated;
grant execute on function public.relatorio_confirmar(uuid, text), public.relatorio_desistir(uuid), public.arquivo_local(uuid), public.relatorio_apagar(uuid, text) to service_role;
commit;

alter role authenticator set pgrst.db_pre_request = 'public.limite_de_uso';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
